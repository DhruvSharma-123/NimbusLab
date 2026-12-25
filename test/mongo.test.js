import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mongoStore } from '../server/store.js'
import { create } from '../server/engine.js'
import { randomBytes } from 'node:crypto'
import { settings } from '../server/config.js'

// npm install --no-save mongodb-memory-server-core@10 before MONGO_TEST=yes node --test test/mongo.test.js.
// An ephemeral single-node replica set exercises transactions without any Atlas credentials.
test(
  'MongoDB serializes concurrent placements and survives client restarts',
  { skip: process.env.MONGO_TEST !== 'yes' },
  async (t) => {
    const { MongoMemoryReplSet } = await import('mongodb-memory-server-core')
    const repl = await MongoMemoryReplSet.create({
      replSet: { count: 1, args: process.platform === 'win32' ? [] : ['--nounixsocket'] },
    })
    t.after(() => repl.stop())
    process.env.ADMIN_PASSWORD = randomBytes(12).toString('hex')
    process.env.TENANT_PASSWORD = randomBytes(12).toString('hex')
    const db = await mongoStore(repl.getUri())
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, (_, i) =>
        db.write((s) =>
          create(
            s,
            s.users.find((u) => u.id === 'aiml'),
            { name: 'heavy-' + i, cpu: 24, ram: 32, image: settings.images[0] },
            Date.now(),
          ),
        ),
      ),
    )
    await db.close()
    assert.equal(results.filter((x) => x.status === 'fulfilled').length, 4)
    assert.match(results.find((x) => x.status === 'rejected').reason.message, /free vCPU/)
    const restarted = await mongoStore(repl.getUri())
    const saved = await restarted.read()
    await restarted.close()
    assert.equal(saved.vms.length, 4)
    assert.equal(saved.events.length, 8)
    assert.equal(new Set(saved.vms.map((v) => v.host)).size, 4)
  },
)
