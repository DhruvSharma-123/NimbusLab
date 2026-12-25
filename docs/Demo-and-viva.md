# NimbusLab demo and viva

The captioned local walkthrough is a rehearsal. Record your own deployed version using real service links and your own words. Avoid showing any passwords, signing keys or Atlas connection strings.

## Prepare the cloud demo

Production starts empty. Before recording, sign in as admin. Create a second tenant from **Tenants**. Launch an Ubuntu VM named python-lab for aiml with 4 vCPU and 8 GB RAM. Create a small VM for the other tenant, then move it to another host so consolidation has something to move. Under Auto-scaling, create a group from python-lab with a 75% threshold and maximum size of 4. Leave time for usage to accumulate. Confirm both logins in separate browser sessions.

## Suggested 2 minute 35 second script

| Time | On screen | Say in your own words |
| --- | --- | --- |
| 0:00–0:15 | Deployed console and /health | I’m Dhruv Sharma. NimbusLab simulates VM allocation for college labs. This endpoint shows my roll number, problem and deployed commit. |
| 0:15–0:32 | Hosts and placement selector | Each of four hosts has 16 cores and 32 GB RAM. With 1.5 times CPU overcommit, each can admit 24 vCPU. First-Fit uses host order. Best-Fit prefers less unused capacity. |
| 0:32–0:52 | Create VM and AI suggestion | I’ll request a Linux machine for a Python lab of 40 students. MiniLM selects a programming template, and I can review the proposed size before creating it. |
| 0:52–1:14 | Migrate, stop, restart | Moving a running VM checks the target host and writes an event. Stopping releases resources. Restart tries its old host first. |
| 1:14–1:33 | Event log and Billing | This bill comes from start and end events. Downtime costs nothing. A migration does not split the running period. Click the machine name for the intervals. |
| 1:33–1:54 | Auto-scaling and heatmap | I’ll simulate load above the threshold. The controller creates another VM from the template. The heatmap reads historical allocations. |
| 1:54–2:09 | Consolidate | This control moves VMs together when capacity allows. Empty hosts power down. The energy estimate assumes 120 watts of idle power for each host. |
| 2:09–2:25 | Student account | This student can see only the machines, events and charges of their own tenant. The backend also checks every request. |
| 2:25–2:35 | Architecture and repository | The React UI calls the Express API. MongoDB stores the shared pool and event history so data survives a restart. |

## Quick viva answers

1. **What is IaaS?** A service that supplies computing infrastructure such as virtual machines on demand. NimbusLab simulates it.
2. **What is a hypervisor?** Software that creates and manages virtual machines on a physical host. The scheduler here models resource allocation without booting an OS.
3. **What is resource pooling?** Multiple users share a common pool of physical resources.
4. **What is multi-tenancy?** Different groups share one service while keeping their own resources and data separate.
5. **Why 24 vCPU?** Sixteen physical cores times 1.5. Overcommit increases virtual allocations without adding physical cores.
6. **What if CPU and RAM are free on different hosts?** Reject the request. Both must fit the same machine.
7. **What if two users want the final slot?** Their writes conflict on the pool document. A retried transaction checks fresh capacity before accepting the second request.
8. **How does billing work?** Multiply each running interval in hours by the VM’s CPU and RAM rate, then sum the intervals. For one hour at 4 vCPU and 8 GB, the cost is ₹16.
9. **What is elasticity?** Adjusting allocated resources as demand changes. This group scales out by one VM for each high-load sample until a limit is reached.
10. **What is stateless here?** Restarting the backend loses no authoritative data. Accounts, hosts, VM records and billing events live in MongoDB.
11. **Which parts use AI?** MiniLM compares a workload description with example templates. Sizing rules estimate CPU and RAM. The scheduler still checks actual capacity. Separately, disclose coding and documentation assistance.
12. **What happens with 800 users?** Polling, login throttling, event replay and contention can bottleneck. Use scoped queries, pagination, billing checkpoints, staggered polls and extra API instances. More API instances do not create more virtual capacity.

## Code map for a live change

| File | What to explain |
| --- | --- |
| server/config.js | System parameters. Practice changing idleWatts locally and restarting the API. Restore the brief's required values. |
| server/index.js | Demo versus production startup and database selection |
| server/api.js | JWT validation, tenant permissions, routes and status codes |
| server/bootstrap.js | Password hashing, account creation and local sample history |
| server/engine.js | Host capacity, placement, VM lifecycle, interval replay, consolidation and scaling |
| server/store.js | Local persistence and transactional MongoDB writes |
| server/sizing.js | Tokenization, model inference, cosine similarity and sizing rules |
| src/main.jsx and src/shared.jsx | Navigation, login state, API requests and shared controls |
| src/Overview.jsx | Pool metrics, host cards, heatmap, VM list and resource graph |
| src/Management.jsx and src/Dialogs.jsx | Tenant accounts, billing, activity, scaling and action forms |

Practice a small local change and explain its effect. In the evaluation window, redeploy only when the evaluator requests it.
