# usePagination

A Vue 3 composable for client-side pagination — page state, sliced items,
"Showing 11–20 of 53" labels, and ellipsis page numbers, with no
dependencies beyond Vue itself.

Part of [DevDrops](../) — one small, finished dev tool every day.

## Why

Every admin panel, product grid and search results page needs pagination,
and the fiddly parts are always the same: clamping the page when a filter
shrinks the list, keeping your place when the page size changes, and
collapsing `1 … 9 10 11 … 20` page numbers. This composable handles all
three so the component only renders buttons.

## Usage

Copy `usePagination.js` into your project (e.g. `src/composables/`):

```js
import { ref, computed } from 'vue'
import { usePagination } from './composables/usePagination.js'

const products = ref([/* ... */])
const query = ref('')
const filtered = computed(() =>
  products.value.filter((p) => p.name.includes(query.value)),
)

const {
  page, perPage, total, totalPages, paginatedItems, pageNumbers,
  start, end, hasPrev, hasNext, next, prev, goTo, setPerPage,
} = usePagination(() => filtered.value, { perPage: 10 })
```

Render `paginatedItems`, wire the buttons to `prev` / `next` / `goTo(n)`,
and use `pageNumbers` for the numbered buttons (`'…'` entries render as a
plain ellipsis). See [`example.vue`](example.vue) for a complete component
with search, page-size select and a "Showing X–Y of Z" label.

The source can be a plain array, a `ref`, or a getter function — use a
getter for filtered/computed lists so pagination tracks the filter.

## API

### Options

| Option | Default | What it does |
|---|---|---|
| `perPage` | `10` | Items shown per page |
| `initialPage` | `1` | Page to start on (1-based) |
| `siblingCount` | `1` | Page numbers shown either side of the current page before collapsing into `'…'` |

### Returned state

| Name | Type | What it is |
|---|---|---|
| `page` | `Ref<number>` | Current page (1-based) |
| `perPage` | `Ref<number>` | Items per page |
| `total` | `ComputedRef<number>` | Total item count |
| `totalPages` | `ComputedRef<number>` | Page count (minimum 1, even when empty) |
| `paginatedItems` | `ComputedRef<Array>` | The current page's slice |
| `pageNumbers` | `ComputedRef<Array<number \| '…'>>` | e.g. `[1, '…', 9, 10, 11, '…', 20]` |
| `start` / `end` | `ComputedRef<number>` | 1-based positions for "Showing 11–20 of 53"; `0` when empty |
| `hasPrev` / `hasNext` | `ComputedRef<boolean>` | Whether prev/next are available |

### Methods

| Name | What it does |
|---|---|
| `next()` / `prev()` | Move one page, stopping at the edges |
| `first()` / `last()` | Jump to the first / last page |
| `goTo(n)` | Jump to page `n`, clamped into range |
| `setPerPage(n)` | Change page size, keeping the first visible item on screen |
| `reset()` | Back to page 1 |

## Behaviour notes

- **Shrinking lists:** if items are removed or a filter cuts the list
  below the current page, `page` clamps down automatically — no empty
  page with a "Previous" button as the only way out.
- **Page-size changes keep your place:** `setPerPage` anchors on the
  first visible item instead of resetting to page 1.
- **Bad input is normalised, not thrown:** `goTo(0)`, `goTo('nope')` and
  `setPerPage(0)` all fall back to sane values, so binding straight to
  inputs/selects is safe.
- **Ellipsis rule:** a gap of exactly one page shows that page number;
  only larger gaps collapse into `'…'`.

## Tests

```bash
npm install vue
node --test usePagination.test.mjs
```

12 tests covering slicing, edge-stopping navigation, clamping on shrink,
getter sources, page-size anchoring, ellipsis generation and the empty
list.
