// Test for useLocalStorage.js — run with: node useLocalStorage.test.mjs
// Mocks window + localStorage in Node and checks the real composable.
import { useLocalStorage } from './useLocalStorage.js'

class FakeStorage {
  constructor() { this.map = new Map() }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null }
  setItem(k, v) { this.map.set(k, String(v)) }
  removeItem(k) { this.map.delete(k) }
}

class FakeWindow {
  constructor() {
    this.localStorage = new FakeStorage()
    this.listeners = {}
  }
  addEventListener(type, fn) {
    ;(this.listeners[type] ??= []).push(fn)
  }
  removeEventListener(type, fn) {
    this.listeners[type] = (this.listeners[type] ?? []).filter((f) => f !== fn)
  }
  dispatchStorageEvent(event) {
    ;(this.listeners.storage ?? []).forEach((fn) => fn(event))
  }
}

let passed = 0
let failed = 0
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (ok) { passed++; console.log(`  PASS  ${name}`) }
  else { failed++; console.log(`  FAIL  ${name}\n        expected: ${JSON.stringify(expected)}\n        actual:   ${JSON.stringify(actual)}`) }
}

globalThis.window = new FakeWindow()

// 1. Default value when nothing is stored — and it gets persisted.
const theme = useLocalStorage('theme', 'light')
check('returns default when key is empty', theme.value, 'light')
check('persists default on first use', window.localStorage.getItem('theme'), '"light"')

// 2. Changing the ref writes to storage immediately (flush: sync).
theme.value = 'dark'
check('ref change writes to localStorage', window.localStorage.getItem('theme'), '"dark"')

// 3. Reads an existing stored value on init.
window.localStorage.setItem('count', '42')
const count = useLocalStorage('count', 0)
check('reads existing stored value', count.value, 42)

// 4. Invalid JSON falls back to the default.
window.localStorage.setItem('broken', '{not-json')
const broken = useLocalStorage('broken', 'fallback')
check('invalid JSON falls back to default', broken.value, 'fallback')

// 5. Objects work, and nested changes are persisted (deep watch).
const prefs = useLocalStorage('prefs', { lang: 'en', volume: 5 })
prefs.value.volume = 9
check('nested change persisted', window.localStorage.getItem('prefs'), '{"lang":"en","volume":9}')

// 6. A storage event from another tab updates the ref.
const shared = useLocalStorage('shared', 'a')
window.dispatchStorageEvent({ key: 'shared', newValue: '"b"' })
check('storage event from another tab updates ref', shared.value, 'b')

// 7. A storage event for a different key is ignored.
window.dispatchStorageEvent({ key: 'other-key', newValue: '"zzz"' })
check('storage event for other key ignored', shared.value, 'b')

// 8. remove() clears the key and resets to the default.
shared.value = 'changed'
shared.remove()
check('remove() resets ref to default', shared.value, 'a')
check('remove() deletes the key', window.localStorage.getItem('shared'), null)

// 9. Custom serializer (e.g. for Dates).
const dateSerializer = {
  parse: (raw) => new Date(JSON.parse(raw)),
  stringify: (v) => JSON.stringify(v.toISOString()),
}
window.localStorage.setItem('lastSeen', '"2026-12-06T08:00:00.000Z"')
const lastSeen = useLocalStorage('lastSeen', new Date(0), { serializer: dateSerializer })
check('custom serializer parses stored value', lastSeen.value instanceof Date && lastSeen.value.toISOString(), '2026-12-06T08:00:00.000Z')
lastSeen.value = new Date('2026-12-06T09:00:00.000Z')
check('custom serializer stringifies on write', window.localStorage.getItem('lastSeen'), '"2026-12-06T09:00:00.000Z"')

// 10. SSR safety: no window at all — ref just holds the default in memory.
delete globalThis.window
const ssr = await import('./useLocalStorage.js?ssr')
const serverOnly = ssr.useLocalStorage('server-key', 'server-default')
check('works with no window (SSR)', serverOnly.value, 'server-default')
serverOnly.value = 'changed-in-memory'
check('in-memory change works with no window', serverOnly.value, 'changed-in-memory')

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
