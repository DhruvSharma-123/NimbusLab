import { randomUUID } from 'node:crypto'
import { settings as cfg, cpuLimit, hour } from './config.js'

export class Problem extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}
export function ensure(condition, message, code) {
  if (!condition) throw new Problem(message, code)
}
export function validName(name, label = 'Name') {
  ensure(
    typeof name === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9 ._-]{0,39}$/.test(name.trim()),
    label +
      ' must start with a letter or number. Use 1–40 letters, numbers, spaces, dots, dashes or underscores.',
  )
  return name.trim()
}
export function integer(value, label, max, min = 1) {
  ensure(
    Number.isInteger(value) && value >= min && value <= max,
    label + ' must be a whole number from ' + min + ' to ' + max + '.',
  )
  return value
}
export function initial(users) {
  const hosts = Array.from({ length: cfg.hostCount }, (_, i) => ({
    id: 'host-0' + (i + 1),
    online: true,
  }))
  return { revision: 0, policy: cfg.defaultPolicy, hosts, users, groups: [], vms: [], events: [] }
}
// Only running machines reserve capacity. All checks use this same calculation.
export function hosts(s) {
  return s.hosts.map((h) => {
    const active = s.vms.filter((v) => v.host === h.id && v.status === 'Running')
    const cpu = active.reduce((n, v) => n + v.cpu, 0)
    const ram = active.reduce((n, v) => n + v.ram, 0)
    return {
      ...h,
      count: active.length,
      cores: cfg.cores,
      cpuLimit,
      ramLimit: cfg.ram,
      cpu,
      ram,
      cpuFree: cpuLimit - cpu,
      ramFree: cfg.ram - ram,
    }
  })
}
export function log(s, actor, at, type, detail, vm, tenant) {
  const event = {
    seq: s.events.length + 1,
    at,
    type,
    actor: actor.id,
    detail,
    tenant: vm?.tenant ?? tenant ?? null,
    usage: hosts(s).map((h) => [h.cpu, h.ram]),
  }
  if (vm) Object.assign(event, { vm: vm.id, name: vm.name, host: vm.host, cpu: vm.cpu, ram: vm.ram })
  if (type === 'Started') Object.assign(event, { cpuRate: cfg.cpuRate, ramRate: cfg.ramRate })
  s.events.push(event)
}
export const fits = (h, v) => h.cpuFree >= v.cpu && h.ramFree >= v.ram
function rejection(pool, v) {
  if (!pool.some((h) => h.cpuFree >= v.cpu)) return 'No host has ' + v.cpu + ' free vCPU.'
  if (!pool.some((h) => h.ramFree >= v.ram)) return 'No host has ' + v.ram + ' GB free RAM.'
  return 'No single host has both ' + v.cpu + ' free vCPU and ' + v.ram + ' GB free RAM.'
}
function pick(pool, vm, policy) {
  const available = pool.filter((h) => fits(h, vm))
  // Keep powered-down hosts asleep unless the active pool cannot fit the request.
  const active = available.filter((h) => h.online)
  const options = active.length ? active : available
  if (policy === 'Best-Fit') {
    const score = (h) => (h.cpuFree - vm.cpu) / cpuLimit + (h.ramFree - vm.ram) / cfg.ram
    options.sort((a, b) => score(a) - score(b))
  }
  ensure(options.length, rejection(pool, vm), 409)
  return options[0]
}
function power(s, actor, at, id, online) {
  const h = s.hosts.find((h) => h.id === id)
  if (h.online !== online) {
    h.online = online
    log(s, actor, at, online ? 'Powered on' : 'Powered off', id)
  }
}
export function admin(actor) {
  ensure(actor.role === 'admin', 'Administrator access required.', 403)
}
export function tenantOf(s, actor, id) {
  ensure(actor.role === 'admin' || actor.id === id, 'Access denied.', 403)
  const tenant = s.users.find((u) => u.id === id && u.role === 'tenant')
  ensure(tenant, 'Choose an existing tenant.', 404)
  return tenant
}
export function create(s, actor, input, at, group = null) {
  const tenant = tenantOf(s, actor, input.tenant ?? actor.id).id
  const name = validName(input.name, 'VM name')
  ensure(
    !s.vms.some(
      (v) =>
        v.tenant === tenant && v.status !== 'Terminated' && v.name.toLowerCase() === name.toLowerCase(),
    ),
    'This tenant already has an active VM with that name.',
    409,
  )
  integer(input.cpu, 'vCPU', cpuLimit)
  integer(input.ram, 'RAM in GB', cfg.ram)
  ensure(cfg.images.includes(input.image), 'Choose an OS image from the catalogue.')
  const vm = {
    id: randomUUID(),
    name,
    tenant,
    image: input.image,
    cpu: input.cpu,
    ram: input.ram,
    group,
    status: 'Running',
    created: at,
  }
  vm.host = pick(hosts(s), vm, s.policy).id
  power(s, actor, at, vm.host, true)
  s.vms.push(vm)
  log(s, actor, at, 'Created', s.policy + ' placement on ' + vm.host, vm)
  log(s, actor, at, 'Started', 'Running on ' + vm.host, vm)
  return vm
}
function move(s, actor, at, v, to, why) {
  const from = v.host
  power(s, actor, at, to, true)
  v.host = to
  log(s, actor, at, 'Migrated', from + ' → ' + to + ' · ' + why, v)
}
export function change(s, actor, id, { action, target }, at) {
  const v = s.vms.find((v) => v.id === id && (actor.role === 'admin' || v.tenant === actor.id))
  ensure(v, 'VM not found.', 404)
  ensure(v.status !== 'Terminated', 'A terminated VM cannot be changed.', 409)
  const pool = hosts(s)
  switch (action) {
    case 'start': {
      ensure(v.status === 'Stopped', 'This VM is already running.', 409)
      const home = pool.find((h) => h.id === v.host)
      if (!fits(home, v)) move(s, actor, at, v, pick(pool, v, s.policy).id, 'automatic restart')
      power(s, actor, at, v.host, true)
      v.status = 'Running'
      log(s, actor, at, 'Started', 'Running on ' + v.host, v)
      break
    }
    case 'stop':
      ensure(v.status === 'Running', 'This VM is already stopped.', 409)
      v.status = 'Stopped'
      log(s, actor, at, 'Stopped', 'Resources released on ' + v.host, v)
      break
    case 'terminate':
      v.status = 'Terminated'
      log(s, actor, at, 'Terminated', 'VM retired from ' + v.host, v)
      break
    case 'migrate': {
      admin(actor)
      ensure(v.status === 'Running', 'Only running VMs can be migrated.', 409)
      const dest = pool.find((h) => h.id === target)
      ensure(dest && target !== v.host, 'Select a different destination host.')
      ensure(
        fits(dest, v),
        target + ' has only ' + dest.cpuFree + ' vCPU and ' + dest.ramFree + ' GB RAM free.',
        409,
      )
      move(s, actor, at, v, target, 'live migration')
      break
    }
    default:
      throw new Problem('Use start, stop, terminate or migrate.')
  }
  return v
}
export function policy(s, actor, value, at) {
  admin(actor)
  ensure(cfg.policies.includes(value), 'Unknown placement policy.')
  s.policy = value
  log(s, actor, at, 'Policy changed', value)
  return { policy: value }
}

// Replay every interval. A migration never resets a running clock.
// Preserve full precision until the UI formats the total in rupees.
export function bill(events, tenant, now) {
  const lines = new Map()
  for (const e of events) {
    if (e.tenant !== tenant || !e.vm) continue
    if (e.type === 'Started') {
      if (!lines.has(e.vm))
        lines.set(e.vm, { id: e.vm, name: e.name, ms: 0, cpuCost: 0, ramCost: 0, periods: [] })
      lines
        .get(e.vm)
        .periods.push({
          start: e.at,
          end: null,
          cpu: e.cpu,
          ram: e.ram,
          cpuRate: e.cpuRate,
          ramRate: e.ramRate,
        })
    } else if (e.type === 'Stopped' || e.type === 'Terminated') {
      const last = lines.get(e.vm)?.periods.at(-1)
      if (last && last.end === null) last.end = e.at
    }
  }
  let total = 0,
    rate = 0,
    ms = 0
  for (const line of lines.values()) {
    for (const p of line.periods) {
      const duration = Math.max(0, (p.end ?? now) - p.start)
      line.ms += duration
      line.cpuCost += (duration / hour) * p.cpu * p.cpuRate
      line.ramCost += (duration / hour) * p.ram * p.ramRate
      if (p.end === null) rate += p.cpu * p.cpuRate + p.ram * p.ramRate
    }
    ms += line.ms
    line.total = line.cpuCost + line.ramCost
    total += line.total
  }
  return { tenant, asOf: now, rate, total, ms, lines: [...lines.values()] }
}

// Try emptying lightly loaded hosts. Commit a plan only if all of that host's
// VMs fit elsewhere. Each individual move respects both limits, even mid-plan.
export function consolidate(s, actor, at) {
  admin(actor)
  const before = hosts(s).filter((h) => h.online).length
  const weight = (x) => x.cpu / cpuLimit + x.ram / cfg.ram
  let moves = 0
  const ids = hosts(s)
    .filter((h) => h.online)
    .sort((a, b) => weight(a) - weight(b))
    .map((h) => h.id)
  for (const id of ids) {
    const pool = hosts(s).filter((h) => h.id !== id && h.online && h.count > 0)
    const items = s.vms
      .filter((v) => v.host === id && v.status === 'Running')
      .sort((a, b) => weight(b) - weight(a))
    const plan = []
    for (const v of items) {
      if (!pool.some((h) => fits(h, v))) break
      const dest = pick(pool, v, 'Best-Fit')
      dest.cpuFree -= v.cpu
      dest.ramFree -= v.ram
      plan.push([v, dest.id])
    }
    if (plan.length !== items.length) continue
    for (const [v, to] of plan) {
      move(s, actor, at, v, to, 'consolidation')
      moves++
    }
    power(s, actor, at, id, false)
  }
  const after = hosts(s).filter((h) => h.online).length
  const saved = (before - after) * cfg.idleWatts
  log(
    s,
    actor,
    at,
    'Consolidated',
    moves + ' migrations · ' + (before - after) + ' hosts switched off · ' + saved + ' W saved',
  )
  return { moves, before, after, saved }
}

export function groupFor(s, actor, input, at) {
  admin(actor)
  const v = s.vms.find((v) => v.id === input.vm && v.status === 'Running' && !v.group)
  ensure(v, 'Choose a running VM that is outside a group.', 409)
  integer(input.threshold, 'Threshold', 99)
  integer(input.max, 'Maximum size', 20, 2)
  const group = {
    id: randomUUID(),
    name: validName(input.name, 'Group name'),
    tenant: v.tenant,
    template: { cpu: v.cpu, ram: v.ram, image: v.image, tenant: v.tenant },
    threshold: input.threshold,
    max: input.max,
    average: null,
    samples: {},
    serial: 1,
  }
  ensure(
    !s.groups.some((g) => g.name.toLowerCase() === group.name.toLowerCase()),
    'Group name already in use.',
    409,
  )
  v.group = group.id
  s.groups.push(group)
  log(s, actor, at, 'Group created', group.name + ' · threshold ' + group.threshold + '%', v)
  return group
}
export function sample(s, actor, id, samples, at) {
  admin(actor)
  const group = s.groups.find((g) => g.id === id)
  ensure(group, 'Group not found.', 404)
  const members = s.vms.filter((v) => v.group === id && v.status !== 'Terminated')
  const running = members.filter((v) => v.status === 'Running')
  ensure(running.length, 'Start a member before sampling.', 409)
  const values = running.map((v) => integer(samples?.[v.id], 'CPU load for ' + v.name, 100, 0))
  group.samples = Object.fromEntries(running.map((v, i) => [v.id, values[i]]))
  group.average = values.reduce((a, b) => a + b, 0) / values.length
  let detail = 'Below or at threshold. No change.'
  if (group.average > group.threshold) {
    if (members.length >= group.max) detail = 'Group already at maximum size.'
    else {
      let name
      do {
        name = group.name.slice(0, 30) + '-' + ++group.serial
      } while (
        s.vms.some((v) => v.tenant === group.tenant && v.name.toLowerCase() === name.toLowerCase())
      )
      try {
        const v = create(s, actor, { ...group.template, name }, at, id)
        detail = 'Added ' + v.name + ' on ' + v.host + '.'
      } catch (e) {
        if (!(e instanceof Problem)) throw e
        detail = 'Scale-out skipped. ' + e.message
      }
    }
  }
  log(
    s,
    actor,
    at,
    'CPU sampled',
    group.name + ' · ' + group.average.toFixed(1) + '% · ' + detail,
    null,
    group.tenant,
  )
  return { detail, average: group.average }
}
