import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { MongoClient } from 'mongodb'
import { bootstrap } from './bootstrap.js'

// Demo only. Synchronous read/modify/rename keeps local writes in order in a
// single Node process. The cloud entry point refuses to choose this adapter.
export async function localStore(folder = '.local') {
  mkdirSync(folder, { recursive: true })
  const file = folder + '/demo.json'
  const save = (s) => {
    writeFileSync(file + '.tmp', JSON.stringify(s), { mode: 0o600 })
    renameSync(file + '.tmp', file)
  }
  if (!existsSync(file)) save(await bootstrap(true))
  const read = () => JSON.parse(readFileSync(file, 'utf8'))
  return {
    read,
    ping: () => read().revision,
    close: () => {},
    write: (fn) => {
      const s = read()
      const result = fn(s)
      s.revision++
      save(s)
      return result
    },
  }
}

export async function mongoStore(uri) {
  const client = new MongoClient(uri, { maxPoolSize: 10, serverSelectionTimeoutMS: 12000 })
  await client.connect()
  const db = client.db('nimbuslab')
  const state = db.collection('cluster')
  const events = db.collection('events')
  const key = { _id: 'pool' }
  try {
    await events.createIndex({ seq: 1 }, { unique: true })
    if (!(await state.findOne(key))) {
      const { events: ignored, ...seed } = await bootstrap(false)
      await state.updateOne(key, { $setOnInsert: { ...seed, lastSeq: 0 } }, { upsert: true })
    }
  } catch (e) {
    await client.close()
    throw e
  }

  async function read(session) {
    const current = await state.findOne(key, { session })
    // Events are append-only. Match the exact revision even if a write commits
    // in between these two reads.
    const history = await events
      .find({ seq: { $lte: current.lastSeq } }, { session, projection: { _id: 0 } })
      .sort({ seq: 1 })
      .toArray()
    return { ...current, events: history }
  }
  async function write(fn) {
    return client.withSession((session) =>
      session.withTransaction(
        async () => {
          const s = await read(session)
          const result = fn(s)
          const { events: history, ...next } = s
          next.revision++
          next.lastSeq = history.length
          // Every placement touches the same pool document. A concurrent writer
          // causes a transaction retry, so capacity is checked again before commit.
          await state.replaceOne(key, next, { session })
          const added = history.slice(s.lastSeq)
          if (added.length) await events.insertMany(added, { session })
          return result
        },
        { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
      ),
    )
  }
  return { read, write, ping: () => db.command({ ping: 1 }), close: () => client.close() }
}
