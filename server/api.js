import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import jwt from 'jsonwebtoken'
import { rateLimit } from 'express-rate-limit'
import { settings as cfg, cpuLimit } from './config.js'
import { safeUser, account, matches } from './bootstrap.js'
import {
  Problem,
  ensure,
  tenantOf,
  admin,
  create,
  change,
  hosts,
  policy,
  bill,
  consolidate,
  groupFor,
  sample,
  log,
} from './engine.js'
import { suggest } from './sizing.js'

function snapshot(s, actor) {
  const isAdmin = actor.role === 'admin'
  const now = Date.now()
  const visible = (item) => isAdmin || item.tenant === actor.id
  const tenants = s.users
    .filter((u) => u.role === 'tenant' && (isAdmin || actor.id === u.id))
    .map(safeUser)
  const events = s.events.filter(visible)
  return {
    user: safeUser(actor),
    now,
    revision: s.revision,
    config: { ...cfg, cpuLimit, rollNo: undefined },
    tenants,
    policy: s.policy,
    vms: s.vms.filter(visible),
    bills: tenants.map((t) => bill(events, t.id, now)),
    hosts: isAdmin ? hosts(s) : [],
    groups: isAdmin ? s.groups : [],
    events: isAdmin
      ? events
      : events.map(({ usage, actor: initiator, ...e }) => ({
          ...e,
          actor: initiator === actor.id ? initiator : 'admin',
        })),
  }
}

export function api(store, { demo = false, development = demo, secret, commit, origin }) {
  const app = express()
  app.disable('x-powered-by')
  if (!development) app.set('trust proxy', 1)
  app.use(
    helmet({
      contentSecurityPolicy: development ? false : undefined,
      strictTransportSecurity: !development,
    }),
  )
  if (origin)
    app.use(
      cors({
        origin,
        methods: ['GET', 'POST', 'PATCH'],
        allowedHeaders: ['Authorization', 'Content-Type'],
      }),
    )
  app.use(express.json({ limit: '24kb' }))
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.get('/health', async (req, res) => {
    try {
      await store.ping()
    } catch {
      return res.status(503).json({ error: 'Database unavailable.' })
    }
    res.json({ roll_no: cfg.rollNo, problem: cfg.problem, commit })
  })
  app.get('/api/info', (req, res) => res.json({ demo }))
  function issue(res, u) {
    const token = jwt.sign({ sub: u.id }, secret, {
      algorithm: 'HS256',
      expiresIn: '6h',
      issuer: 'nimbuslab',
    })
    res.json({ token, user: safeUser(u) })
  }
  if (demo)
    app.post('/api/demo', async (req, res) => {
      const id = req.body?.id
      ensure(['admin', 'aiml', 'web', 'systems'].includes(id), 'Unknown demo role.')
      issue(
        res,
        (await store.read()).users.find((u) => u.id === id),
      )
    })
  const throttle = (limit) =>
    rateLimit({
      windowMs: 60_000,
      limit,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Too many attempts. Please try again in a minute.' },
    })
  app.post('/api/login', throttle(15), async (req, res) => {
    const { id, password } = req.body ?? {}
    ensure(
      typeof id === 'string' && typeof password === 'string' && password.length <= 128,
      'Enter a login and password.',
    )
    const user = (await store.read()).users.find((u) => u.id === id.trim().toLowerCase())
    ensure(await matches(user, password), 'Incorrect login or password.', 401)
    issue(res, user)
  })
  app.use('/api', (req, res, next) => {
    try {
      req.uid = jwt.verify((req.get('Authorization') || '').replace(/^Bearer /, ''), secret, {
        algorithms: ['HS256'],
        issuer: 'nimbuslab',
      }).sub
    } catch {
      return next(new Problem('Sign in to continue.', 401))
    }
    next()
  })
  function user(s, id) {
    const u = s.users.find((u) => u.id === id)
    ensure(u, 'Account unavailable.', 401)
    return u
  }
  const get = (fn) => async (req, res) => {
    const s = await store.read()
    res.json(fn(s, user(s, req.uid), req.params))
  }
  const mutate =
    (fn, status = 200) =>
    async (req, res) => {
      const result = await store.write((s) =>
        fn(
          s,
          user(s, req.uid),
          req.body ?? {},
          Math.max(Date.now(), s.events.at(-1)?.at || 0),
          req.params,
        ),
      )
      res.status(status).json(result)
    }
  app.get('/api/state', get(snapshot))
  app.get(
    '/api/hosts',
    get((s, a) => {
      admin(a)
      return hosts(s)
    }),
  )
  app.get(
    '/api/vms',
    get((s, a) => s.vms.filter((v) => a.role === 'admin' || a.id === v.tenant)),
  )
  app.get(
    '/api/tenants/:id/bill',
    get((s, a, p) => bill(s.events, tenantOf(s, a, p.id).id, Date.now())),
  )
  app.post(
    '/api/vms',
    mutate((s, a, b, t) => create(s, a, b, t), 201),
  )
  app.patch(
    '/api/vms/:id',
    mutate((s, a, b, t, p) => change(s, a, p.id, b, t)),
  )
  app.patch(
    '/api/policy',
    mutate((s, a, b, t) => policy(s, a, b.policy, t)),
  )
  app.post(
    '/api/consolidate',
    mutate((s, a, b, t) => consolidate(s, a, t)),
  )
  app.post(
    '/api/groups',
    mutate((s, a, b, t) => groupFor(s, a, b, t), 201),
  )
  app.post(
    '/api/groups/:id/samples',
    mutate((s, a, b, t, p) => sample(s, a, p.id, b.samples, t)),
  )
  app.post('/api/tenants', throttle(15), async (req, res) => {
    admin(user(await store.read(), req.uid))
    const u = await account(req.body ?? {})
    await store.write((s) => {
      const actor = user(s, req.uid)
      admin(actor)
      ensure(!s.users.some((existing) => existing.id === u.id), 'This login is already taken.', 409)
      s.users.push(u)
      log(s, actor, Date.now(), 'Tenant added', u.name, null, u.id)
    })
    res.status(201).json(safeUser(u))
  })
  app.post('/api/suggest', throttle(20), async (req, res) => {
    user(await store.read(), req.uid)
    res.json(await suggest(req.body?.prompt))
  })
  app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown endpoint.' }))
  app.use((err, req, res, next) => {
    if (err instanceof Problem) return res.status(err.status).json({ error: err.message })
    if (err.status === 400 || err.status === 413)
      return res.status(err.status).json({ error: 'Invalid or oversized JSON body.' })
    console.error('API error:', err.name, err.code ?? '')
    res.status(500).json({ error: 'Request failed. Check service availability and try again.' })
  })
  return app
}
