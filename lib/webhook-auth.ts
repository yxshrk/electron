// Shared-secret checks for inbound agent callbacks.
//
// Two routes, two credentials, both derived from REPLICAS_WEBHOOK_SECRET:
// - `/api/replicas/webhook` is called by Replicas at a URL Reflex registers per dispatch. That URL
//   leaves our infrastructure, so it carries a per-run token, HMAC(secret, runId), which only
//   authorizes writes for that one run.
// - `/api/replicas/callback` is for trusted internal callers and accepts only the raw secret, in
//   the `x-reflex-webhook-secret` header (never a query string, which ends up in logs).
//
// When REPLICAS_WEBHOOK_SECRET is unset both checks are skipped, which keeps local demos working.

import { createHmac, timingSafeEqual } from 'node:crypto';

const HEADER = 'x-reflex-webhook-secret';
const QUERY_PARAM = 'token';

function configuredSecret(): string | undefined {
  return process.env.REPLICAS_WEBHOOK_SECRET || undefined;
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function runToken(secret: string, runId: string): string {
  return createHmac('sha256', secret).update(`replicas-webhook:${runId}`).digest('hex');
}

/**
 * Adds a run-scoped token to the webhook URL registered with an external agent.
 *
 * @param url Absolute webhook URL the agent will POST to.
 * @param runId Reflex run the agent is working on.
 * @returns The URL, with `?token=` appended when REPLICAS_WEBHOOK_SECRET is set.
 */
export function withWebhookToken(url: string, runId: string): string {
  const secret = configuredSecret();
  if (!secret) return url;
  const withToken = new URL(url);
  withToken.searchParams.set(QUERY_PARAM, runToken(secret, runId));
  return withToken.toString();
}

/**
 * Pre-check for the webhook route, run before the body is read.
 *
 * @param req The inbound webhook request.
 * @returns True when no secret is configured, or when the request carries some token.
 */
export function hasWebhookToken(req: Request): boolean {
  return !configuredSecret() || Boolean(new URL(req.url).searchParams.get(QUERY_PARAM));
}

/**
 * Checks that a webhook request carries the token issued for `runId`.
 *
 * @param req The inbound webhook request.
 * @param runId The run the request wants to write to.
 * @returns True when no secret is configured, or when the token matches that run.
 */
export function isAuthorizedWebhookForRun(req: Request, runId: string): boolean {
  const secret = configuredSecret();
  if (!secret) return true;
  const presented = new URL(req.url).searchParams.get(QUERY_PARAM);
  return presented !== null && safeEqual(presented, runToken(secret, runId));
}

/**
 * Checks an internal callback against REPLICAS_WEBHOOK_SECRET, sent as a header.
 *
 * @param req The inbound callback request.
 * @returns True when no secret is configured, or when the header matches it.
 */
export function isAuthorizedInternalCallback(req: Request): boolean {
  const secret = configuredSecret();
  if (!secret) return true;
  const presented = req.headers.get(HEADER);
  return presented !== null && safeEqual(presented, secret);
}
