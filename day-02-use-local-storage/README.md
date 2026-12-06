# useLocalStorage

A Vue 3 composable that keeps a `ref` in sync with `localStorage` — with
cross-tab sync, custom serializers, and SSR safety. One file, no dependencies
beyond Vue itself.

## Install

Copy `useLocalStorage.js` into your project (e.g. `src/composables/`).
It needs Vue 3 — that's it.

## Usage

```js
import { useLocalStorage } from './composables/useLocalStorage.js'

// A persisted theme preference — survives reloads.
const theme = useLocalStorage('theme', 'light')

theme.value = 'dark' // ← written to localStorage immediately
```

```vue
<script setup>
import { useLocalStorage } from './composables/useLocalStorage.js'

const name = useLocalStorage('username', 'Guest')
const volume = useLocalStorage('volume', 50)
</script>

<template>
  <input v-model="name" placeholder="Your name" />
  <input v-model.number="volume" type="range" min="0" max="100" />
  <p>Hello, {{ name }} — volume {{ volume }}</p>
</template>
```

## API

```js
const stored = useLocalStorage(key, defaultValue, options)
```

| Argument | Type | Description |
| --- | --- | --- |
| `key` | `string` | The localStorage key. |
| `defaultValue` | `any` | Used when nothing is stored, the stored JSON is invalid, or the key is removed. |
| `options.serializer` | `{ parse, stringify }` | Defaults to `JSON`. Pass a custom one for Dates, Maps, etc. |
| `options.syncTabs` | `boolean` (default `true`) | Update the ref when another tab changes the same key. |
| `options.deep` | `boolean` (default `true`) | Deep-watch objects/arrays so nested changes are persisted. |

Returns the ref itself, with one extra method:

- `stored.remove()` — deletes the key from localStorage and resets the ref to `defaultValue`.

## Behaviour

- **Reads on setup** — if the key already has a value, the ref starts with it; otherwise the default is written so the key exists from the start.
- **Writes are synchronous** — the moment the ref changes, storage is updated (no `nextTick` needed).
- **Invalid JSON is safe** — a corrupted value falls back to the default instead of throwing.
- **SSR-safe** — with no `window` / `localStorage`, the ref just holds the value in memory.
- **Storage failures are silent** — if storage is full or unavailable (private mode), the in-memory ref keeps working.
- **Listener cleanup** — the `storage` event listener is removed automatically when the component or scope using it is torn down.

## Custom serializer example

```js
// Store a Date instead of a plain string
const lastSeen = useLocalStorage('lastSeen', new Date(0), {
  serializer: {
    parse: (raw) => new Date(JSON.parse(raw)),
    stringify: (value) => JSON.stringify(value.toISOString()),
  },
})
```

## Test

```bash
npm install vue
node useLocalStorage.test.mjs   # 14 checks, no test runner needed
```

The test mocks `window` / `localStorage` in Node and covers: defaults,
reads, immediate writes, invalid JSON, deep objects, cross-tab events,
`remove()`, custom serializers, and SSR with no `window`.

## Files

| File | What it is |
| --- | --- |
| `useLocalStorage.js` | The composable |
| `useLocalStorage.test.mjs` | 14 checks, runnable with plain Node |
| `example.vue` | Theme toggle demo |
| `README.md` | This file |
