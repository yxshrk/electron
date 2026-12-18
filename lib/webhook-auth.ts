// Shared-secret check for inbound agent callbacks (`/api/replicas/webhook`, `/api/replicas/callback`).
//
// Reflex registers the webhook URL itself when it dispatches an agent, so the secret travels as a
// `token` query parameter on that URL (or an `x-reflex-webhook-secret` header for internal callers).
// When REPLICAS_WEBHOOK_SECRET is unset the check is skipped, which keeps local demos working.

import { timingSafeEqual } from 'node:crypto';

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

/**
 * Adds the webhook token to a callback URL when a secret is configured.
 *
 * @param url Absolute callback URL that an external agent will POST to.
 * @returns The URL, with `?token=` appended when REPLICAS_WEBHOOK_SECRET is set.
 */
export function withWebhookToken(url: string): string {
  const secret = configuredSecret();
  if (!secret) return url;
  const withToken = new URL(url);
  withToken.searchParams.set(QUERY_PARAM, secret);
  return withToken.toString();
}

/**
 * Checks an inbound callback against REPLICAS_WEBHOOK_SECRET.
 *
 * @param req The inbound request.
 * @returns True when no secret is configured, or when the request carries the matching secret.
 */
export function isAuthorizedWebhook(req: Request): boolean {
  const secret = configuredSecret();
  if (!secret) return true;
  const presented = req.headers.get(HEADER) ?? new URL(req.url).searchParams.get(QUERY_PARAM);
  return presented !== null && safeEqual(presented, secret);
}
