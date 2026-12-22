<script setup lang="ts">
import RowLink from '@/components/RowLink.vue'
import { useRouter } from 'vue-router'
import DataTable, { type DataTablePageEvent, type DataTableRowClickEvent } from 'primevue/datatable'
import Column from 'primevue/column'
import Tag from 'primevue/tag'
import CardGrid from '@/components/CardGrid.vue'
import { formatMoney } from '@dash4/shared'
import type { Currency, Quote } from '@dash4/shared'
import { formatDate } from '@/utils/projects'
import { quoteStatusSeverity } from '@/utils/quotes'

/** Tableau de devis (liste, fiche client, fiche projet). */
const props = defineProps<{
  quotes: Quote[]
  currency: Currency
  showPrices: boolean
  loading?: boolean
  lazy?: boolean
  /** Première ligne affichée (page courante). */
  first?: number
  total?: number
  rows?: number
  hideClient?: boolean
  /** Affichage en cartes. */
  cards?: boolean
}>()
const emit = defineEmits<{ page: [event: DataTablePageEvent] }>()
const router = useRouter()

function open(event: DataTableRowClickEvent): void {
  openQuote(event.data as Quote)
}
function openQuote(quote: Quote): void {
  void router.push({ name: 'quote', params: { id: quote.id } })
}
</script>

<template>
  <CardGrid
    v-if="props.cards"
    :items="props.quotes"
    :loading="props.loading"
    :lazy="props.lazy"
    :total="props.total"
    :rows="props.rows ?? 25" :first="props.first ?? 0"
    empty-text="Aucun devis."
    @open="openQuote"
    @page="emit('page', $event)"
  >
    <template #card="{ item }">
      <div class="card-head">
        <div>
          <span class="card-title">{{ item.number }} <i v-if="item.is_favorite" class="pi pi-star-fill favorite" aria-label="Favori" role="img" /></span>
          <span class="card-sub">{{ [props.hideClient ? null : item.client?.name, item.project?.name].filter(Boolean).join(' · ') }}</span>
        </div>
      </div>
      <div class="card-text">{{ item.title }}</div>
      <div class="card-foot">
        <Tag :value="item.status.label" :severity="quoteStatusSeverity(item.status.value)" />
        <i v-if="item.signed_at" class="pi pi-verified signed" title="Copie signée reçue" />
        <span class="muted">{{ formatDate(item.issued_at) }}</span>
        <span v-if="props.showPrices && item.total !== undefined" class="card-amount">{{ formatMoney(item.total, props.currency) }}</span>
      </div>
    </template>
  </CardGrid>
  <DataTable
    v-else
    :value="props.quotes"
    :loading="props.loading"
    :lazy="props.lazy"
    :paginator="props.lazy"
    :rows="props.rows ?? 25" :first="props.first ?? 0"
    :total-records="props.total"
    :rows-per-page-options="[25, 50, 100]"
    data-key="id"
    row-hover
    class="clickable"
    @row-click="open"
    @page="emit('page', $event)"
  >
    <template #empty>Aucun devis.</template>
    <Column header="Numéro" style="width: 10rem">
      <template #body="{ data }">
        <strong><RowLink :to="{ name: 'quote', params: { id: data.id } }">{{ data.number }}</RowLink></strong>
        <i v-if="data.is_favorite" class="pi pi-star-fill favorite" aria-label="Favori" role="img" />
        <i v-if="data.kind?.value === 'grouped'" class="pi pi-clone kind" title="Devis groupé" aria-label="Devis groupé" role="img" />
        <i v-else-if="data.group_quote_id" class="pi pi-link kind" title="Regroupé dans un devis groupé" aria-label="Regroupé dans un devis groupé" role="img" />
      </template>
    </Column>
    <Column header="Objet">
      <template #body="{ data }">
        <div class="title">
          <span>{{ data.title }}</span>
          <span v-if="!props.hideClient || data.project" class="muted">
            <template v-if="!props.hideClient">{{ data.client?.name }}</template>
            <template v-if="data.project"> · {{ data.project.name }}</template>
          </span>
        </div>
      </template>
    </Column>
    <Column header="Date" style="width: 7rem">
      <template #body="{ data }">{{ formatDate(data.issued_at) }}</template>
    </Column>
    <Column header="Statut" style="width: 8rem">
      <template #body="{ data }">
        <Tag :value="data.status.label" :severity="quoteStatusSeverity(data.status.value)" />
        <i v-if="data.signed_at" class="pi pi-verified signed" title="Copie signée reçue" />
      </template>
    </Column>
    <Column v-if="props.showPrices" header="Total" class="num" style="width: 10rem">
      <template #body="{ data }">{{ data.total !== undefined ? formatMoney(data.total, props.currency) : '' }}</template>
    </Column>
  </DataTable>
</template>

<style scoped>
.kind {
  margin-left: 0.35rem;
  font-size: 0.8rem;
  color: var(--p-primary-color);
}
.clickable :deep(tbody tr) {
  cursor: pointer;
}

.title {
  display: flex;
  flex-direction: column;
}

.favorite {
  color: var(--p-yellow-500);
  margin-left: 0.375rem;
}

.signed {
  color: var(--success-text);
  margin-left: 0.375rem;
}

:deep(td.num),
:deep(th.num) {
  text-align: right;
  white-space: nowrap;
}
</style>
