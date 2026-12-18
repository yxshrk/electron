import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const dispatchRoute = readFileSync('app/api/runs/[runId]/dispatch/route.ts', 'utf8');

test('dispatch route calls the dispatcher directly instead of self-fetching dispatch-replicas', () => {
  assert.match(dispatchRoute, /dispatchConfirmedHypothesis/);
  assert.doesNotMatch(dispatchRoute, /fetch\([^)]*dispatch-replicas/);
});

test('dispatch route treats already-started runs as idempotent no-ops', () => {
  assert.match(dispatchRoute, /isDispatchAlreadyStarted\(run\.status\)/);
  assert.match(dispatchRoute, /idempotent: true/);
  assert.match(dispatchRoute, /(['"])dispatched\1, \1reproduced\1, \1fixed\1, \1shipped\1/);
});
