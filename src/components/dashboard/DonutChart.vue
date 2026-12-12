<script setup lang="ts">
import { computed } from 'vue'

/**
 * Anneau de répartition (style TYTO) : segments colorés, chiffre et libellé au centre, légende à droite.
 * Les segments à zéro restent dans la légende mais ne se dessinent pas.
 */
export interface DonutPart {
  label: string
  value: number
  color: string
  to?: string | object
}

const props = withDefaults(defineProps<{ parts: DonutPart[]; center: string; caption?: string; size?: number }>(), { caption: '', size: 150 })

const R = 40
const C = 2 * Math.PI * R
const total = computed(() => props.parts.reduce((s, p) => s + Math.max(p.value, 0), 0))
const arcs = computed(() => {
  let offset = 0
  return props.parts.map((p) => {
    const len = total.value ? (Math.max(p.value, 0) / total.value) * C : 0
    const arc = { ...p, dash: `${Math.max(len - 1.5, 0)} ${C}`, offset: -offset }
    offset += len
    return arc
  })
})
const label = computed(() => props.parts.map((p) => `${p.label} ${p.value}`).join(', '))
</script>

<template>
  <div class="donut">
    <svg :width="props.size" :height="props.size" viewBox="0 0 100 100" role="img" :aria-label="`${props.caption} ${props.center} : ${label}`">
      <circle cx="50" cy="50" :r="R" class="track" />
      <circle
        v-for="a in arcs.filter((x) => x.value > 0)"
        :key="a.label"
        cx="50"
        cy="50"
        :r="R"
        class="seg"
        :stroke="a.color"
        :stroke-dasharray="a.dash"
        :stroke-dashoffset="a.offset"
        transform="rotate(-90 50 50)"
      />
      <text x="50" y="47" text-anchor="middle" class="center">{{ props.center }}</text>
      <text v-if="props.caption" x="50" y="61" text-anchor="middle" class="caption">{{ props.caption }}</text>
    </svg>
    <ul class="legend">
      <li v-for="p in props.parts" :key="p.label">
        <span class="sw" :style="{ background: p.color }" aria-hidden="true" />
        <RouterLink v-if="p.to" :to="p.to" class="lg-label">{{ p.label }}</RouterLink>
        <span v-else class="lg-label">{{ p.label }}</span>
        <b>{{ p.value }}</b>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.donut {
  display: flex;
  align-items: center;
  gap: 1.25rem;
  flex-wrap: wrap;
}

circle {
  fill: none;
  stroke-width: 12;
}

.track {
  stroke: var(--p-content-hover-background);
}

.center {
  font-family: inherit;
  font-size: 17px;
  font-weight: 800;
  fill: var(--p-text-color);
}

.caption {
  font-family: inherit;
  font-size: 8px;
  font-weight: 600;
  fill: var(--p-text-muted-color);
}

.legend {
  flex: 1;
  min-width: 150px;
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  font-size: 0.9rem;
}

.legend li {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.sw {
  width: 0.7rem;
  height: 0.7rem;
  border-radius: 3px;
  flex-shrink: 0;
}

.lg-label {
  flex: 1;
  color: inherit;
  text-decoration: none;
}

a.lg-label:hover {
  text-decoration: underline;
}
</style>
