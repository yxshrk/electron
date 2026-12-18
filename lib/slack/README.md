# lib/slack — Slack front door

The human-facing Slack surface: two slash commands → run creation → confirmable report → live
status thread that mirrors the run until a PR ships.

## Files
| File | Role |
|---|---|
| `contracts.ts` | wire types: `RunCreateInput` (C1), `ReportDraft` (C2), `IntakePackage` (C3), `RunEvent` (C6), media/context inputs |
| `verify.ts` | Slack request signature verification (replay-safe) |
| `context.ts` | gather latest N channel messages (+ attachment refs) for report mode |
| `blocks.ts` | Block Kit: ack, recorder button, status timeline, report card (Confirm/Edit/Add Attachment), edit modal, PR card |
| `client.ts` | Slack Web API (postMessage / update / views.open / files / conversations.history) |
| `backend.ts` | calls the `/api/runs*` APIs; `REFLEX_BACKEND=mock` (default) uses the scripted backend |
| `mock-backend.ts` | in-memory scripted backend + RunEvent replay |

Routes: `app/api/slack/{reflex-report,reflex-record,events,interactions}/route.ts`.

## Two flows
```
/reflex-report  → createRun(mode:bug) → gather channel context → POST /context
                → draft-bug-brief → REPORT CARD in Slack (Confirm / Edit Report / Add Attachment)
                → confirm-bug-brief → diagnose → dispatch top hypothesis → status thread animates → PR card
/reflex-record  → createRun(mode:debug) → "Open Recorder" link to /debug/{runId}
                → [browser recorder owns capture → draft; Slack Confirm starts diagnose + dispatch]
                → subscribe /events → status thread mirrors progress → PR card
```
IDs: `runId`. Status: created→context_stored→clarifying→report_drafted→package_confirmed→diagnosed→dispatched→reproduced→fixed→shipped.

## Wire shapes
- `POST /api/runs` ← `RunCreateInput` (source, mode, role, repoUrl, commandText?, slackChannelId?, slackThreadTs?, slackUserId?, contextWindow?)
- `POST /api/runs/{runId}/context` ← `{ messages:[{ ts, userId, text, permalink, hasFiles }] }` — messages only
- `POST /api/runs/{runId}/media` ← one file, `storageUrl` **required**; kinds = `screenshot|video|screen_recording|audio_recording|transcript|log|other`
- `POST /api/runs/{runId}/draft-bug-brief` → `ReportDraft` (body ignored; reads stored observation)
- `POST /api/runs/{runId}/confirm-bug-brief` ← `{ bugBriefId?, editedFields?, additionalMediaArtifactIds?, confirmedBy? }`
- `GET /api/runs/{runId}/events` → SSE **named event `run-event`** (+ `done`/`error`) → use `addEventListener`, not `onmessage`. PR url in `payload.prUrl`/`url` — parser tolerant of both.
- `evidenceSummary` is **object[]** `{kind, mediaArtifactId?, summary}`.

## Tests

```bash
npm run test:slack   # signature verification, Block Kit builders, and the mock run lifecycle
```

## Configuration

- `REFLEX_BACKEND=mock` (default) runs the whole Slack flow against the in-memory scripted backend,
  with no InsForge project needed. Any other value calls the real `/api/runs*` routes.
- `SLACK_SIGNING_SECRET` is required: requests are rejected when it is unset.
- `NEXT_PUBLIC_APP_URL` must be the public URL so recorder links don't point at localhost.

## Known gaps

- Files shared into a Reflex thread are downloaded but not yet uploaded to InsForge Storage and
  attached to the run (`app/api/slack/events/route.ts`).
- Imports are extensionless on purpose: Next's webpack does not resolve `.js` → `.ts` for value imports.
