import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { api } from '../server/api.js'
import { localStore } from '../server/store.js'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
test('HTTP roles, login, restart persistence, health and isolation', async (t) => {
  const path = await mkdtemp(tmpdir() + '/nimbus-')
  const db = await localStore(path)
  const server = api(db, { demo: true, secret: randomBytes(32), commit: 'abcdef0' }).listen(
    0,
    '127.0.0.1',
  )
  t.after(async () => {
    server.close()
    await rm(path, { recursive: true })
  })
  await once(server, 'listening')
  async function req(route, token, body, method = body ? 'POST' : 'GET', expected = 200) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + route, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body),
    })
    const result = await response.json()
    assert.equal(response.status, expected, JSON.stringify(result).slice(0, 200))
    return result
  }
  assert.equal((await req('/health')).commit, 'abcdef0')
  await req('/api/state', null, undefined, 'GET', 401)
  const admin = (await req('/api/demo', null, { id: 'admin' })).token
  const tkn = (await req('/api/demo', null, { id: 'aiml' })).token
  const { vms, users, events, tenants, hosts } = await req('/api/state', tkn)
  assert.ok(vms.every((v) => v.tenant === 'aiml'))
  assert.ok(events.every((e) => e.tenant === 'aiml' && !e.usage))
  assert.equal(users, undefined)
  assert.equal(tenants.length, 1)
  assert.equal(hosts.length, 0)
  await req('/api/hosts', tkn, undefined, 'GET', 403)
  await req('/api/tenants/web/bill', tkn, undefined, 'GET', 403)
  const other = (await req('/api/vms', admin)).find((v) => v.tenant === 'web')
  await req('/api/vms/' + other.id, tkn, { action: 'stop' }, 'PATCH', 404)
  await req('/api/vms', tkn, { tenant: 'web' }, 'POST', 403)
  const creds = { id: 'testlab', name: 'Test Lab', password: randomBytes(16).toString('hex') }
  await req('/api/tenants', admin, creds, 'POST', 201)
  await req('/api/login', null, { ...creds, password: 'no' }, 'POST', 401)
  const login = await req('/api/login', null, creds)
  assert.equal(login.user.digest, undefined)
  const vm = await req(
    '/api/vms',
    login.token,
    { cpu: 1, ram: 2, name: 'lab', image: 'Debian 12' },
    'POST',
    201,
  )
  await req('/api/vms/' + vm.id, login.token, { action: 'stop' }, 'PATCH')
  assert.equal((await localStore(path)).read().vms.at(-1).status, 'Stopped')
})
