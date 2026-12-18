// useClipboard — a small Vue 3 composable for copy-to-clipboard buttons.
//
// Uses the async Clipboard API when available and falls back to the
// legacy textarea + execCommand('copy') trick on insecure origins and
// older browsers, so the same button works everywhere.
import { ref, onScopeDispose, getCurrentScope } from 'vue'

/**
 * Copy text with the best mechanism available.
 * Exported separately so it can be used (and tested) without Vue.
 *
 * @param {string} text
 * @param {{ clipboard?: object, document?: object, legacy?: boolean }} [env]
 * @returns {Promise<'clipboard' | 'legacy'>} which mechanism succeeded
 */
export async function copyText(text, env = {}) {
  // An explicit null disables a mechanism; undefined means "detect it".
  const clipboard =
    'clipboard' in env
      ? env.clipboard
      : typeof navigator !== 'undefined'
        ? navigator.clipboard
        : undefined
  const doc =
    'document' in env
      ? env.document
      : typeof document !== 'undefined'
        ? document
        : undefined
  const legacy = env.legacy !== false

  if (clipboard?.writeText) {
    try {
      await clipboard.writeText(text)
      return 'clipboard'
    } catch (err) {
      // Permission denied / document not focused: fall through to legacy
      // if allowed, otherwise surface the real error.
      if (!legacy || !doc) throw err
    }
  }

  if (legacy && doc) {
    const textarea = doc.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    // Keep it off-screen but selectable; display:none breaks selection
    // in some browsers.
    textarea.style.position = 'fixed'
    textarea.style.top = '-9999px'
    textarea.style.opacity = '0'
    doc.body.appendChild(textarea)
    try {
      textarea.select()
      textarea.setSelectionRange?.(0, text.length)
      const ok = doc.execCommand('copy')
      if (!ok) throw new Error('execCommand("copy") returned false')
      return 'legacy'
    } finally {
      doc.body.removeChild(textarea)
    }
  }

  throw new Error(
    'Clipboard is not available in this environment (needs a secure ' +
      'context for navigator.clipboard, or a document for the legacy fallback)',
  )
}

/**
 * @param {object} [options]
 * @param {number} [options.copiedDuring=2000] ms `copied` stays true
 * @param {boolean} [options.legacy=true] allow the textarea fallback
 * @param {object} [options.clipboard] override navigator.clipboard (tests/iframes)
 * @param {object} [options.document] override document (tests/iframes)
 */
export function useClipboard(options = {}) {
  const copiedDuring = options.copiedDuring ?? 2000
  const copied = ref(false)
  const text = ref('')
  const error = ref(null)

  const clipboard =
    'clipboard' in options
      ? options.clipboard
      : typeof navigator !== 'undefined'
        ? navigator.clipboard
        : undefined
  const doc =
    'document' in options
      ? options.document
      : typeof document !== 'undefined'
        ? document
        : undefined
  const isSupported = Boolean(clipboard?.writeText || (options.legacy !== false && doc))

  let timer = null
  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }
  if (getCurrentScope()) onScopeDispose(clearTimer)

  /**
   * Copy `value` (non-strings are stringified; null/undefined copy '').
   * Resolves true on success, false on failure — it never throws, so it
   * is safe to bind straight to a click handler. Inspect `error` for why.
   */
  async function copy(value) {
    const str = value == null ? '' : String(value)
    clearTimer()
    error.value = null
    try {
      const env = { legacy: options.legacy }
      if ('clipboard' in options) env.clipboard = options.clipboard
      if ('document' in options) env.document = options.document
      await copyText(str, env)
      text.value = str
      copied.value = true
      if (copiedDuring > 0) {
        timer = setTimeout(() => {
          copied.value = false
          timer = null
        }, copiedDuring)
      }
      return true
    } catch (err) {
      copied.value = false
      error.value = err instanceof Error ? err : new Error(String(err))
      return false
    }
  }

  return { copy, copied, text, error, isSupported }
}
