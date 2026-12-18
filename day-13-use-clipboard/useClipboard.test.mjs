// Run with:  npm install vue && node --test useClipboard.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { effectScope } from 'vue'
import { useClipboard, copyText } from './useClipboard.js'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function fakeClipboard({ fail = false } = {}) {
  const calls = []
  return {
    calls,
    async writeText(text) {
      calls.push(text)
      if (fail) throw new Error('permission denied')
    },
  }
}

function fakeDocument({ execResult = true } = {}) {
  const children = []
  const doc = {
    children,
    body: {
      appendChild(el) { children.push(el) },
      removeChild(el) {
        const i = children.indexOf(el)
        if (i >= 0) children.splice(i, 1)
      },
    },
    createElement() {
      return {
        value: '',
        style: {},
        attrs: {},
        setAttribute(k, v) { this.attrs[k] = v },
        select() { this.selected = true },
        setSelectionRange(a, b) { this.range = [a, b] },
      }
    },
    execCommand(cmd) {
      doc.lastCommand = cmd
      doc.copiedValue = children[0]?.value
      return execResult
    },
  }
  return doc
}

test('copyText uses the async Clipboard API when available', async () => {
  const clipboard = fakeClipboard()
  const how = await copyText('hello', { clipboard, document: fakeDocument() })
  assert.equal(how, 'clipboard')
  assert.deepEqual(clipboard.calls, ['hello'])
})

test('copyText falls back to legacy when clipboard rejects', async () => {
  const doc = fakeDocument()
  const how = await copyText('fallback!', {
    clipboard: fakeClipboard({ fail: true }),
    document: doc,
  })
  assert.equal(how, 'legacy')
  assert.equal(doc.lastCommand, 'copy')
  assert.equal(doc.copiedValue, 'fallback!')
  assert.equal(doc.children.length, 0) // textarea cleaned up
})

test('copyText uses legacy directly when no clipboard API', async () => {
  const doc = fakeDocument()
  const how = await copyText('old browser', { clipboard: null, document: doc })
  assert.equal(how, 'legacy')
  assert.equal(doc.copiedValue, 'old browser')
})

test('copyText throws the clipboard error when legacy is disabled', async () => {
  await assert.rejects(
    copyText('x', { clipboard: fakeClipboard({ fail: true }), document: fakeDocument(), legacy: false }),
    /permission denied/,
  )
})

test('copyText throws a clear error with no mechanism at all', async () => {
  await assert.rejects(
    copyText('x', { clipboard: null, document: null }),
    /Clipboard is not available/,
  )
})

test('copyText throws when execCommand reports failure, still cleaning up', async () => {
  const doc = fakeDocument({ execResult: false })
  await assert.rejects(
    copyText('x', { clipboard: null, document: doc }),
    /execCommand/,
  )
  assert.equal(doc.children.length, 0)
})

test('composable: copied flips true, then resets after copiedDuring', async () => {
  const { copy, copied, text, error, isSupported } = useClipboard({
    clipboard: fakeClipboard(),
    document: fakeDocument(),
    copiedDuring: 30,
  })
  assert.equal(isSupported, true)
  assert.equal(await copy('npm install vue'), true)
  assert.equal(copied.value, true)
  assert.equal(text.value, 'npm install vue')
  assert.equal(error.value, null)
  await sleep(60)
  assert.equal(copied.value, false)
})

test('composable: re-copying restarts the reset timer', async () => {
  const { copy, copied } = useClipboard({
    clipboard: fakeClipboard(),
    document: fakeDocument(),
    copiedDuring: 50,
  })
  await copy('first')
  await sleep(35)
  await copy('second')
  await sleep(35) // 70ms after first, 35ms after second
  assert.equal(copied.value, true)
  await sleep(40)
  assert.equal(copied.value, false)
})

test('composable: failure returns false and sets error, never throws', async () => {
  const { copy, copied, error } = useClipboard({
    clipboard: fakeClipboard({ fail: true }),
    document: fakeDocument(),
    legacy: false,
  })
  assert.equal(await copy('nope'), false)
  assert.equal(copied.value, false)
  assert.match(error.value.message, /permission denied/)
})

test('composable: non-strings are stringified, null copies empty', async () => {
  const clipboard = fakeClipboard()
  const { copy, text } = useClipboard({ clipboard, document: fakeDocument() })
  await copy(42)
  assert.equal(text.value, '42')
  await copy(null)
  assert.equal(text.value, '')
  assert.deepEqual(clipboard.calls, ['42', ''])
})

test('composable: isSupported is false with no clipboard and no document', () => {
  const { isSupported } = useClipboard({ clipboard: null, document: null })
  assert.equal(isSupported, false)
})

test('composable: disposing the scope clears the pending timer', async () => {
  const scope = effectScope()
  const api = scope.run(() =>
    useClipboard({ clipboard: fakeClipboard(), document: fakeDocument(), copiedDuring: 30 }),
  )
  await api.copy('bye')
  assert.equal(api.copied.value, true)
  scope.stop()
  await sleep(60)
  // Timer was cleared on dispose, so copied is not flipped by a dead scope.
  assert.equal(api.copied.value, true)
})
