# useClipboard

A Vue 3 composable for copy-to-clipboard buttons — async Clipboard API
first, legacy textarea fallback for insecure origins and older browsers,
with a self-resetting `copied` flag for the "Copied ✓" state.

Part of [DevDrops](../) — one small, finished dev tool every day.

## Why

Every "copy link / copy code / copy API key" button hits the same traps:
`navigator.clipboard` only exists in secure contexts, it rejects when the
document isn't focused or permission is denied, and the old
`execCommand('copy')` fallback needs an off-screen-but-selectable
textarea that must be cleaned up even on failure. This composable handles
all three so the component is just a button and a label.

## Usage

Copy `useClipboard.js` into your project (e.g. `src/composables/`):

```vue
<script setup>
import { useClipboard } from './composables/useClipboard.js'

const { copy, copied, error, isSupported } = useClipboard()
</script>

<template>
  <button :disabled="!isSupported" @click="copy('https://example.com/invite/abc')">
    {{ copied ? 'Copied ✓' : 'Copy link' }}
  </button>
  <p v-if="error">Could not copy: {{ error.message }}</p>
</template>
```

See [`example.vue`](example.vue) for a complete invite-link component.

`copy()` never throws — it resolves `true`/`false` and puts the reason in
`error`, so it is safe to bind straight to a click handler.

## API

### Options

| Option | Default | What it does |
|---|---|---|
| `copiedDuring` | `2000` | Milliseconds `copied` stays `true` before resetting (`0` = never auto-reset) |
| `legacy` | `true` | Allow the textarea + `execCommand('copy')` fallback |
| `clipboard` | `navigator.clipboard` | Override the clipboard object (tests, iframes); pass `null` to disable |
| `document` | `document` | Override the document used by the fallback; pass `null` to disable |

### Returned state

| Name | Type | What it is |
|---|---|---|
| `copy(value)` | `(value) => Promise<boolean>` | Copy a value (non-strings are stringified, `null`/`undefined` copy `''`) |
| `copied` | `Ref<boolean>` | `true` after a successful copy, auto-resets after `copiedDuring` |
| `text` | `Ref<string>` | The last successfully copied text |
| `error` | `Ref<Error \| null>` | Why the last copy failed, or `null` |
| `isSupported` | `boolean` | Whether any copy mechanism is available |

The underlying `copyText(text, env)` helper is also exported for use
outside Vue; it resolves `'clipboard'` or `'legacy'` to say which
mechanism succeeded, and throws on failure.

## Behaviour notes

- **Fallback order:** Clipboard API first; if it is missing *or rejects*
  (permission, focus), the legacy path runs — unless `legacy: false`, in
  which case the original clipboard error is surfaced.
- **Re-copying restarts the timer**, so "Copied ✓" always gets its full
  `copiedDuring` window from the latest click.
- **Cleanup:** the fallback textarea is removed in a `finally`, and the
  reset timer is cleared when the effect scope is disposed.
- **SSR-safe:** with no `navigator`/`document`, `isSupported` is `false`
  and `copy()` resolves `false` with a descriptive `error`.

## Tests

```bash
npm install vue
node --test useClipboard.test.mjs
```

12 tests covering both mechanisms, rejection fallback, legacy opt-out,
cleanup on failure, timer reset/restart, scope disposal and bad input.
