import { retry, withTimeout } from './retry.js';

// A flaky "API" that fails twice, then succeeds.
let calls = 0;
async function flakyApi() {
  calls++;
  if (calls < 3) {
    const err = new Error('503 Service Unavailable');
    err.status = 503;
    throw err;
  }
  return { orders: 42 };
}

const data = await retry(() => withTimeout(flakyApi(), 2000), {
  retries: 3,
  minDelay: 100,
  factor: 2,
  shouldRetry: (err) => err.status >= 500, // never retry 4xx
  onRetry: (err, attempt, delay) =>
    console.log(`attempt ${attempt} failed (${err.message}) — retrying in ${delay}ms`),
});

console.log('Result:', data);
