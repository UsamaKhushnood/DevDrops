import { computed, ref, toValue, watch } from 'vue'

/**
 * usePagination — a Vue 3 composable for client-side pagination.
 *
 * @param {Array|import('vue').Ref<Array>|(() => Array)} items
 *   The full list. Pass a plain array, a ref, or a getter
 *   (e.g. `() => filtered.value`) — the page clamps itself
 *   automatically when the list shrinks below the current page.
 * @param {object} [options]
 * @param {number} [options.perPage=10] - Items shown per page.
 * @param {number} [options.initialPage=1] - Page to start on (1-based).
 * @param {number} [options.siblingCount=1] - How many page numbers to show
 *   on each side of the current page in `pageNumbers` before collapsing
 *   the rest into an ellipsis ('…').
 *
 * @returns {{
 *   page: import('vue').Ref<number>,
 *   perPage: import('vue').Ref<number>,
 *   total: import('vue').ComputedRef<number>,
 *   totalPages: import('vue').ComputedRef<number>,
 *   paginatedItems: import('vue').ComputedRef<Array>,
 *   pageNumbers: import('vue').ComputedRef<Array<number|'…'>>,
 *   start: import('vue').ComputedRef<number>,
 *   end: import('vue').ComputedRef<number>,
 *   hasPrev: import('vue').ComputedRef<boolean>,
 *   hasNext: import('vue').ComputedRef<boolean>,
 *   next: () => void, prev: () => void,
 *   first: () => void, last: () => void,
 *   goTo: (page: number) => void,
 *   setPerPage: (perPage: number) => void,
 *   reset: () => void,
 * }}
 *
 * Notes:
 * - `start` / `end` are 1-based positions for "Showing 11–20 of 53"
 *   labels; both are 0 when the list is empty.
 * - `setPerPage` keeps the first currently visible item on screen
 *   instead of jumping back to page 1.
 * - Invalid values (0, negatives, NaN, fractions) are normalised
 *   instead of throwing, so binding `page` / `perPage` straight to
 *   an input or a select is safe.
 */
export function usePagination(items, options = {}) {
  const { perPage: initialPerPage = 10, initialPage = 1, siblingCount = 1 } = options

  const page = ref(normalisePage(initialPage))
  const perPage = ref(normalisePerPage(initialPerPage))

  const allItems = computed(() => {
    const value = toValue(items)
    return Array.isArray(value) ? value : []
  })

  const total = computed(() => allItems.value.length)
  const effectivePerPage = computed(() => normalisePerPage(perPage.value))
  const totalPages = computed(() =>
    Math.max(1, Math.ceil(total.value / effectivePerPage.value)),
  )

  // If the list shrinks (filter applied, items deleted) or perPage
  // grows, never leave the user stranded on a page that no longer exists.
  watch(totalPages, (pages) => {
    if (page.value > pages) page.value = pages
  })

  const paginatedItems = computed(() => {
    const from = (page.value - 1) * effectivePerPage.value
    return allItems.value.slice(from, from + effectivePerPage.value)
  })

  const start = computed(() =>
    total.value === 0 ? 0 : (page.value - 1) * effectivePerPage.value + 1,
  )
  const end = computed(() =>
    Math.min(total.value, page.value * effectivePerPage.value),
  )

  const hasPrev = computed(() => page.value > 1)
  const hasNext = computed(() => page.value < totalPages.value)

  const pageNumbers = computed(() =>
    buildPageNumbers(page.value, totalPages.value, siblingCount),
  )

  function goTo(target) {
    page.value = Math.min(Math.max(1, normalisePage(target)), totalPages.value)
  }
  function next() {
    if (hasNext.value) page.value += 1
  }
  function prev() {
    if (hasPrev.value) page.value -= 1
  }
  function first() {
    page.value = 1
  }
  function last() {
    page.value = totalPages.value
  }

  function setPerPage(value) {
    const nextPerPage = normalisePerPage(value)
    // Anchor on the first visible item so the user keeps their place.
    const firstVisibleIndex = (page.value - 1) * effectivePerPage.value
    perPage.value = nextPerPage
    page.value = Math.floor(firstVisibleIndex / nextPerPage) + 1
  }

  function reset() {
    page.value = 1
  }

  return {
    page,
    perPage,
    total,
    totalPages,
    paginatedItems,
    pageNumbers,
    start,
    end,
    hasPrev,
    hasNext,
    next,
    prev,
    first,
    last,
    goTo,
    setPerPage,
    reset,
  }
}

function normalisePage(value) {
  const n = Math.floor(Number(value))
  return Number.isFinite(n) && n >= 1 ? n : 1
}

function normalisePerPage(value) {
  const n = Math.floor(Number(value))
  return Number.isFinite(n) && n >= 1 ? n : 10
}

/**
 * [1, '…', 8, 9, 10, '…', 20] style page list: always shows the first
 * and last page, `siblingCount` pages either side of the current one,
 * and collapses any gap larger than one page into a single '…'.
 * A gap of exactly one page shows that page instead of an ellipsis.
 */
function buildPageNumbers(current, totalPages, siblingCount) {
  const siblings = Math.max(0, Math.floor(Number(siblingCount)) || 0)
  const wanted = new Set([1, totalPages])
  for (let p = current - siblings; p <= current + siblings; p += 1) {
    if (p >= 1 && p <= totalPages) wanted.add(p)
  }

  const sorted = [...wanted].sort((a, b) => a - b)
  const result = []
  for (let i = 0; i < sorted.length; i += 1) {
    if (i > 0) {
      const gap = sorted[i] - sorted[i - 1]
      if (gap === 2) result.push(sorted[i] - 1)
      else if (gap > 2) result.push('…')
    }
    result.push(sorted[i])
  }
  return result
}
