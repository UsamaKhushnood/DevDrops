import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retry, withTimeout } from './retry.js';

const fast = { minDelay: 1, maxDelay: 5, jitter: false };

test('returns immediately on first success', async () => {
  let calls = 0;
  const result = await retry(() => { calls++; return 'ok'; }, fast);
  assert.equal(result, 'ok');
  assert.equal(calls, 1);
});

test('retries until success and passes attempt numbers', async () => {
  const attempts = [];
  const result = await retry((attempt) => {
    attempts.push(attempt);
    if (attempt < 3) throw new Error('flaky');
    return 'recovered';
  }, fast);
  assert.equal(result, 'recovered');
  assert.deepEqual(attempts, [1, 2, 3]);
});

test('throws the last error when retries are exhausted', async () => {
  let calls = 0;
  await assert.rejects(
    retry(() => { calls++; throw new Error(`fail ${calls}`); }, { ...fast, retries: 2 }),
    /fail 3/,
  );
  assert.equal(calls, 3); // 1 initial + 2 retries
});

test('retries: 0 means a single attempt', async () => {
  let calls = 0;
  await assert.rejects(retry(() => { calls++; throw new Error('nope'); }, { ...fast, retries: 0 }));
  assert.equal(calls, 1);
});

test('shouldRetry can stop retrying (e.g. 4xx errors)', async () => {
  let calls = 0;
  const err = Object.assign(new Error('bad request'), { status: 400 });
  await assert.rejects(
    retry(() => { calls++; throw err; }, { ...fast, shouldRetry: (e) => e.status !== 400 }),
    /bad request/,
  );
  assert.equal(calls, 1);
});

test('onRetry receives error, attempt and backoff delay', async () => {
  const seen = [];
  await retry(
    (attempt) => { if (attempt < 3) throw new Error('x'); return 1; },
    { retries: 5, minDelay: 10, factor: 2, maxDelay: 1000, jitter: false,
      onRetry: (e, attempt, delay) => seen.push([attempt, delay]) },
  );
  assert.deepEqual(seen, [[1, 10], [2, 20]]);
});

test('delay is capped at maxDelay', async () => {
  const delays = [];
  await assert.rejects(retry(
    () => { throw new Error('x'); },
    { retries: 4, minDelay: 100, factor: 10, maxDelay: 150, jitter: false,
      onRetry: (_e, _a, delay) => delays.push(delay) },
  ));
  // onRetry reports the delay; actual sleeps are those values (100+150*3 = 550ms total is fine)
  assert.deepEqual(delays, [100, 150, 150, 150]);
});

test('jitter keeps delay within [0, computed]', async () => {
  const delays = [];
  await assert.rejects(retry(
    () => { throw new Error('x'); },
    { retries: 3, minDelay: 4, factor: 2, jitter: true,
      onRetry: (_e, _a, delay) => delays.push(delay) },
  ));
  assert.ok(delays[0] >= 0 && delays[0] <= 4);
  assert.ok(delays[1] >= 0 && delays[1] <= 8);
  assert.ok(delays[2] >= 0 && delays[2] <= 16);
});

test('abort signal stops retrying during the sleep', async () => {
  const controller = new AbortController();
  let calls = 0;
  const promise = retry(
    () => { calls++; throw new Error('x'); },
    { retries: 10, minDelay: 5000, jitter: false, signal: controller.signal },
  );
  setTimeout(() => controller.abort(), 20);
  await assert.rejects(promise, (e) => e.name === 'AbortError');
  assert.equal(calls, 1);
});

test('already-aborted signal throws before calling fn', async () => {
  const controller = new AbortController();
  controller.abort();
  let calls = 0;
  await assert.rejects(
    retry(() => { calls++; }, { signal: controller.signal }),
    (e) => e.name === 'AbortError',
  );
  assert.equal(calls, 0);
});

test('invalid options throw TypeError', async () => {
  await assert.rejects(retry('not a function'), TypeError);
  await assert.rejects(retry(() => {}, { retries: -1 }), TypeError);
  await assert.rejects(retry(() => {}, { factor: 0.5 }), TypeError);
});

test('withTimeout resolves when work finishes in time', async () => {
  assert.equal(await withTimeout(Promise.resolve('done'), 1000), 'done');
  assert.equal(await withTimeout(async () => 42, 1000), 42);
});

test('withTimeout rejects with TimeoutError when too slow', async () => {
  await assert.rejects(
    withTimeout(new Promise((r) => setTimeout(r, 200)), 20),
    (e) => e.name === 'TimeoutError' && /Timed out after 20ms/.test(e.message),
  );
});

test('retry + withTimeout compose for flaky slow calls', async () => {
  let calls = 0;
  const result = await retry(
    () => withTimeout(
      new Promise((resolve) => setTimeout(() => resolve('slow ok'), ++calls === 1 ? 200 : 1)),
      30,
    ),
    fast,
  );
  assert.equal(result, 'slow ok');
  assert.equal(calls, 2);
});
