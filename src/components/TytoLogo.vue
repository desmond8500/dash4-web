<script setup lang="ts">
/**
 * Logo TYTO Services : la chouette (cercle et arc de la tête) en or, et le nom « TYTO. ».
 * `emblem` : le symbole seul ; `wordmark` : symbole + nom ; `full` : symbole au-dessus du nom et de « SERVICES ».
 */
const props = withDefaults(defineProps<{ variant?: 'emblem' | 'wordmark' | 'full'; subtitle?: string }>(), {
  variant: 'wordmark',
  subtitle: '',
})
</script>

<template>
  <span class="tyto-logo" :class="`tyto-logo--${props.variant}`">
    <svg class="emblem" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <circle cx="50" cy="50" r="44" fill="none" stroke="currentColor" stroke-width="5" />
      <path
        d="M9.5 34 C 20 21, 38 18, 50 35 C 62 18, 80 21, 90.5 34"
        fill="none"
        stroke="currentColor"
        stroke-width="5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
    <span v-if="props.variant !== 'emblem'" class="words">
      <span class="name">TYTO<span class="dot">.</span></span>
      <span v-if="props.variant === 'full'" class="services">— SERVICES —</span>
      <span v-else-if="props.subtitle" class="subtitle">{{ props.subtitle }}</span>
    </span>
    <span class="sr-only">TYTO Services</span>
  </span>
</template>

<style scoped>
.tyto-logo {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  color: inherit;
  line-height: 1;
}

.emblem {
  width: 2.25rem;
  height: 2.25rem;
  flex-shrink: 0;
  color: var(--tyto-gold, #c9a227);
}

.words {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.name {
  font-size: 1.5rem;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.dot {
  color: var(--tyto-gold, #c9a227);
}

.subtitle {
  font-size: 0.75rem;
  font-weight: 500;
  opacity: 0.8;
}

.tyto-logo--full {
  flex-direction: column;
  gap: 0.75rem;
  text-align: center;
}

.tyto-logo--full .emblem {
  width: 4.5rem;
  height: 4.5rem;
}

.tyto-logo--full .name {
  font-size: 2rem;
}

.services {
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.3em;
  color: var(--tyto-gold-text, #86641a);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

.words + .sr-only,
.words ~ .sr-only {
  display: none;
}
</style>
