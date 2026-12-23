// useDebounce — small Vue 3 composables for debouncing.
//
// Search inputs, resize handlers, autosave: anything that fires far more
// often than you want to act on it. Two composables over one tested core:
//
//   useDebounceFn(fn, wait)      -> a debounced function (auto-cancelled
//                                   when the component/scope is disposed)
//   useDebouncedValue(source)    -> a readonly ref that only updates once
//                                   the source stops changing
//
// The plain `debounce()` core is exported too, so it works (and is tested)
// without Vue.
import { ref, watch, readonly, unref, onScopeDispose, getCurrentScope } from 'vue'

/**
 * Create a debounced version of `fn`.
 *
 * By default the call happens on the trailing edge: `wait` ms after the
 * last invocation. Options:
 *
 * @param {Function} fn
 * @param {number} [wait=300] ms of quiet before the trailing call
 * @param {object} [options]
 * @param {boolean} [options.leading=false] also call immediately on the
 *   first invocation of a burst
 * @param {boolean} [options.trailing=true] call after the burst goes quiet
 * @param {number} [options.maxWait] never go longer than this without
 *   calling, even if invocations keep coming (clamped to at least `wait`)
 *
 * The returned function keeps the last call's arguments and `this`, returns
 * the last result `fn` produced, and carries three helpers:
 *   .cancel()  drop any pending call
 *   .flush()   run the pending call now (returns its result)
 *   .pending() true while a call is waiting to run
 */
export function debounce(fn, wait = 300, options = {}) {
  if (typeof fn !== 'function') {
    throw new TypeError('debounce: fn must be a function')
  }
  if (!Number.isFinite(wait) || wait < 0) {
    throw new RangeError('debounce: wait must be a number >= 0')
  }
  const leading = options.leading === true
  const trailing = options.trailing !== false
  const maxWait =
    options.maxWait == null ? null : Math.max(Number(options.maxWait), wait)
  if (maxWait !== null && !Number.isFinite(maxWait)) {
    throw new RangeError('debounce: maxWait must be a number')
  }

  let timer = null
  let lastArgs
  let lastThis
  let lastCallTime
  let lastInvokeTime = 0
  let result

  function invoke(time) {
    const args = lastArgs
    const thisArg = lastThis
    lastArgs = lastThis = undefined
    lastInvokeTime = time
    result = fn.apply(thisArg, args)
    return result
  }

  function shouldInvoke(time) {
    if (lastCallTime === undefined) return true
    const sinceCall = time - lastCallTime
    if (sinceCall >= wait || sinceCall < 0) return true // quiet, or clock jumped back
    return maxWait !== null && time - lastInvokeTime >= maxWait
  }

  function remainingWait(time) {
    const sinceCall = time - lastCallTime
    const remaining = wait - sinceCall
    if (maxWait === null) return remaining
    return Math.min(remaining, maxWait - (time - lastInvokeTime))
  }

  function trailingEdge(time) {
    timer = null
    if (trailing && lastArgs) return invoke(time)
    lastArgs = lastThis = undefined
    return result
  }

  function timerExpired() {
    const time = Date.now()
    if (shouldInvoke(time)) return trailingEdge(time)
    timer = setTimeout(timerExpired, remainingWait(time))
  }

  function leadingEdge(time) {
    lastInvokeTime = time
    timer = setTimeout(timerExpired, wait)
    return leading ? invoke(time) : result
  }

  function debounced(...args) {
    const time = Date.now()
    const isInvoking = shouldInvoke(time)
    lastArgs = args
    lastThis = this
    lastCallTime = time

    if (isInvoking) {
      if (timer === null) return leadingEdge(time)
      if (maxWait !== null) {
        // Continuous calls hit the maxWait ceiling: run now, restart timer.
        clearTimeout(timer)
        timer = setTimeout(timerExpired, wait)
        return invoke(time)
      }
    }
    if (timer === null) timer = setTimeout(timerExpired, wait)
    return result
  }

  debounced.cancel = function cancel() {
    if (timer !== null) clearTimeout(timer)
    timer = null
    lastInvokeTime = 0
    lastArgs = lastThis = lastCallTime = undefined
  }

  debounced.flush = function flush() {
    return timer === null ? result : trailingEdge(Date.now())
  }

  debounced.pending = function pending() {
    // With trailing off, stored args are discarded, not pending.
    return trailing && lastArgs !== undefined
  }

  return debounced
}

/**
 * Debounce a function inside a component. The pending call is cancelled
 * automatically when the component (or effect scope) is disposed, so a
 * late call never fires into an unmounted component.
 *
 * @example
 * const search = useDebounceFn((q) => fetchResults(q), 300)
 * // <input @input="search($event.target.value)">
 */
export function useDebounceFn(fn, wait = 300, options = {}) {
  const debounced = debounce(fn, wait, options)
  if (getCurrentScope()) onScopeDispose(debounced.cancel)
  return debounced
}

/**
 * A readonly ref that follows `source` only after it stops changing for
 * `wait` ms — the classic "wait until they stop typing" search box.
 * `source` may be a ref, a getter, or a plain value.
 *
 * Returns `{ value, isPending, flush, cancel }`: `isPending` is true while
 * a newer source value is still waiting to land.
 *
 * @example
 * const query = ref('')
 * const { value: settledQuery, isPending } = useDebouncedValue(query, 300)
 * watch(settledQuery, (q) => fetchResults(q))
 */
export function useDebouncedValue(source, wait = 300, options = {}) {
  const read = () => (typeof source === 'function' ? source() : unref(source))
  const value = ref(read())
  const isPending = ref(false)

  const apply = debounce(
    (next) => {
      value.value = next
      isPending.value = false
    },
    wait,
    // A settled-value ref only makes sense on the trailing edge; maxWait
    // still applies so a non-stop typist eventually gets an update.
    { ...options, leading: false, trailing: true },
  )

  const stop = watch(read, (next) => {
    isPending.value = true
    apply(next)
  })

  function cancel() {
    apply.cancel()
    isPending.value = false
  }
  function flush() {
    apply.flush() // apply() itself clears isPending when it runs
    if (!apply.pending()) isPending.value = false
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      stop()
      apply.cancel()
    })
  }

  return { value: readonly(value), isPending: readonly(isPending), flush, cancel }
}
