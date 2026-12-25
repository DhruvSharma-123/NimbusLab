import { randomBytes } from 'node:crypto'
import { mongoStore, localStore } from './store.js'
import { api } from './api.js'

const env = process.env
const dev = process.argv.includes('--dev')
const demo = dev && !env.MONGODB_URI
const port = Number(env.PORT || 3000)
const commit = env.RENDER_GIT_COMMIT || env.APP_COMMIT || (dev ? 'local' : '')
if (!demo) {
  if (!env.MONGODB_URI || !env.JWT_SECRET || env.JWT_SECRET.length < 32)
    throw Error(
      'Set MONGODB_URI and a JWT_SECRET of at least 32 characters. For a local demo use npm run dev.',
    )
  if (!dev && (!/^https:\/\/[^/]+$/.test(env.FRONTEND_ORIGIN || '') || !/^[0-9a-f]{7,40}$/i.test(commit)))
    throw Error('Set FRONTEND_ORIGIN (HTTPS, no trailing slash) and the real deployment commit.')
  if (env.ADMIN_PASSWORD && env.ADMIN_PASSWORD === env.TENANT_PASSWORD)
    throw Error('Choose different initial passwords.')
}
const store = demo ? await localStore() : await mongoStore(env.MONGODB_URI)
const app = api(store, {
  demo,
  development: dev,
  commit,
  secret: demo ? randomBytes(32) : env.JWT_SECRET,
  origin: env.FRONTEND_ORIGIN,
})
const server = app.listen(port, dev ? '127.0.0.1' : '0.0.0.0')
if (dev) {
  const { createServer } = await import('vite')
  const vite = await createServer({ server: { middlewareMode: true, hmr: { server } }, appType: 'spa' })
  app.use(vite.middlewares)
}
console.log(dev ? 'NimbusLab → http://127.0.0.1:' + port : 'NimbusLab API listening on ' + port)
process.on('SIGTERM', async () => {
  server.close()
  await store.close()
  process.exit(0)
})
