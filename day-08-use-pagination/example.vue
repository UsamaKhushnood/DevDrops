<script setup>
import { computed, ref } from 'vue'
import { usePagination } from './usePagination.js'

const products = ref(
  Array.from({ length: 53 }, (_, i) => ({
    id: i + 1,
    name: `Product ${i + 1}`,
    price: (i + 1) * 100,
  })),
)

const query = ref('')
const filtered = computed(() =>
  products.value.filter((p) =>
    p.name.toLowerCase().includes(query.value.toLowerCase()),
  ),
)

// Getter source: pagination follows the filtered list, and the page
// clamps itself if a search shrinks the results below the current page.
const {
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
  goTo,
  setPerPage,
} = usePagination(() => filtered.value, { perPage: 10 })
</script>

<template>
  <div>
    <input v-model="query" placeholder="Search products…" />

    <ul>
      <li v-for="product in paginatedItems" :key="product.id">
        {{ product.name }} — Rs {{ product.price }}
      </li>
    </ul>
    <p v-if="total === 0">No products match your search.</p>

    <p>Showing {{ start }}–{{ end }} of {{ total }}</p>

    <nav>
      <button :disabled="!hasPrev" @click="prev">Previous</button>
      <template v-for="(n, i) in pageNumbers" :key="i">
        <span v-if="n === '…'">…</span>
        <button
          v-else
          :disabled="n === page"
          :aria-current="n === page ? 'page' : undefined"
          @click="goTo(n)"
        >
          {{ n }}
        </button>
      </template>
      <button :disabled="!hasNext" @click="next">Next</button>
    </nav>

    <label>
      Per page
      <select :value="perPage" @change="setPerPage(Number($event.target.value))">
        <option :value="5">5</option>
        <option :value="10">10</option>
        <option :value="25">25</option>
      </select>
    </label>
    <span>Page {{ page }} of {{ totalPages }}</span>
  </div>
</template>
