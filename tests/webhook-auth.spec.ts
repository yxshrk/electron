import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isAuthorizedInternalCallback,
  isAuthorizedWebhookForRun,
  withWebhookToken,
} from '../lib/webhook-auth';

const WEBHOOK_URL = 'https://reflex.example.com/api/replicas/webhook';
const CALLBACK_URL = 'https://reflex.example.com/api/replicas/callback';
const RUN_A = '11111111-1111-4111-8111-111111111111';
const RUN_B = '22222222-2222-4222-8222-222222222222';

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

const post = (url: string, headers?: Record<string, string>) => new Request(url, { method: 'POST', headers });

test('webhook auth is skipped when no secret is configured', () => {
  withSecret(undefined, () => {
    assert.equal(withWebhookToken(WEBHOOK_URL, RUN_A), WEBHOOK_URL);
    assert.equal(isAuthorizedWebhookForRun(post(WEBHOOK_URL), RUN_A), true);
    assert.equal(isAuthorizedInternalCallback(post(CALLBACK_URL)), true);
  });
});

test('registered webhook URL authorizes its own run only', () => {
  withSecret('s3cret', () => {
    const registered = withWebhookToken(WEBHOOK_URL, RUN_A);
    const token = new URL(registered).searchParams.get('token');
    assert.ok(token);
    assert.notEqual(token, 's3cret', 'the raw secret must not appear in the URL');
    assert.equal(isAuthorizedWebhookForRun(post(registered), RUN_A), true);
    assert.equal(isAuthorizedWebhookForRun(post(registered), RUN_B), false);
    assert.equal(isAuthorizedWebhookForRun(post(WEBHOOK_URL), RUN_A), false);
  });
});

test('internal callback accepts the secret only as a header', () => {
  withSecret('s3cret', () => {
    assert.equal(
      isAuthorizedInternalCallback(post(CALLBACK_URL, { 'x-reflex-webhook-secret': 's3cret' })),
      true,
    );
    assert.equal(
      isAuthorizedInternalCallback(post(CALLBACK_URL, { 'x-reflex-webhook-secret': 'wrong' })),
      false,
    );
    assert.equal(isAuthorizedInternalCallback(post(`${CALLBACK_URL}?token=s3cret`)), false);
    // A run-scoped webhook token must not unlock the internal callback.
    const runToken = new URL(withWebhookToken(WEBHOOK_URL, RUN_A)).searchParams.get('token') ?? '';
    assert.equal(
      isAuthorizedInternalCallback(post(CALLBACK_URL, { 'x-reflex-webhook-secret': runToken })),
      false,
    );
  });
});
