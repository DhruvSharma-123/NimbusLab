import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  initial,
  create,
  change,
  policy,
  hosts,
  bill,
  consolidate,
  groupFor,
  sample,
} from '../server/engine.js'
import { hour, settings as cfg } from '../server/config.js'
import { suggest } from '../server/sizing.js'
const a = { id: 'admin', role: 'admin' },
  t = { id: 'aiml', role: 'tenant' }
const fresh = () => initial([a, t])
let counter = 0
function add(s, cpu = 4, ram = 8, at = 0) {
  return create(s, t, { name: 'vm-' + ++counter, cpu, ram, image: cfg.images[0] }, at)
}
function act(s, v, action, h = 1, target) {
  return change(s, a, v.id, { action, target }, h * hour)
}
test('Four hosts, 1.5× CPU, no RAM overcommit, reject bad input', () => {
  const s = fresh()
  assert.equal(hosts(s).length, 4)
  assert.equal(hosts(s)[0].cpuFree, 24)
  assert.throws(() => add(s, 25, 8), /24/)
  assert.throws(() => add(s, 1, 33), /32/)
  assert.throws(() => add(s, 1.4, 0))
  assert.throws(() => add(s, '4', 8))
  assert.throws(() => create(s, t, { name: 'na', cpu: 1, ram: 1, image: 'Other' }, 0), /image/)
})
test('Best Fit minimizes normalized leftover, First Fit uses host order', () => {
  const s = fresh()
  const v = add(s, 12, 14)
  add(s, 18, 22)
  act(s, v, 'stop')
  assert.equal(add(s).host, 'host-02')
  policy(s, a, 'First-Fit', 0)
  assert.equal(add(s).host, 'host-01')
})
test('RAM, CPU and fragmented capacity have different rejection reasons', () => {
  const s = fresh()
  for (let i = 0; i < 4; i++) add(s, 1, 28)
  assert.throws(() => add(s), /8 GB free RAM/)
  const full = fresh()
  for (let i = 0; i < 4; i++) add(full, 24, 1)
  assert.throws(() => add(full), /4 free vCPU/)
  const mixed = fresh()
  for (let i = 0; i < 2; i++) add(mixed, 24, 10)
  for (let i = 0; i < 2; i++) add(mixed, 10, 32)
  assert.throws(() => add(mixed), /single host/)
})
test('Stop retains host, restart moves automatically or refuses with no state change', () => {
  const s = fresh(),
    v = add(s)
  act(s, v, 'stop')
  assert.equal(v.host, 'host-01')
  assert.equal(hosts(s)[0].cpu, 0)
  add(s, 24, 32)
  act(s, v, 'start', 2)
  assert.equal(v.host, 'host-02')
  assert.equal(s.events.at(-2).type, 'Migrated')
  act(s, v, 'stop', 3)
  for (let i = 0; i < 3; i++) add(s, 24, 32)
  assert.throws(() => act(s, v, 'start', 4), /free vCPU/)
  assert.equal(v.status, 'Stopped')
})
test('Billing excludes downtime, counts sub-hour durations, and ignores live migration', () => {
  const s = fresh(),
    v = add(s)
  act(s, v, 'migrate', 0.25, 'host-02')
  assert.equal(bill(s.events, t.id, hour).total, 16)
  act(s, v, 'stop', 1.5)
  act(s, v, 'start', 8)
  act(s, v, 'terminate', 8.5)
  const b = bill(s.events, t.id, 20 * hour)
  assert.equal(b.total, 32)
  assert.equal(b.rate, 0)
  assert.equal(b.lines[0].periods.length, 2)
  assert.throws(() => act(s, v, 'start'), /terminated/)
})
test('Tenant cannot migrate or change placement. Destination must fit.', () => {
  const s = fresh(),
    v = add(s)
  add(s, 24, 32)
  assert.throws(() => act(s, v, 'migrate', 1, 'host-02'), /only 0/)
  assert.throws(() => change(s, t, v.id, { action: 'migrate', target: 'host-03' }, 0), /Administrator/)
  assert.throws(() => policy(s, t, 'First-Fit', 0), /Administrator/)
})
test('Consolidation moves safely, reports savings and wakes hosts when needed', () => {
  const s = fresh(),
    v = add(s)
  add(s)
  act(s, v, 'migrate', 1, 'host-02')
  assert.deepEqual(consolidate(s, a, 2 * hour), { moves: 1, before: 4, after: 1, saved: 360 })
  assert.equal(hosts(s).filter((h) => h.online).length, 1)
  add(s, 24, 32)
  assert.equal(hosts(s).filter((h) => h.online).length, 2)
  assert.equal(bill(s.events, t.id, 0).total, 0)
})
test('Scale-out uses average CPU, clones template once, obeys maximum', () => {
  const s = fresh(),
    v = add(s)
  const g = groupFor(s, a, { vm: v.id, name: 'Test', threshold: 75, max: 2 }, 0)
  sample(s, a, g.id, { [v.id]: 75 }, 1)
  assert.equal(s.vms.length, 1)
  sample(s, a, g.id, { [v.id]: 76 }, 2)
  const clone = s.vms[1]
  assert.equal(clone.image, v.image)
  assert.equal(clone.tenant, v.tenant)
  assert.equal(sample(s, a, g.id, { [v.id]: 85, [clone.id]: 45 }, 3).average, 65)
  assert.match(sample(s, a, g.id, { [v.id]: 90, [clone.id]: 90 }, 4).detail, /maximum/)
})
test('Local MiniLM picks a lab and respects explicit requests', async () => {
  const r = await suggest('A Linux machine for a Python lab of 40 students')
  assert.deepEqual([r.label, r.image, r.cpu, r.ram], ['Programming', 'Ubuntu 24.04', 8, 16])
  const q = await suggest('a Debian website with 2 vCPU 6 GB')
  assert.deepEqual([q.image, q.cpu, q.ram], ['Debian 12', 2, 6])
})
