# useDebounce

Vue 3 composables for debouncing — search inputs, autosave, resize
handlers: anything that fires far more often than you want to act on it.
One file, no dependencies beyond Vue itself.

## Install

Copy `useDebounce.js` into your project (e.g. `src/composables/`).

## `useDebouncedValue(source, wait = 300, options?)`

A readonly ref that follows `source` only after it stops changing for
`wait` ms — the classic "wait until they stop typing" search box. `source`
may be a ref, a getter, or a plain value.

```vue
<script setup>
import { ref, watch } from 'vue'
import { useDebouncedValue } from './useDebounce.js'

const query = ref('')
const { value: settledQuery, isPending, flush, cancel } =
  useDebouncedValue(query, 300)

watch(settledQuery, (q) => fetchResults(q))
</script>

<template>
  <input v-model="query" placeholder="Search…" @keyup.enter="flush" />
  <span v-if="isPending">typing…</span>
</template>
```

- `value` — the settled value (readonly).
- `isPending` — true while a newer source value is still waiting to land.
- `flush()` — land the pending value right now (e.g. on Enter).
- `cancel()` — drop the pending value; `value` keeps its last settled state.

Pass `{ maxWait: 2000 }` and even a user who never stops typing gets an
update at least every 2 seconds.

## `useDebounceFn(fn, wait = 300, options?)`

A debounced function, auto-cancelled when the component (or effect scope)
is disposed, so a late call never fires into an unmounted component.

```js
const autosave = useDebounceFn(
  (text) => api.saveDraft(text),
  800,
  { maxWait: 2000 },
)
// <textarea @input="autosave(draft)">
```

Options:

| Option     | Default | Meaning                                                        |
|------------|---------|----------------------------------------------------------------|
| `leading`  | `false` | Also call immediately on the first invocation of a burst.      |
| `trailing` | `true`  | Call `wait` ms after the burst goes quiet, with the last args. |
| `maxWait`  | —       | Never go longer than this without calling, even mid-burst (clamped to at least `wait`). |

The debounced function keeps the last call's arguments and `this`, returns
the last result `fn` produced, and carries three helpers: `.cancel()`
(drop the pending call), `.flush()` (run it now, returns its result), and
`.pending()` (is a call waiting?).

## `debounce(fn, wait, options?)`

The framework-free core, exported for use outside Vue — same options and
helpers as `useDebounceFn`, minus the auto-cancel on dispose.

## Example

See [`example.vue`](example.vue) — a debounced search box plus a
`maxWait` autosave draft.

## Tests

```bash
npm install vue
node --test useDebounce.test.mjs
```

12 tests covering trailing/leading edges, the quiet-period restart,
`maxWait` under continuous calls, cancel/flush/pending, `this` and result
passthrough, scope-dispose cancellation, and the settled-value ref
(including getter sources).
