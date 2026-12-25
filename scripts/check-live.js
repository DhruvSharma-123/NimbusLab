// Run this after deploying the exact commit you have checked out locally.
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { settings } from '../server/config.js'
const [site, api] = process.argv.slice(2)
if (!site || !api) throw Error('Usage: npm run verify -- https://frontend.example https://api.example')
const front = new URL(site).origin
const backend = new URL(api).origin
assert.ok(
  [front, backend].every((url) => url.startsWith('https://')),
  'Both deployed links must use HTTPS.',
)
const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
const options = { headers: { Origin: front }, signal: AbortSignal.timeout(100000) }
const home = await fetch(front, options)
assert.ok(home.ok && (await home.text()).includes('NimbusLab'), 'Expected the NimbusLab frontend.')
const response = await fetch(backend + '/health', options)
assert.ok(response.ok, 'Backend unavailable or database ping failed.')
const health = await response.json()
assert.equal(health.problem, settings.problem)
assert.equal(health.roll_no, settings.rollNo)
assert.equal(health.commit, sha, 'The live API and local Git HEAD differ.')
assert.equal(response.headers.get('access-control-allow-origin'), front, 'Check FRONTEND_ORIGIN.')
const info = await (await fetch(backend + '/api/info', options)).json()
assert.equal(info.demo, false, 'Production should not expose the demo.')
const guest = await fetch(backend + '/api/state', options)
assert.equal(guest.status, 401, 'Anonymous data access must be blocked.')
console.log('Verified frontend, health, origin, student ID, commit and sign-in requirement.')
console.log('Now test both logins and one create/stop/start cycle in a private browser window.')
