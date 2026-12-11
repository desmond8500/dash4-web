<script setup lang="ts">
import { computed } from 'vue'

/** Anneau d'avancement (0 à 100 %) au style TYTO : pourcentage au centre, libellé dessous. */
const props = withDefaults(defineProps<{ value: number; label?: string; size?: number }>(), { label: '', size: 76 })

const R = 42
const C = 2 * Math.PI * R
const pct = computed(() => Math.max(0, Math.min(100, Math.round(props.value))))
const dash = computed(() => `${(pct.value / 100) * C} ${C}`)
</script>

<template>
  <div class="ring" role="progressbar" :aria-valuenow="pct" aria-valuemin="0" aria-valuemax="100" :aria-label="props.label || 'Avancement'">
    <svg :width="props.size" :height="props.size" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" :r="R" class="track" />
      <circle cx="50" cy="50" :r="R" class="value" :stroke-dasharray="dash" transform="rotate(-90 50 50)" />
      <text x="50" y="50" text-anchor="middle" dominant-baseline="central" class="pct">{{ pct }} %</text>
    </svg>
    <span v-if="props.label" class="ring-label">{{ props.label }}</span>
  </div>
</template>

<style scoped>
.ring {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2rem;
}

circle {
  fill: none;
  stroke-width: 9;
}

.track {
  stroke: color-mix(in srgb, var(--p-primary-color) 15%, transparent);
}

.value {
  stroke: var(--p-primary-color);
  stroke-linecap: round;
  transition: stroke-dasharray 0.4s ease;
}

@media (prefers-reduced-motion: reduce) {
  .value {
    transition: none;
  }
}

.pct {
  font-family: inherit;
  font-size: 21px;
  font-weight: 800;
  fill: var(--p-text-color);
}

.ring-label {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--p-text-muted-color);
}
</style>
