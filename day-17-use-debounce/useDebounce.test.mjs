// Run with:  npm install vue && node --test useDebounce.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ref, effectScope, nextTick } from 'vue'
import { debounce, useDebounceFn, useDebouncedValue } from './useDebounce.js'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

test('trailing: a burst collapses into one call with the last args', async () => {
  const calls = []
  const fn = debounce((x) => calls.push(x), 30)
  fn('a')
  fn('ab')
  fn('abc')
  assert.deepEqual(calls, [])
  assert.equal(fn.pending(), true)
  await sleep(60)
  assert.deepEqual(calls, ['abc'])
  assert.equal(fn.pending(), false)
})

test('trailing: quiet period restarts on every call', async () => {
  const calls = []
  const fn = debounce((x) => calls.push(x), 50)
  fn(1)
  await sleep(35)
  fn(2) // resets the clock
  await sleep(35) // 70ms after first, 35ms after second
  assert.deepEqual(calls, [])
  await sleep(40)
  assert.deepEqual(calls, [2])
})

test('leading: first call runs immediately, burst tail still lands', async () => {
  const calls = []
  const fn = debounce((x) => calls.push(x), 40, { leading: true })
  fn('first')
  assert.deepEqual(calls, ['first'])
  fn('second')
  fn('third')
  await sleep(70)
  assert.deepEqual(calls, ['first', 'third'])
})

test('leading without trailing: only the first call of a burst runs', async () => {
  const calls = []
  const fn = debounce((x) => calls.push(x), 40, { leading: true, trailing: false })
  fn(1)
  fn(2)
  fn(3)
  assert.equal(fn.pending(), false)
  await sleep(70)
  assert.deepEqual(calls, [1])
  fn(4) // a fresh burst leads again
  assert.deepEqual(calls, [1, 4])
})

test('maxWait: continuous calls still produce periodic invocations', async () => {
  const calls = []
  const fn = debounce((x) => calls.push(x), 50, { maxWait: 80 })
  for (let i = 0; i < 8; i++) {
    fn(i)
    await sleep(25) // never quiet for the full 50ms
  }
  await sleep(80)
  assert.ok(calls.length >= 2, `expected >=2 calls, got ${calls.length}`)
  assert.equal(calls[calls.length - 1], 7) // final value always lands
})

test('cancel drops the pending call; flush runs it now', async () => {
  const calls = []
  const fn = debounce((x) => (calls.push(x), x * 2), 40)
  fn(1)
  fn.cancel()
  assert.equal(fn.pending(), false)
  await sleep(70)
  assert.deepEqual(calls, [])

  fn(21)
  assert.equal(fn.flush(), 42)
  assert.deepEqual(calls, [21])
  assert.equal(fn.flush(), 42) // second flush is a no-op returning last result
  await sleep(70)
  assert.deepEqual(calls, [21])
})

test('returns the last result and preserves `this`', async () => {
  const obj = {
    factor: 10,
    compute: debounce(function (x) {
      return x * this.factor
    }, 20),
  }
  assert.equal(obj.compute(2), undefined) // nothing has run yet
  await sleep(50)
  assert.equal(obj.compute(3), 20) // last result, while 3 is pending
  await sleep(50)
  assert.equal(obj.compute.flush(), 30)
})

test('invalid arguments throw', () => {
  assert.throws(() => debounce('nope'), TypeError)
  assert.throws(() => debounce(() => {}, -1), RangeError)
  assert.throws(() => debounce(() => {}, Number.NaN), RangeError)
})

test('useDebounceFn: disposing the scope cancels the pending call', async () => {
  const calls = []
  const scope = effectScope()
  const fn = scope.run(() => useDebounceFn((x) => calls.push(x), 30))
  fn('never')
  scope.stop()
  await sleep(60)
  assert.deepEqual(calls, [])
})

test('useDebouncedValue: follows the source only after it settles', async () => {
  const query = ref('')
  const { value, isPending } = useDebouncedValue(query, 40)
  assert.equal(value.value, '')
  assert.equal(isPending.value, false)

  query.value = 'v'
  await nextTick()
  query.value = 'vu'
  await nextTick()
  query.value = 'vue'
  await nextTick()
  assert.equal(value.value, '') // still typing
  assert.equal(isPending.value, true)

  await sleep(80)
  assert.equal(value.value, 'vue')
  assert.equal(isPending.value, false)
})

test('useDebouncedValue: flush lands it now, cancel drops it', async () => {
  const source = ref('a')
  const { value, isPending, flush, cancel } = useDebouncedValue(source, 40)

  source.value = 'b'
  await nextTick()
  flush()
  assert.equal(value.value, 'b')
  assert.equal(isPending.value, false)

  source.value = 'c'
  await nextTick()
  cancel()
  assert.equal(isPending.value, false)
  await sleep(80)
  assert.equal(value.value, 'b') // 'c' never landed
})

test('useDebouncedValue: accepts a getter and stops watching on dispose', async () => {
  const first = ref('Usama')
  const last = ref('K')
  const scope = effectScope()
  const { value } = scope.run(() =>
    useDebouncedValue(() => `${first.value} ${last.value}`, 30),
  )
  assert.equal(value.value, 'Usama K')

  last.value = 'Khushnood'
  await nextTick()
  await sleep(60)
  assert.equal(value.value, 'Usama Khushnood')

  scope.stop()
  first.value = 'Changed'
  await nextTick()
  await sleep(60)
  assert.equal(value.value, 'Usama Khushnood')
})
