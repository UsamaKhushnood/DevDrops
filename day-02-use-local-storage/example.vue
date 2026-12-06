<script setup>
import { useLocalStorage } from './useLocalStorage.js'

// Persisted theme preference — reload the page and it sticks.
const theme = useLocalStorage('demo-theme', 'light')

function toggleTheme() {
  theme.value = theme.value === 'light' ? 'dark' : 'light'
}

function resetTheme() {
  theme.remove() // clears the key, ref goes back to 'light'
}
</script>

<template>
  <div :class="theme">
    <p>Current theme: <strong>{{ theme }}</strong></p>
    <button @click="toggleTheme">Toggle theme</button>
    <button @click="resetTheme">Reset to default</button>
  </div>
</template>

<style scoped>
.light { background: #fff; color: #111; }
.dark { background: #111; color: #fff; }
div { padding: 1rem; border-radius: 8px; }
button { margin-right: 0.5rem; }
</style>
