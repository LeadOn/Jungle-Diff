<script setup lang="ts">
/**
 * A state dot: grey when idle, green when fine, red and pulsing when live (the same pulse as the
 * home page's "En partie maintenant"). Decorative: the state must also be said in text nearby.
 */
withDefaults(defineProps<{
  tone?: 'idle' | 'ok' | 'live'
}>(), {
  tone: 'idle',
})
</script>

<template>
  <span
    aria-hidden="true"
    class="dot relative inline-block size-2 shrink-0 rounded-full"
    :class="{ 'bg-ink-3': tone === 'idle', 'bg-win': tone === 'ok', 'is-live bg-loss': tone === 'live' }"
  />
</template>

<style scoped>
@reference "../../assets/css/main.css";

.dot.is-live::after {
  content: "";
  position: absolute;
  inset: -4px;
  border-radius: 50%;
  border: 1.5px solid var(--loss);
  opacity: 0;
  animation: dot-live 2.4s var(--ease-out) infinite;
}

@keyframes dot-live {
  0% {
    opacity: 0.7;
    transform: scale(0.6);
  }
  70%, 100% {
    opacity: 0;
    transform: scale(1.5);
  }
}
</style>
