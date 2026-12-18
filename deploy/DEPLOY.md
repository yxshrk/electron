# Deploying Reflex to Vercel

Reflex is a standard Next.js app, so it deploys to Vercel with no custom build step. `vercel.json`
gives every API route a 300-second budget, because the confirm → diagnose → dispatch cascade can
outlast the default.

## 1. Import the repository

1. In the Vercel dashboard, choose **Add New → Project** and import this repository.
2. Keep the **Next.js** framework preset and the repository root as the root directory.
3. Add the environment variables below, then **Deploy**.

Or from the CLI:

```bash
npm i -g vercel
vercel link
vercel env pull .env.local   # pull anything already set in the dashboard
vercel --prod
```

## 2. Environment variables

[`.env.example`](../.env.example) documents every variable. For production:

```bash
NEXT_PUBLIC_APP_URL=https://<your-project>.vercel.app
REFLEX_BACKEND=real
REFLEX_AUTO_DISPATCH=false
INSFORGE_PROJECT_URL=https://<appkey>.<region>.insforge.app
INSFORGE_SERVICE_KEY=<insforge-service-key>
SLACK_SIGNING_SECRET=<slack-signing-secret>
SLACK_BOT_TOKEN=<xoxb-token>
DEFAULT_GITHUB_REPO=https://github.com/<owner>/<repo>
GITHUB_TOKEN=<token with contents + pull-requests access>
GITHUB_BASE_BRANCH=main
OPENROUTER_API_KEY=<optional: enables vision + embeddings>
REPLICAS_API_KEY=<optional: live agent dispatch>
REPLICAS_ENVIRONMENT_ID=<optional>
REPLICAS_WEBHOOK_SECRET=<recommended whenever Replicas is enabled>
```

Server-only secrets must **not** use the `NEXT_PUBLIC_` prefix, which ships values to the browser.

## 3. Point the Slack app at the deployment

```text
/reflex-report -> https://<your-project>.vercel.app/api/slack/reflex-report
/reflex-record -> https://<your-project>.vercel.app/api/slack/reflex-record
Interactivity  -> https://<your-project>.vercel.app/api/slack/interactions
Events         -> https://<your-project>.vercel.app/api/slack/events
```

## Platform constraints the design accounts for

1. **SSE, not WebSockets.** Vercel functions don't hold inbound WebSockets, so
   `/api/runs/{runId}/events` streams Server-Sent Events.
2. **Function duration caps** (300s on Hobby, 800s on Pro). Long agent work runs out-of-band:
   Replicas calls back through `/api/replicas/webhook`, and `setStatus` pushes Slack cards
   server-side so they don't depend on a live poll.
3. **4.5 MB request body limit.** Recordings and screenshots go to InsForge Storage; routes pass URLs.
4. **Node runtime, not Edge**, for API routes (`export const runtime = 'nodejs'`).
