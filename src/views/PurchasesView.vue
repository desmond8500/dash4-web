<script setup lang="ts">
import { latest, useListQuery } from '@/composables/useListQuery'
import RowLink from '@/components/RowLink.vue'
import PageHero from '@/components/PageHero.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import DataTable, { type DataTablePageEvent, type DataTableRowClickEvent } from 'primevue/datatable'
import Column from 'primevue/column'
import Tag from 'primevue/tag'
import InputText from 'primevue/inputtext'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import SelectButton from 'primevue/selectbutton'
import Button from 'primevue/button'
import { useToast } from 'primevue/usetoast'
import { ApiError, formatMoney } from '@dash4/shared'
import type { Purchase, PurchaseFilters } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import PurchaseCreateDialog from '@/components/stock/PurchaseCreateDialog.vue'
import { formatDate } from '@/utils/projects'
import Message from 'primevue/message'
import { isPayable, mergeableDrafts, paymentStatusSeverity, purchaseStatusSeverity } from '@/utils/stock'

const auth = useAuthStore()
const toast = useToast()
const router = useRouter()

type Scope = 'open' | 'draft' | 'price_request' | 'unpaid' | 'received' | 'all'
const FILTER: Record<Scope, PurchaseFilters> = {
  open: { open: true },
  draft: { status: 'draft' },
  price_request: { status: 'price_request' },
  unpaid: { unpaid: true },
  received: { status: 'received' },
  all: {},
}
const purchases = ref<Purchase[]>([])
const total = ref(0)
const loading = ref(false)
const createOpen = ref(false)
const filters = reactive({ scope: 'open' as Scope, search: '', page: 1, per_page: 25 })
useListQuery(filters, () => load())
const last = latest()
const showCosts = auth.can('costs.view')
const scopes = [
  { v: 'open', l: 'À recevoir' },
  { v: 'draft', l: 'Brouillons' },
  { v: 'price_request', l: 'Demandes de prix' },
  ...(showCosts ? [{ v: 'unpaid', l: 'À payer' }] : []),
  { v: 'received', l: 'Reçus' },
  { v: 'all', l: 'Tous' },
]

async function load(): Promise<void> {
  loading.value = true
  const current = last()
  try {
    const result = await api.purchases.list({ ...FILTER[filters.scope], search: filters.search || undefined, page: filters.page, per_page: filters.per_page })
    if (!current()) return
    purchases.value = result.data
    total.value = result.meta.total
  } catch (e) {
    if (!current()) return
    toast.add({ severity: 'error', summary: 'Chargement impossible', detail: e instanceof ApiError ? e.message : undefined, life: 5000 })
  } finally {
    if (current()) loading.value = false
  }
}

let timer: ReturnType<typeof setTimeout> | undefined
watch(
  () => filters.search,
  () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      filters.page = 1
      void load()
    }, 300)
  },
)
watch(
  () => filters.scope,
  () => {
    filters.page = 1
    void load()
  },
)
function onPage(event: DataTablePageEvent): void {
  filters.page = event.page + 1
  filters.per_page = event.rows
  void load()
}
// Brouillons à fusionner (même fournisseur), signalés sur l'onglet Brouillons
const toMerge = computed(() => (filters.scope === 'draft' ? mergeableDrafts(purchases.value) : []))
const openMerge = (id: number) => router.push({ name: 'purchase', params: { id }, query: { fusion: '1' } })
const open = (event: DataTableRowClickEvent) => router.push({ name: 'purchase', params: { id: (event.data as Purchase).id } })
onMounted(load)
</script>

<template>
  <div class="page">
    <PageHero title="Achats" subtitle="Demandes de prix, bons de commande, réceptions et paiements des fournisseurs." icon="pi pi-shopping-cart">
      <template #actions>
        <Button v-if="auth.can('purchases.create')" label="Nouvel achat" icon="pi pi-plus" @click="createOpen = true" />
      </template>
    </PageHero>
    <div class="filters">
      <SelectButton
        v-model="filters.scope"
        :options="scopes"
        option-label="l"
        option-value="v"
        :allow-empty="false"
      />
      <IconField>
        <InputIcon class="pi pi-search" />
        <InputText v-model="filters.search" placeholder="Numéro, objet, fournisseur" />
      </IconField>
    </div>

    <Message v-if="toMerge.length" severity="info" :closable="false" class="merge-hint">
      <div v-for="g in toMerge" :key="g.providerId" class="merge-row">
        <span><strong>{{ g.purchases.length }} brouillons</strong> chez {{ g.providerName }} ({{ g.purchases.map((p) => p.number).join(', ') }})</span>
        <Button label="Fusionner" icon="pi pi-objects-column" size="small" text @click="openMerge(g.purchases[0]!.id)" />
      </div>
    </Message>

    <DataTable
      :value="purchases"
      :loading="loading"
      lazy
      paginator
      :rows="filters.per_page" :first="(filters.page - 1) * filters.per_page"
      :total-records="total"
      :rows-per-page-options="[25, 50, 100]"
      data-key="id"
      row-hover
      class="clickable"
      @row-click="open"
      @page="onPage"
    >
      <template #empty>Aucun achat.</template>
      <Column header="Numéro" style="width: 10rem">
        <template #body="{ data }">
          <strong><RowLink :to="{ name: 'purchase', params: { id: data.id } }">{{ data.number }}</RowLink></strong>
          <div v-if="data.price_request_number" class="muted small">{{ data.price_request_number }}</div>
        </template>
      </Column>
      <Column header="Fournisseur">
        <template #body="{ data }">
          <div class="title">
            <span>{{ data.provider?.name }}</span>
            <span class="muted">{{ [data.title, data.project?.name].filter(Boolean).join(' · ') }}</span>
          </div>
        </template>
      </Column>
      <Column header="Commandé le" style="width: 8rem"><template #body="{ data }">{{ formatDate(data.ordered_at) }}</template></Column>
      <Column header="Prévu le" style="width: 8rem">
        <template #body="{ data }"><span :class="{ late: data.is_late }">{{ formatDate(data.expected_at) }}</span></template>
      </Column>
      <Column header="Statut" style="width: 9rem">
        <template #body="{ data }">
          <Tag :value="data.is_late ? 'En retard' : data.status.label" :severity="data.is_late ? 'danger' : purchaseStatusSeverity(data.status.value)" />
        </template>
      </Column>
      <Column v-if="showCosts" header="Total" class="num" style="width: 9rem">
        <template #body="{ data }">{{ data.total !== undefined ? formatMoney(data.total) : '' }}</template>
      </Column>
      <Column v-if="showCosts" header="Paiement" style="width: 10rem">
        <template #body="{ data }">
          <template v-if="data.payment_status && isPayable(data.status.value)">
            <Tag :value="data.payment_status.label" :severity="paymentStatusSeverity(data.payment_status.value)" />
            <div v-if="data.payment_status.value === 'partial'" class="muted small">Reste {{ formatMoney(data.remaining_amount ?? 0) }}</div>
          </template>
        </template>
      </Column>
    </DataTable>

    <PurchaseCreateDialog v-model:visible="createOpen" @created="(p) => router.push({ name: 'purchase', params: { id: p.id } })" />
  </div>
</template>

<style scoped>
.filters {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
  align-items: center;
}

.merge-hint {
  margin: 0.75rem 0;
}

.merge-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.clickable :deep(tbody tr) {
  cursor: pointer;
}

.title {
  display: flex;
  flex-direction: column;
}

.small {
  font-size: 0.8rem;
}

.late {
  color: var(--danger-text);
  font-weight: 600;
}

:deep(td.num),
:deep(th.num) {
  text-align: right;
  white-space: nowrap;
}
</style>
