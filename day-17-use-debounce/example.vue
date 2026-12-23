<script setup>
import { ref, watch } from 'vue'
import { useDebounceFn, useDebouncedValue } from './useDebounce.js'

// 1) Debounced value: search only once the user stops typing.
const query = ref('')
const { value: settledQuery, isPending, flush } = useDebouncedValue(query, 300)
const results = ref([])

watch(settledQuery, async (q) => {
  if (!q) {
    results.value = []
    return
  }
  const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`)
  results.value = await res.json()
})

// 2) Debounced function: autosave a draft, but at least every 2 seconds
//    even if the user never stops typing.
const draft = ref('')
const savedAt = ref(null)
const autosave = useDebounceFn(
  async (text) => {
    await fetch('/api/draft', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    })
    savedAt.value = new Date()
  },
  800,
  { maxWait: 2000 },
)
</script>

<template>
  <div>
    <input v-model="query" placeholder="Search…" @keyup.enter="flush" />
    <span v-if="isPending">typing…</span>
    <ul>
      <li v-for="item in results" :key="item.id">{{ item.title }}</li>
    </ul>

    <textarea
      v-model="draft"
      placeholder="Draft (autosaves)…"
      @input="autosave(draft)"
    />
    <p v-if="savedAt">Saved {{ savedAt.toLocaleTimeString() }}</p>
    <!-- Leaving the page? autosave.flush() saves right now;
         unmounting the component cancels any pending call. -->
  </div>
</template>
