import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { create, change, groupFor, initial, ensure, validName } from './engine.js'
import { hour, settings as cfg } from './config.js'

const derive = promisify(scrypt)
export function safeUser({ id, name, role }) {
  return { id, name, role }
}
export async function account({ id, name, password }, role = 'tenant') {
  ensure(
    typeof id === 'string' && /^[a-z][a-z0-9_-]{2,23}$/.test(id),
    'Use 3–24 lowercase letters, numbers, dashes or underscores for the login. Start with a letter.',
  )
  ensure(
    typeof password === 'string' && password.length >= 12 && password.length <= 128,
    'Use a password of 12–128 characters.',
  )
  const salt = randomBytes(16).toString('hex')
  const digest = (await derive(password, salt, 64)).toString('hex')
  return { id, name: validName(name, 'Display name'), role, salt, digest }
}
export async function matches(user, password) {
  const key = await derive(password, user?.salt || 'missing-account', 64)
  return !!user && timingSafeEqual(key, Buffer.from(user.digest, 'hex'))
}

export async function bootstrap(demo) {
  // These random local passwords never leave this process. The demo-only sign-in
  // endpoint is bound to loopback and does not exist on the deployed API.
  const local = () => randomBytes(24).toString('hex')
  const users = await Promise.all([
    account(
      { id: 'admin', name: 'Dhruv Sharma', password: demo ? local() : process.env.ADMIN_PASSWORD },
      'admin',
    ),
    account({
      id: 'aiml',
      name: 'AI and ML Lab',
      password: demo ? local() : process.env.TENANT_PASSWORD,
    }),
    ...(demo
      ? [
          account({ id: 'web', name: 'Web Lab', password: local() }),
          account({ id: 'systems', name: 'Systems Lab', password: local() }),
        ]
      : []),
  ])
  const s = initial(users)
  if (!demo) return s
  const now = Date.now()
  const ago = (h) => now - h * hour
  const a = users[0]
  const vm = (h, name, tenant, cpu, ram, i) =>
    create(s, a, { name, tenant, cpu, ram, image: cfg.images[i] }, ago(h))
  const edit = (h, v, action, target) => change(s, a, v.id, { action, target }, ago(h))
  const one = vm(25, 'ml-training-01', 'aiml', 6, 12, 0)
  vm(23, 'web-staging', 'web', 2, 4, 1)
  const temp = vm(21, 'batch-worker', 'aiml', 6, 14, 2)
  const two = vm(19, 'systems-lab', 'systems', 4, 8, 3)
  edit(17, temp, 'stop')
  vm(16, 'api-gateway', 'web', 2, 4, 4)
  const db = vm(15, 'postgres-dev', 'web', 4, 12, 1)
  edit(14, one, 'stop')
  const old = vm(13, 'data-import', 'systems', 12, 12, 0)
  edit(12, temp, 'start')
  vm(11, 'kernel-lab', 'systems', 6, 8, 2)
  edit(10, old, 'terminate')
  edit(9, one, 'start')
  edit(8, two, 'stop')
  const nlp = vm(7, 'nlp-notebook', 'aiml', 4, 10, 0)
  edit(6, db, 'migrate', 'host-04')
  edit(5, temp, 'stop')
  edit(4, two, 'start')
  edit(3, nlp, 'migrate', 'host-03')
  vm(2, 'react-preview', 'web', 2, 4, 4)
  const python = vm(1.5, 'python-lab', 'aiml', 4, 8, 0)
  groupFor(s, a, { vm: python.id, name: 'Python workers', threshold: 75, max: 4 }, ago(1))
  return s
}
