<script setup lang="ts">
import { computed } from 'vue'
import Tag from 'primevue/tag'
import type { PortalSystem } from '@dash4/shared'
import { equipmentStatusSeverity } from '@/utils/site'
import { equipmentByLevel, equipmentTotals } from './portal'

/** Équipements d'un système : détaillés par niveau, ou condensés en un total par article. */
const props = defineProps<{ system: PortalSystem; condensed: boolean }>()
const levels = computed(() => equipmentByLevel(props.system.equipment ?? [], props.system.building))
const totals = computed(() => equipmentTotals(props.system.equipment ?? []))
</script>

<template>
  <table v-if="props.condensed" class="equipment" :aria-label="`Totaux par article : ${props.system.name}`">
    <thead><tr><th>Article</th><th class="qty">Quantité</th></tr></thead>
    <tbody>
      <tr v-for="t in totals" :key="t.key"><td>{{ t.name }}</td><td class="qty">{{ t.quantity }}</td></tr>
    </tbody>
  </table>
  <table v-else class="equipment" :aria-label="`Équipements : ${props.system.name}`">
    <thead><tr><th>Équipement</th><th class="wide">Pièce</th><th class="qty">Quantité</th><th>État</th></tr></thead>
    <tbody v-for="l in levels" :key="l.name ?? ''">
      <tr v-if="l.name || levels.length > 1" class="level"><th colspan="4" scope="rowgroup">{{ l.name ?? 'Niveau non précisé' }}</th></tr>
      <tr v-for="e in l.rows" :key="e.id">
        <td :class="{ secondary: e.secondary }">{{ e.name }}<div v-if="e.model" class="muted model">{{ e.model }}</div><div v-if="e.room" class="muted model narrow">{{ e.room }}</div></td>
        <td class="wide">{{ e.room ?? '—' }}</td>
        <td class="qty">{{ e.quantity }}</td>
        <td class="state"><Tag :value="e.status.label" :severity="equipmentStatusSeverity(e.status.value)" /></td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
.equipment {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9375rem;
}

.equipment th,
.equipment td {
  padding: 0.5rem 0.75rem;
  border-bottom: 1px solid var(--p-content-border-color);
  text-align: left;
  vertical-align: top;
  overflow-wrap: anywhere;
}

.equipment th {
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
  overflow-wrap: normal;
}

.equipment .qty {
  width: 6rem;
  text-align: right;
}

.equipment .secondary {
  padding-left: 1.75rem;
}

.equipment .state {
  white-space: nowrap;
  overflow-wrap: normal;
}

.narrow {
  display: none;
}

.model {
  font-size: 0.8125rem;
}

.equipment .level th {
  padding-top: 0.875rem;
  font-size: 0.875rem;
  font-weight: 700;
  color: var(--p-text-color);
}

@media (max-width: 560px) {
  .equipment {
    font-size: 0.875rem;
  }

  .equipment th,
  .equipment td {
    padding: 0.5rem 0.375rem;
  }

  .equipment .qty {
    width: auto;
  }

  .equipment .secondary {
    padding-left: 1rem;
  }

  .wide {
    display: none;
  }

  .narrow {
    display: block;
  }
}
</style>
