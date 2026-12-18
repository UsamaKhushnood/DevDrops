<script setup>
import { ref } from 'vue'
import { useClipboard } from './useClipboard.js'

const inviteLink = ref('https://f12studios.com/invite/abc123')
const { copy, copied, error, isSupported } = useClipboard()
</script>

<template>
  <div class="invite">
    <input v-model="inviteLink" readonly />
    <button :disabled="!isSupported" @click="copy(inviteLink)">
      {{ copied ? 'Copied ✓' : 'Copy link' }}
    </button>
    <p v-if="!isSupported">Copying is not supported in this browser.</p>
    <p v-else-if="error">Could not copy: {{ error.message }}</p>
  </div>
</template>

<style scoped>
.invite { display: flex; gap: 0.5rem; align-items: center; }
input { flex: 1; padding: 0.5rem; }
button { padding: 0.5rem 1rem; cursor: pointer; }
</style>
