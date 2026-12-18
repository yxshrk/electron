// Slack request signature verification (https://api.slack.com/authentication/verifying-requests-from-slack).
// Every Slack route MUST call this on the RAW body before doing anything else.

import { createHmac, timingSafeEqual } from 'node:crypto';

const FIVE_MINUTES = 60 * 5;

export interface VerifyInput {
  signingSecret: string;
  /** X-Slack-Signature header, e.g. "v0=abc..." */
  signature: string | null;
  /** X-Slack-Request-Timestamp header (unix seconds). */
  timestamp: string | null;
  /** The exact raw request body string (NOT re-serialized JSON). */
  rawBody: string;
  /** Override for tests; defaults to now. */
  nowSeconds?: number;
}

/** Returns true iff the request genuinely came from Slack and isn't a replay. */
export function verifySlackRequest({
  signingSecret,
  signature,
  timestamp,
  rawBody,
  nowSeconds = Math.floor(Date.now() / 1000),
}: VerifyInput): boolean {
  // An empty secret would let anyone mint a valid HMAC, so fail closed.
  if (!signingSecret || !signature || !timestamp) return false;

  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  // Reject replays / stale requests.
  if (Math.abs(nowSeconds - ts) > FIVE_MINUTES) return false;

  const base = `v0:${timestamp}:${rawBody}`;
  const expected = `v0=${createHmac('sha256', signingSecret).update(base).digest('hex')}`;

  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Verifies an incoming route request against `SLACK_SIGNING_SECRET`.
 *
 * @param req The incoming request (only its Slack signature headers are read).
 * @param rawBody The raw body, already read from `req`.
 * @returns True iff the request is signed by Slack; false when the secret is not configured.
 */
export function isSignedSlackRequest(req: Request, rawBody: string): boolean {
  const signingSecret = process.env.SLACK_SIGNING_SECRET;
  if (!signingSecret) {
    console.error('SLACK_SIGNING_SECRET is not set; rejecting Slack request');
    return false;
  }
  return verifySlackRequest({
    signingSecret,
    signature: req.headers.get('x-slack-signature'),
    timestamp: req.headers.get('x-slack-request-timestamp'),
    rawBody,
  });
}
