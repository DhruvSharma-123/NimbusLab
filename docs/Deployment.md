# Deploy NimbusLab

This is the deployment plan for the services listed in the brief. No account has been created or connected. Use a college email and free plans only. If a provider asks for a payment card, stop and use another approved option or ask the coordinator through the class group. Never send secrets to chat or add them to the repository.

## 1. Run and check the project

In VS Code, open the extracted NimbusLab folder. Use **Terminal → New Terminal** and choose **Command Prompt** on Windows. Run each command separately.

~~~sh
node -v
npm ci
npm test
npm run build
npm run dev
~~~

Use Node 22.13+ or 24 LTS. Visit [the local demo](http://127.0.0.1:3000). Choose Administrator. Stop the server using Ctrl+C before continuing. Do not host the development server. Its two quick-login buttons are intended only for loopback testing.

## 2. Prepare your own repository

Check your official start time and deadline. The supplied PDF has blank date fields. Review the use of AI against the individual-work rule before committing. Work from your own GitHub account, make genuine commits as you make and test changes, and keep your history accurate. Do not reconstruct earlier work or backdate commits.

Create a new, empty public repository in your account. The README and diagram include your real name and university roll number as required by the brief. Check them before publication. The first commit determines the chosen problem.

From the project folder, check the author and staged files. Replace YOUR_ACCOUNT and YOUR_REPOSITORY with the actual values.

~~~sh
git config user.name
git config user.email
git init -b main
git add .
git status --short
~~~

Verify that .local, .env, passwords, database URIs, node_modules and dist are excluded. The blank .env.example is intended for the repository. Commit only when the staged content accurately reflects your work and the allowed time window.

~~~sh
git commit -m "Add NimbusLab cloud console and document AI assistance"
git remote add origin https://github.com/YOUR_ACCOUNT/YOUR_REPOSITORY.git
git push -u origin main
~~~

If you already have a repository, keep its existing remote and branch history. The ZIP deliberately does not include a Git history.

## 3. Create the database

1. Create an empty free M0 cluster in [MongoDB Atlas](https://cloud.mongodb.com/). Keep it dedicated to this assignment.
2. Create a database user with read and write access limited to the **nimbuslab** database. Store its random password privately. This is separate from the two app logins.
3. Copy the Node.js driver URI. Replace the username and password placeholders, encoding special characters in the credentials. Use the SRV URI with its normal TLS settings.
4. In Atlas Network Access, allow the [outbound IP ranges of your Render service](https://render.com/docs/outbound-ip-addresses) after creating it in step 5. Keep the list limited to the necessary ranges. The first backend start may fail until these ranges are saved.

## 4. Allocate the frontend URL

Import the root of your GitHub repo into [Vercel](https://vercel.com/), using its free personal plan. Choose Vite, the build command **npm run build**, and the output directory **dist**. The included vercel.json has these settings. Note the stable production origin beginning with https:// and ending in .vercel.app. The first build will not connect until step 6. Do not share that temporary build.

## 5. Deploy the backend

In [Render](https://dashboard.render.com/) create a free Node web service from the same repository. Leave the root directory empty. You may import [render.yaml](../render.yaml) as a Blueprint instead of entering the settings manually. Verify the selected plan is Free before continuing.

| Setting | Value |
| --- | --- |
| Build | npm ci --omit=dev |
| Start | npm start |
| Health path | /health |
| Runtime | Node 24 |
| Automatic deployment | Off in the supplied Blueprint. Deploy each tested commit manually during the allowed window. |

Use the service environment settings.

| Name | Value |
| --- | --- |
| MONGODB_URI | Private Atlas connection URI |
| FRONTEND_ORIGIN | Stable HTTPS frontend origin, without a trailing slash, path or hash |
| JWT_SECRET | Private random key. Use the Blueprint-generated value or generate locally as below. |
| ADMIN_PASSWORD | New private app password of 12–128 characters for admin |
| TENANT_PASSWORD | Different private app password of 12–128 characters for aiml |

Generate a signing key locally if setting it manually.

~~~sh
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
~~~

Copy the output privately into the backend service. Leave PORT and RENDER_GIT_COMMIT to Render. The roll number is already configured. The API reads the [actual deployment SHA](https://render.com/docs/environment-variables) and exposes it on /health. Never type an invented commit.

Once the service exists, open **Connect → Outbound** and complete the Atlas network step. Retry the deploy if necessary. Open your Render URL followed by /health. Expect roll_no 2500321530068, problem 1 and the Git SHA. The backend root / is not the app. A sleeping service can take time to wake.

## 6. Link the frontend and verify

1. Add **VITE_API_URL** in Vercel's production environment. Set it to the Render HTTPS origin without /health, /api or a trailing slash. [Vite exposes this setting to browsers](https://vercel.com/docs/frameworks/frontend/vite). Put no private values in the frontend.
2. Rebuild the frontend. Open its stable production URL in a private browser window. The local demo buttons must be absent.
3. Sign in as **admin** with ADMIN_PASSWORD. Sign in separately as **aiml** with TENANT_PASSWORD. These accounts are initialized once. A later change to seed variables does not reset existing accounts. Keep the original passwords private. Additional tenant logins can be created from Tenants.
4. Create a VM for aiml, stop it, restart it, migrate it as admin and inspect its bill. During the allowed build window, redeploy and check it still exists. Test a second tenant for isolation.
5. Check out the deployed commit locally and run the command below with your actual URLs. This checks HTTP responses, the CORS origin, roll number, problem, commit, login requirement and disabled demo mode.

~~~sh
npm run verify -- https://YOUR-FRONTEND.vercel.app https://YOUR-BACKEND.onrender.com
~~~

## 7. Submit before hour 48

- Use your college email, full name, roll number **2500321530068**, official section and **Problem 1 – NimbusLab**.
- Add the frontend URL, backend /health URL, GitHub URL, architecture PNG and a 2–3 minute unlisted YouTube or view-enabled Drive video. The supplied captioned MP4 shows a local run. Use the demo guide to record your deployed version and explanations.
- State the free services actually used. Put temporary evaluator app credentials in the private form only. Never share the Atlas password, JWT key, GitHub credentials or a personal password.
- Fill in costs and working links in README sections 4 and 7. Review section 8, disclose AI assistance fully, and only accept a declaration you can make truthfully.
- Push and deploy the final verified commit **before submitting**. Confirm the /health SHA matches the public repo. After submission, avoid pushes or redeploys through evaluation except a change explicitly requested during the viva. Keep the service available for seven days and open it daily.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| npm is not recognized | Install Node 24 LTS and reopen VS Code. On Windows use Command Prompt. |
| Missing package.json | Open the inner NimbusLab folder, then run npm ci. |
| Port 3000 in use | Stop the other process, or put PORT=3100 in your local .env and visit port 3100. |
| No demo buttons locally | Check /api/info, remove local VITE_API_URL and MONGODB_URI settings for the sample mode, then restart. |
| Cannot reach the API on the live page | Open /health, confirm Atlas access, compare both origins, then check whether Vercel rebuilt after VITE_API_URL was set. |
| Database fails at startup | Check IP ranges, database user rights, URL encoding and the initial app passwords. Use Atlas or a replica set for transactions. |
| AI sizing fails | Verify model/model_quantized.onnx and model/vocab.txt are in the Git checkout on Render. The first request loads the encoder. |
