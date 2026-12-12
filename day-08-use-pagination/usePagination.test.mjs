// Run with:  npm install vue && node --test usePagination.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nextTick, ref } from 'vue'
import { usePagination } from './usePagination.js'

const items53 = Array.from({ length: 53 }, (_, i) => i + 1)

test('slices the first page and reports totals', () => {
  const p = usePagination(items53, { perPage: 10 })
  assert.equal(p.page.value, 1)
  assert.equal(p.total.value, 53)
  assert.equal(p.totalPages.value, 6)
  assert.deepEqual(p.paginatedItems.value, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  assert.equal(p.start.value, 1)
  assert.equal(p.end.value, 10)
  assert.equal(p.hasPrev.value, false)
  assert.equal(p.hasNext.value, true)
})

test('next / prev / first / last stop at the edges', () => {
  const p = usePagination(items53, { perPage: 10 })
  p.prev()
  assert.equal(p.page.value, 1)
  p.next()
  p.next()
  assert.equal(p.page.value, 3)
  assert.deepEqual(p.paginatedItems.value, [21, 22, 23, 24, 25, 26, 27, 28, 29, 30])
  p.last()
  assert.equal(p.page.value, 6)
  assert.deepEqual(p.paginatedItems.value, [51, 52, 53])
  assert.equal(p.start.value, 51)
  assert.equal(p.end.value, 53)
  assert.equal(p.hasNext.value, false)
  p.next()
  assert.equal(p.page.value, 6)
  p.first()
  assert.equal(p.page.value, 1)
})

test('goTo clamps out-of-range and invalid pages', () => {
  const p = usePagination(items53, { perPage: 10 })
  p.goTo(99)
  assert.equal(p.page.value, 6)
  p.goTo(0)
  assert.equal(p.page.value, 1)
  p.goTo(-4)
  assert.equal(p.page.value, 1)
  p.goTo('nope')
  assert.equal(p.page.value, 1)
  p.goTo(2.9)
  assert.equal(p.page.value, 2)
})

test('reactive list: page clamps when the list shrinks', async () => {
  const list = ref([...items53])
  const p = usePagination(list, { perPage: 10 })
  p.goTo(6)
  list.value = list.value.slice(0, 15) // e.g. a filter was applied
  await nextTick()
  assert.equal(p.totalPages.value, 2)
  assert.equal(p.page.value, 2)
  assert.deepEqual(p.paginatedItems.value, [11, 12, 13, 14, 15])
})

test('getter source works for filtered lists', async () => {
  const query = ref('')
  const p = usePagination(
    () => items53.filter((n) => String(n).includes(query.value)),
    { perPage: 5 },
  )
  assert.equal(p.total.value, 53)
  query.value = '5' // 5, 15, 25, 35, 45, 50-53
  await nextTick()
  assert.equal(p.total.value, 9)
  assert.equal(p.totalPages.value, 2)
})

test('setPerPage keeps the first visible item on screen', () => {
  const p = usePagination(items53, { perPage: 10 })
  p.goTo(3) // showing 21-30
  p.setPerPage(25)
  assert.equal(p.perPage.value, 25)
  assert.equal(p.page.value, 1) // item 21 is on page 1 at 25/page
  assert.ok(p.paginatedItems.value.includes(21))
  p.goTo(2) // showing 26-50
  p.setPerPage(10)
  assert.equal(p.page.value, 3) // item 26 is on page 3 at 10/page
  assert.ok(p.paginatedItems.value.includes(26))
})

test('invalid perPage falls back instead of breaking', () => {
  const p = usePagination(items53, { perPage: 0 })
  assert.equal(p.perPage.value, 10)
  p.setPerPage('abc')
  assert.equal(p.perPage.value, 10)
  assert.equal(p.paginatedItems.value.length, 10)
})

test('pageNumbers collapses long ranges with ellipses', () => {
  const p = usePagination(
    Array.from({ length: 200 }, (_, i) => i),
    { perPage: 10 },
  )
  assert.deepEqual(p.pageNumbers.value, [1, 2, '…', 20])
  p.goTo(10)
  assert.deepEqual(p.pageNumbers.value, [1, '…', 9, 10, 11, '…', 20])
  p.goTo(20)
  assert.deepEqual(p.pageNumbers.value, [1, '…', 19, 20])
})

test('pageNumbers shows a single missing page instead of an ellipsis', () => {
  const p = usePagination(
    Array.from({ length: 70 }, (_, i) => i),
    { perPage: 10 },
  )
  p.goTo(4)
  assert.deepEqual(p.pageNumbers.value, [1, 2, 3, 4, 5, 6, 7])
})

test('siblingCount widens the page number window', () => {
  const p = usePagination(
    Array.from({ length: 200 }, (_, i) => i),
    { perPage: 10, siblingCount: 2 },
  )
  p.goTo(10)
  assert.deepEqual(p.pageNumbers.value, [1, '…', 8, 9, 10, 11, 12, '…', 20])
})

test('empty list is a single empty page', () => {
  const p = usePagination([], { perPage: 10 })
  assert.equal(p.total.value, 0)
  assert.equal(p.totalPages.value, 1)
  assert.deepEqual(p.paginatedItems.value, [])
  assert.equal(p.start.value, 0)
  assert.equal(p.end.value, 0)
  assert.equal(p.hasNext.value, false)
  assert.deepEqual(p.pageNumbers.value, [1])
})

test('initialPage and reset', () => {
  const p = usePagination(items53, { perPage: 10, initialPage: 4 })
  assert.equal(p.page.value, 4)
  assert.equal(p.start.value, 31)
  p.reset()
  assert.equal(p.page.value, 1)
})
