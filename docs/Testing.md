# Checking NimbusLab

Use Node.js 24. The default suite is self-contained after npm ci. It runs ten tests and skips the optional MongoDB check. The complete suite was run during packaging with all eleven tests passing.

~~~sh
npm ci
npm test
npm run build
~~~

## Optional transaction test

The extra integration test starts a temporary MongoDB replica set on this computer. It needs an internet connection to install the test helper and download a MongoDB binary on first use. It does not connect to Atlas. For a normal demo or deployment, skip this section.

~~~sh
npm install --no-save mongodb-memory-server-core@10
~~~

On Windows Command Prompt

~~~bat
set "MONGO_TEST=yes"
npm test
set "MONGO_TEST="
~~~

On macOS or Linux

~~~sh
MONGO_TEST=yes npm test
~~~

The test submits five simultaneous requests for all 24 vCPU and 32 GB of a host. Exactly four must succeed. Reopening the client must reveal four distinct host assignments and eight lifecycle events.

## Checks performed during packaging

| Check | Result |
| --- | --- |
| CPU overcommit, non-overcommitted RAM, invalid input and both placement algorithms | Passed |
| Specific capacity errors, fragmented space, stop, restart, automatic move and failed restart | Passed |
| Live migration, termination, interval billing and tenant permissions | Passed |
| Consolidation, wake-up, group thresholds, maximum size, MiniLM inference | Passed |
| HTTP login, access control, health JSON and local persistence | Passed |
| Concurrent MongoDB writes and fresh database connection | Passed |
| Production API started locally with an empty MongoDB replica set | Passed |
| Production account login, no demo login, API restart, retained machine and bill | Passed |
| Chromium walkthrough, desktop and mobile layout, student view | Passed |

The production checks were local. No hosted deployment, seven-day uptime guarantee, live GitHub commit or 800-client load test is implied.

## Manual verification

- Click a host and verify physical, virtual, used and free resources.
- Create two VMs for different tenants. Sign in as one tenant and check the other is absent.
- Stop a running VM and check free resources and the hourly rate. Restart it and verify that the bill has a second interval.
- Migrate to another host. Verify the event and check the number of bill intervals did not change.
- Submit a CPU sample above the selected threshold. Check the new member's image and resources against the template.
- Consolidate, check the event log and try starting a VM whose old host is powered off.
- After publishing, run npm run verify as described in Deployment.md and test the evaluator credentials in a private window.
