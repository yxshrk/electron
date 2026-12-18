import assert from 'node:assert/strict';
import test from 'node:test';
import { isAuthorizedWebhook, withWebhookToken } from '../lib/webhook-auth';

const URL_BASE = 'https://reflex.example.com/api/replicas/webhook';

function withSecret(secret: string | undefined, fn: () => void): void {
  const previous = process.env.REPLICAS_WEBHOOK_SECRET;
  if (secret === undefined) delete process.env.REPLICAS_WEBHOOK_SECRET;
  else process.env.REPLICAS_WEBHOOK_SECRET = secret;
  try {
    fn();
  } finally {
    if (previous === undefined) delete process.env.REPLICAS_WEBHOOK_SECRET;
    else process.env.REPLICAS_WEBHOOK_SECRET = previous;
  }
}

test('webhook auth is skipped when no secret is configured', () => {
  withSecret(undefined, () => {
    assert.equal(withWebhookToken(URL_BASE), URL_BASE);
    assert.equal(isAuthorizedWebhook(new Request(URL_BASE, { method: 'POST' })), true);
  });
});

test('registered webhook URL carries a token the route accepts', () => {
  withSecret('s3cret', () => {
    const registered = withWebhookToken(URL_BASE);
    assert.equal(new URL(registered).searchParams.get('token'), 's3cret');
    assert.equal(isAuthorizedWebhook(new Request(registered, { method: 'POST' })), true);
  });
});

test('webhook auth accepts the header and rejects missing or wrong secrets', () => {
  withSecret('s3cret', () => {
    const viaHeader = new Request(URL_BASE, {
      method: 'POST',
      headers: { 'x-reflex-webhook-secret': 's3cret' },
    });
    assert.equal(isAuthorizedWebhook(viaHeader), true);
    assert.equal(isAuthorizedWebhook(new Request(URL_BASE, { method: 'POST' })), false);
    assert.equal(isAuthorizedWebhook(new Request(`${URL_BASE}?token=wrong`, { method: 'POST' })), false);
  });
});
