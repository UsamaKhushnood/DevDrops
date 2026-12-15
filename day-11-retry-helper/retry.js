/**
 * retry.js — zero-dependency retry helper with exponential backoff.
 *
 * Works in Node.js 18+ and modern browsers (ES modules).
 *
 *   import { retry, withTimeout } from './retry.js';
 *
 *   const data = await retry(() => fetch('/api/orders').then(r => r.json()), {
 *     retries: 3,          // extra attempts after the first failure
 *     minDelay: 300,       // ms before the first retry
 *     factor: 2,           // delay multiplier each retry (300, 600, 1200…)
 *     maxDelay: 5000,      // cap any single delay
 *     jitter: true,        // randomise delay to avoid thundering herds
 *     shouldRetry: (err) => err.status !== 400, // don't retry bad requests
 *     onRetry: (err, attempt, delay) => console.warn(`retry ${attempt} in ${delay}ms`, err),
 *   });
 */

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason ?? abortError());
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason ?? abortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function abortError() {
  const err = new Error('The operation was aborted');
  err.name = 'AbortError';
  return err;
}

/**
 * Run `fn` until it succeeds or the retry budget is exhausted.
 *
 * @template T
 * @param {(attempt: number) => Promise<T> | T} fn
 *   Called with the 1-based attempt number.
 * @param {object} [options]
 * @param {number} [options.retries=3]      Extra attempts after the first failure.
 * @param {number} [options.minDelay=300]   Delay (ms) before the first retry.
 * @param {number} [options.maxDelay=10000] Maximum delay (ms) between attempts.
 * @param {number} [options.factor=2]       Exponential multiplier per retry.
 * @param {boolean} [options.jitter=true]   Apply full jitter: delay = random(0, computed).
 * @param {(error: unknown, attempt: number) => boolean} [options.shouldRetry]
 *   Return false to stop immediately and rethrow (e.g. for 4xx errors).
 * @param {(error: unknown, attempt: number, delay: number) => void} [options.onRetry]
 *   Called before each retry sleep. `attempt` is the attempt that just failed.
 * @param {AbortSignal} [options.signal]    Aborts between attempts (and during the sleep).
 * @returns {Promise<T>} The first successful result.
 * @throws The last error, once retries are exhausted or shouldRetry returns false.
 */
export async function retry(fn, options = {}) {
  const {
    retries = 3,
    minDelay = 300,
    maxDelay = 10000,
    factor = 2,
    jitter = true,
    shouldRetry = () => true,
    onRetry,
    signal,
  } = options;

  if (typeof fn !== 'function') throw new TypeError('retry: fn must be a function');
  if (!Number.isInteger(retries) || retries < 0) {
    throw new TypeError('retry: retries must be a non-negative integer');
  }
  if (!(minDelay >= 0) || !(maxDelay >= 0) || !(factor >= 1)) {
    throw new TypeError('retry: minDelay/maxDelay must be >= 0 and factor >= 1');
  }

  let lastError;
  for (let attempt = 1; attempt <= retries + 1; attempt++) {
    if (signal?.aborted) throw signal.reason ?? abortError();
    try {
      return await fn(attempt);
    } catch (error) {
      lastError = error;
      if (attempt > retries) break; // budget exhausted
      if (signal?.aborted) throw signal.reason ?? abortError();
      if (!shouldRetry(error, attempt)) break;

      const computed = Math.min(maxDelay, minDelay * factor ** (attempt - 1));
      const delay = jitter ? Math.round(Math.random() * computed) : computed;
      onRetry?.(error, attempt, delay);
      await sleep(delay, signal);
    }
  }
  throw lastError;
}

/**
 * Race a promise (or a function returning one) against a timeout.
 * The underlying work is not cancelled — pair it with AbortController
 * if you need real cancellation.
 *
 * @template T
 * @param {Promise<T> | (() => Promise<T>)} input
 * @param {number} ms
 * @param {string} [message]
 * @returns {Promise<T>}
 */
export function withTimeout(input, ms, message = `Timed out after ${ms}ms`) {
  if (!(ms > 0)) throw new TypeError('withTimeout: ms must be > 0');
  const promise = typeof input === 'function' ? Promise.resolve().then(input) : input;
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(message);
      err.name = 'TimeoutError';
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export default retry;
