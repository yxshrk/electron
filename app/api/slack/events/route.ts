// POST /api/slack/events — Slack Events API: URL verification + file_shared.
// A dropped screenshot/recording → (TODO) InsForge Storage → media on the run.

import { background } from '@/lib/slack/after';
import { downloadFile, fileInfo } from '@/lib/slack/client';
import { isSignedSlackRequest } from '@/lib/slack/verify';

export const runtime = 'nodejs';

/** The subset of the Slack Events API envelope this route reads. */
interface SlackEventEnvelope {
  type?: string;
  challenge?: string;
  event?: {
    type?: string;
    file_id?: string;
  };
}

/**
 * Handles Slack Events API callbacks.
 *
 * @param req Signed Slack events request.
 * @returns The URL-verification challenge, or an immediate acknowledgement.
 * @sideEffects Verifies the Slack signature and queues attachment handling in the background.
 */
export async function POST(req: Request): Promise<Response> {
  const rawBody = await req.text();

  // Slack signs every request, including the one-time URL verification handshake.
  if (!isSignedSlackRequest(req, rawBody)) {
    return new Response('invalid signature', { status: 401 });
  }

  let body: SlackEventEnvelope;
  try {
    body = JSON.parse(rawBody) as SlackEventEnvelope;
  } catch {
    return new Response('invalid JSON body', { status: 400 });
  }

  if (body.type === 'url_verification') {
    return Response.json({ challenge: body.challenge });
  }

  const fileId = body.event?.type === 'file_shared' ? body.event.file_id : undefined;
  if (fileId) background(handleSharedFile(fileId));

  return new Response('ok', { status: 200 });
}

/**
 * Downloads a file shared in a Reflex thread.
 *
 * @param fileId Slack file ID from the `file_shared` event.
 * @returns Nothing.
 * @sideEffects Calls Slack `files.info` and downloads the file. Failures are logged by `background`.
 */
async function handleSharedFile(fileId: string): Promise<void> {
  const info = await fileInfo(fileId);
  const bytes = await downloadFile(info.url_private_download);
  // TODO: upload to InsForge Storage `reflex-evidence` at runs/{runId}/{kind}-{ts}.{ext},
  //   then POST /api/runs/{runId}/media. runId is resolved from the thread the
  //   recorder/command opened.
  void bytes;
}
