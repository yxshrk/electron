import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { isSignedSlackRequest, verifySlackRequest } from '../lib/slack/verify';

const SECRET = 'test-signing-secret';
const RAW_BODY = 'token=x&team_id=T1&command=%2Freflex-report';

function sign(secret: string, timestamp: string, rawBody: string): string {
  return `v0=${createHmac('sha256', secret).update(`v0:${timestamp}:${rawBody}`).digest('hex')}`;
}

function slackRequest(signature: string, timestamp: string): Request {
  return new Request('http://localhost/api/slack/events', {
    method: 'POST',
    headers: { 'x-slack-signature': signature, 'x-slack-request-timestamp': timestamp },
  });
}

test('verifySlackRequest accepts a genuine signature', () => {
  const timestamp = '1700000000';
  assert.equal(
    verifySlackRequest({
      signingSecret: SECRET,
      signature: sign(SECRET, timestamp, RAW_BODY),
      timestamp,
      rawBody: RAW_BODY,
      nowSeconds: 1700000005,
    }),
    true,
  );
});

test('verifySlackRequest rejects forged, stale, and unsigned requests', () => {
  const timestamp = '1700000000';
  const good = sign(SECRET, timestamp, RAW_BODY);
  const base = { signingSecret: SECRET, timestamp, rawBody: RAW_BODY, nowSeconds: 1700000005 };

  assert.equal(verifySlackRequest({ ...base, signature: 'v0=deadbeef' }), false);
  assert.equal(verifySlackRequest({ ...base, signature: good, rawBody: `${RAW_BODY}&tampered=1` }), false);
  assert.equal(verifySlackRequest({ ...base, signature: good, nowSeconds: 1700099999 }), false);
  assert.equal(verifySlackRequest({ ...base, signature: null }), false);
  assert.equal(verifySlackRequest({ ...base, signature: good, timestamp: 'not-a-number' }), false);
});

test('verifySlackRequest fails closed when the signing secret is empty', () => {
  const timestamp = '1700000000';
  // Anyone can compute an HMAC with an empty key, so this must never verify.
  assert.equal(
    verifySlackRequest({
      signingSecret: '',
      signature: sign('', timestamp, RAW_BODY),
      timestamp,
      rawBody: RAW_BODY,
      nowSeconds: 1700000005,
    }),
    false,
  );
});

test('isSignedSlackRequest reads the signing secret and Slack headers', () => {
  const previous = process.env.SLACK_SIGNING_SECRET;
  const timestamp = String(Math.floor(Date.now() / 1000));
  try {
    process.env.SLACK_SIGNING_SECRET = SECRET;
    assert.equal(
      isSignedSlackRequest(slackRequest(sign(SECRET, timestamp, RAW_BODY), timestamp), RAW_BODY),
      true,
    );

    delete process.env.SLACK_SIGNING_SECRET;
    const originalError = console.error;
    console.error = () => {};
    try {
      assert.equal(
        isSignedSlackRequest(slackRequest(sign('', timestamp, RAW_BODY), timestamp), RAW_BODY),
        false,
      );
    } finally {
      console.error = originalError;
    }
  } finally {
    if (previous === undefined) delete process.env.SLACK_SIGNING_SECRET;
    else process.env.SLACK_SIGNING_SECRET = previous;
  }
});
