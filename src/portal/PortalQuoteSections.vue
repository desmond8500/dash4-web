<script setup lang="ts">
import { formatMoney, type PortalQuoteSection } from '@dash4/shared'
import { currency } from './session'

const props = defineProps<{ sections: PortalQuoteSection[] }>()
const money = (v: number) => formatMoney(v, currency.value)
const quantity = (v: number) => v.toLocaleString('fr-FR', { maximumFractionDigits: 2 })
</script>

<template>
  <div v-for="s in props.sections" :key="s.id" class="block">
    <h3>{{ s.title }}</h3>
    <ul class="portal-list">
      <li v-for="l in s.lines" :key="l.id">
        <div class="main">
          <span class="designation">{{ l.designation }}</span>
          <span class="muted">{{ quantity(l.quantity) }}{{ l.unit ? ` ${l.unit}` : '' }} × {{ money(l.unit_price) }}<template v-if="l.reference"> · {{ l.reference }}</template></span>
        </div>
        <strong class="amount">{{ money(l.line_total) }}</strong>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.block + .block {
  margin-top: 1.25rem;
}

h3 {
  margin: 0 0 0.25rem;
  font-size: 1rem;
}

.designation {
  white-space: pre-line;
}
</style>
