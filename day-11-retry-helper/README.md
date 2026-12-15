# Day 11 — Retry Helper

A zero-dependency JavaScript retry helper with exponential backoff, jitter,
abort support and a composable timeout — for flaky APIs, webhooks and any
async call that sometimes fails for a moment and then works.

Works in Node.js 18+ and modern browsers (ES modules). No build step.

## Usage

```js
import { retry, withTimeout } from './retry.js';

const data = await retry(
  () => withTimeout(fetch('/api/orders').then((r) => r.json()), 5000),
  {
    retries: 3,                       // extra attempts after the first failure
    minDelay: 300,                    // ms before the first retry
    factor: 2,                        // 300 → 600 → 1200ms…
    maxDelay: 5000,                   // cap any single delay
    jitter: true,                     // randomise to avoid thundering herds
    shouldRetry: (err) => err.status !== 400, // don't retry bad requests
    onRetry: (err, attempt, delay) =>
      console.warn(`attempt ${attempt} failed, retrying in ${delay}ms`),
  },
);
```

## API

### `retry(fn, options?)`

Calls `fn(attempt)` (1-based) until it succeeds or the retry budget runs
out, then rethrows the **last** error.

| Option | Default | Meaning |
|---|---|---|
| `retries` | `3` | Extra attempts after the first failure (`0` = try once) |
| `minDelay` | `300` | Delay in ms before the first retry |
| `maxDelay` | `10000` | Maximum delay in ms between attempts |
| `factor` | `2` | Exponential multiplier per retry |
| `jitter` | `true` | Full jitter: actual delay is `random(0, computed)` |
| `shouldRetry(error, attempt)` | always | Return `false` to stop and rethrow immediately |
| `onRetry(error, attempt, delay)` | — | Called before each retry sleep (logging/metrics) |
| `signal` | — | `AbortSignal`; aborts between attempts and during the sleep |

### `withTimeout(input, ms, message?)`

Races a promise (or a function returning one) against a timeout and rejects
with a `TimeoutError` if it takes too long. Note it does not cancel the
underlying work — pair it with `AbortController` when you need that.

## Why jitter?

If a server hiccups, every client retrying at exactly 300ms, 600ms, 1200ms
hits it in synchronised waves. Full jitter spreads those retries out, which
is the approach recommended by the AWS Architecture Blog.

## Run the example

```bash
node example.mjs
```

## Run the tests

```bash
node --test retry.test.mjs   # 14 tests, no dependencies
```

---

Part of [DevDrops](../) — one small, finished dev tool every day.
Built by [Usama Khushnood](https://github.com/UsamaKhushnood).
