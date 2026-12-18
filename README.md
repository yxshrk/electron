# Reflex

**From "the export just hangs" in Slack to a reproduced bug and a fix PR, without anyone writing a ticket.**

[![CI](https://github.com/yxshrk/electron/actions/workflows/ci.yml/badge.svg)](https://github.com/yxshrk/electron/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-14-000000?logo=nextdotjs&logoColor=white)
![Postgres](https://img.shields.io/badge/Postgres-pgvector-336791?logo=postgresql&logoColor=white)

Reflex sits between the people who hit bugs and the people who fix them. A salesperson, founder or
engineer reports a problem from Slack or records their screen while it happens. Reflex turns that
into a confirmed bug brief, ranks hypotheses against the actual codebase, and dispatches a coding
agent that has to **reproduce the failure before it is allowed to fix it**. The result is a pull
request that links back to the original report.

![Run detail: the confirmed report, normalized observation and the nine-stage pipeline](docs/images/run-detail.png)

## How it works

```mermaid
flowchart LR
    A["Slack /reflex-report<br/>or screen recorder"] --> B["Context + media<br/>stored on the run"]
    B --> C["Draft bug brief"]
    C --> D{"Human confirms<br/>in Slack"}
    D --> E["Diagnose: role lens +<br/>code grounding"]
    E --> F{"Approve<br/>dispatch"}
    F --> G["Agent reproduces<br/>in a sandbox"]
    G --> H["Fix + verify"]
    H --> I["Pull request"]
    I -. status pushed back .-> A
```

1. **Intake.** `/reflex-report` pulls the last 100 channel messages and 3 attachments. `/reflex-record`
   opens a browser recorder that captures the screen, console and network activity.
2. **Confirm.** Reflex drafts a structured brief (where, actual, expected, evidence, missing info) and
   posts it to Slack with Confirm / Edit / Add attachment. Nothing expensive runs until a human confirms.
3. **Diagnose.** The reporter's role sets the diagnostic lens: a CSM's "it hangs" is treated as a
   reproducible fault, a founder's "reports feel slow" is broken into candidate causes. Hypotheses
   are grounded in the target repo with pgvector code search and grep.
4. **Dispatch.** After a second approval, the top hypothesis goes to a [Replicas](https://replicas.dev)
   sandbox agent, or to a deterministic scripted fallback when no agent is configured.
5. **Prove, fix, ship.** The agent must make the failing reproduction pass. Evidence (root cause, fix,
   verification commands, PR link) is persisted and pushed back to the Slack thread and the dashboard.

Every transition is an append-only `run_events` row, so Slack and the dashboard render the same state
machine. Updates stream over Server-Sent Events.

## Features

- **Two-gate human-in-the-loop.** Confirm the report, then approve dispatch. Agents never spend
  tokens on a misunderstood bug.
- **Reproduction as proof.** Confidence comes from a failing command that starts passing, not from
  a model's opinion.
- **Role-aware diagnosis.** The same symptom gets differently scoped work for sales, product,
  founders and engineers.
- **Graceful degradation.** Without a model key, vision and diagnosis fall back to deterministic
  segmentation. Without InsForge, the dashboard serves a demo fixture. Without Replicas, a scripted
  agent opens a real PR through the GitHub API.
- **Serverless-safe.** Background work runs through `waitUntil`, and gate cards are pushed from the
  status writer, so they survive function timeouts.

![Diagnoses overview dashboard](docs/images/dashboard.png)

## Tech stack

| Layer | Choice |
| --- | --- |
| App and API | Next.js 14 (App Router, route handlers, Node runtime), React 18, TypeScript (strict) |
| Data | [InsForge](https://insforge.dev): Postgres + pgvector, object storage for recordings |
| Models | OpenRouter (vision on sampled frames, embeddings for code search) |
| Agents | Replicas sandboxed coding agents, with a scripted GitHub API fallback |
| Integrations | Slack slash commands, Block Kit, Events API; GitHub REST |
| Hosting | Vercel (Fluid Compute, 300s route budget) |

## Getting started

Requires Node.js 20 or later.

```bash
git clone https://github.com/yxshrk/electron.git reflex
cd reflex
npm install
cp .env.example .env.local   # works as-is for local exploration
npm run dev
```

With no credentials you can still:

- open `http://localhost:3000/dashboard` to browse a complete demo run,
- open `http://localhost:3000/test-fixtures/reports` to trigger the seeded export-hang bug,
- run `npm run reflex:scripted-fallback` to see the agent's PR body and evidence as a dry run.

To run the full pipeline, fill in the InsForge, Slack, GitHub and (optionally) OpenRouter and
Replicas variables documented in [`.env.example`](.env.example). Apply the SQL in [`migrations/`](migrations)
to your Postgres database. See [`deploy/DEPLOY.md`](deploy/DEPLOY.md) for Vercel and Slack app setup.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Next.js dev server |
| `npm run check` | Typecheck, lint, format check and unit tests (what CI runs, minus the build) |
| `npm test` | Unit tests (`node:test` via `tsx`) |
| `npm run test:slack` | Slack signature, Block Kit and mock run-lifecycle checks |
| `npm run test:export-large:repro` | Reproduce the seeded export hang (expected to fail) |
| `npm run test:export-large:fixed` | Verify the known fix |
| `npm run reflex:scripted-fallback` | Dry-run the scripted agent on the example dispatch input |

## Project structure

```text
app/
  api/runs/            run lifecycle: create, context, media, draft, confirm, diagnose, dispatch, SSE events
  api/slack/           slash commands, interactivity and Events API (all signature-verified)
  api/replicas/        agent webhook and evidence callback
  dashboard/           run list and run detail views
  debug/[runId]/       browser screen recorder
  test-fixtures/       the deliberately buggy report export the agent fixes
lib/
  diagnosis/           segmentation, vision, role-lens diagnosis, report drafting
  grounding/           repo indexing, pgvector search, grep hints
  insforge/            database, storage, status writer and shared contract types
  slack/               Web API client, Block Kit builders, backend client, request verification
  dashboard/           read model and view helpers
agent/replicas/        prompt building, Replicas dispatch, scripted fallback
migrations/            Postgres schema (runs, events, evidence, pgvector code chunks)
tests/                 unit tests
docs/                  technical design, demo runbook, original pitch
```

## Security notes

- Every Slack route verifies the request signature against the raw body with a five-minute replay
  window, and rejects all requests when `SLACK_SIGNING_SECRET` is unset.
- When `REPLICAS_WEBHOOK_SECRET` is set, the agent webhook only accepts a per-run HMAC token that
  Reflex registers with the agent, and the internal evidence callback requires the secret in a header.
- The InsForge service key is server-only and never sent to the browser.
- The `/api/runs/*` routes are not authenticated yet. The browser recorder calls them directly, so
  deploy behind your own auth or network controls before exposing Reflex beyond a trusted team.

## Documentation

- [Technical design](docs/TECHNICAL_DOCUMENT.md): contracts, state machine, prompts and data model
- [Demo runbook](docs/DEMO_RUNBOOK.md): setup and rehearsal checklist
- [Slack module](lib/slack/README.md): commands, flows and wire shapes
- [Original pitch](docs/PITCH.md): the hackathon concept this grew from
