import { getCurrentScope, onScopeDispose, ref, watch } from 'vue'

/**
 * useLocalStorage — a Vue 3 composable that keeps a ref in sync with localStorage.
 *
 * @param {string} key - The localStorage key to read from / write to.
 * @param {*} defaultValue - Value used when nothing is stored yet, the stored
 *   JSON is invalid, or the key is removed.
 * @param {object} [options]
 * @param {object} [options.serializer=JSON] - Object with `parse` / `stringify`
 *   (defaults to JSON; pass a custom one for Dates, Maps, etc.).
 * @param {boolean} [options.syncTabs=true] - Update the ref when another tab
 *   changes the same key (via the `storage` event).
 * @param {boolean} [options.deep=true] - Deep-watch objects/arrays so nested
 *   changes are persisted too.
 * @returns {import('vue').Ref & { remove: () => void }}
 *   A ref holding the stored value, with an extra `remove()` method that
 *   clears the key and resets the ref to `defaultValue`.
 *
 * Notes:
 * - SSR-safe: when there is no `window` / `localStorage`, the ref just holds
 *   `defaultValue` in memory and nothing is read or written.
 * - Writes are synchronous (`flush: 'sync'`), so the stored value is always
 *   up to date the moment the ref changes.
 * - If storage is unavailable or full (e.g. private mode), writes fail
 *   silently and the in-memory ref keeps working.
 */
export function useLocalStorage(key, defaultValue, options = {}) {
  const {
    serializer = JSON,
    syncTabs = true,
    deep = true,
  } = options

  const isClient =
    typeof window !== 'undefined' &&
    typeof window.localStorage !== 'undefined'

  function parse(raw) {
    try {
      return serializer.parse(raw)
    } catch {
      return defaultValue
    }
  }

  function read() {
    if (!isClient) return defaultValue
    const raw = window.localStorage.getItem(key)
    return raw === null ? defaultValue : parse(raw)
  }

  function write(value) {
    if (!isClient) return
    try {
      window.localStorage.setItem(key, serializer.stringify(value))
    } catch {
      // Storage full or unavailable — keep the in-memory value working.
    }
  }

  const stored = ref(read())

  // Persist the default on first use so the key exists from the start.
  if (isClient && window.localStorage.getItem(key) === null) {
    write(stored.value)
  }

  watch(stored, write, { deep, flush: 'sync' })

  function onStorageEvent(event) {
    if (event.key !== key) return
    stored.value = event.newValue === null ? defaultValue : parse(event.newValue)
  }

  if (isClient && syncTabs) {
    window.addEventListener('storage', onStorageEvent)
    // Clean up the listener when the component / scope using this is torn down.
    if (getCurrentScope()) {
      onScopeDispose(() => window.removeEventListener('storage', onStorageEvent))
    }
  }

  function remove() {
    // Reset first: the sync watcher writes the default back to storage,
    // then removeItem() deletes the key, so it stays deleted.
    stored.value = defaultValue
    if (isClient) {
      window.localStorage.removeItem(key)
    }
  }

  stored.remove = remove

  return stored
}
