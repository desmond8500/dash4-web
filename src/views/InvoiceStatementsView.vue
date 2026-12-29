<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import DataTable, { type DataTablePageEvent } from 'primevue/datatable'
import Column from 'primevue/column'
import InputText from 'primevue/inputtext'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import { formatMoney } from '@dash4/shared'
import type { InvoiceStatement } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { useSettingsStore } from '@/stores/settings'
import { latest, useListQuery } from '@/composables/useListQuery'
import { apiErrorMessage } from '@/utils/errors'
import { formatDate } from '@/utils/projects'
import PageHero from '@/components/PageHero.vue'
import RowLink from '@/components/RowLink.vue'
import InvoiceStatementDialog from '@/components/invoices/InvoiceStatementDialog.vue'

/** Relevés de factures : factures émises d'un client réunies dans un seul document. */
const auth = useAuthStore()
const settings = useSettingsStore()
const toast = useToast()
const router = useRouter()
const statements = ref<InvoiceStatement[]>([])
const total = ref(0)
const loading = ref(false)
const createOpen = ref(false)
const filters = reactive({ search: '', page: 1, per_page: 25 })
useListQuery(filters, () => load())
const last = latest()
const money = (v: number) => formatMoney(v, settings.currency())
const open = (id: number) => void router.push({ name: 'invoice-statement', params: { id } })

async function load(): Promise<void> {
  loading.value = true
  const current = last()
  try {
    const result = await api.invoiceStatements.list({ search: filters.search || undefined, page: filters.page, per_page: filters.per_page })
    if (!current()) return
    statements.value = result.data
    total.value = result.meta.total
  } catch (e) {
    if (current()) toast.add({ severity: 'error', summary: 'Chargement impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    if (current()) loading.value = false
  }
}

let timer: ReturnType<typeof setTimeout> | undefined
watch(() => filters.search, () => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    filters.page = 1
    void load()
  }, 300)
})

function onPage(event: DataTablePageEvent): void {
  filters.page = event.page + 1
  filters.per_page = event.rows
  void load()
}

onMounted(() => {
  void settings.load()
  void load()
})
</script>

<template>
  <div class="page">
    <PageHero title="Relevés de factures" subtitle="Factures émises d'un client, réunies dans un seul document." icon="pi pi-list-check">
      <template #actions>
        <Button label="Factures" icon="pi pi-arrow-left" severity="secondary" @click="router.push({ name: 'invoices' })" />
        <Button v-if="auth.can('invoices.create')" label="Grouper des factures" icon="pi pi-plus" @click="createOpen = true" />
      </template>
    </PageHero>
    <InputText v-model="filters.search" placeholder="Numéro, titre, client" aria-label="Rechercher un relevé" class="search" />
    <DataTable
      :value="statements"
      :loading="loading"
      lazy
      paginator
      :rows="filters.per_page"
      :first="(filters.page - 1) * filters.per_page"
      :total-records="total"
      :rows-per-page-options="[25, 50, 100]"
      data-key="id"
      row-hover
      class="clickable"
      @row-click="open($event.data.id)"
      @page="onPage"
    >
      <template #empty>Aucun relevé.</template>
      <Column header="Numéro" style="width: 10rem">
        <template #body="{ data }"><RowLink :to="{ name: 'invoice-statement', params: { id: data.id } }">{{ data.number }}</RowLink></template>
      </Column>
      <Column header="Titre">
        <template #body="{ data }">{{ data.title }}<div class="muted">{{ data.client?.name }}</div></template>
      </Column>
      <Column header="Date" style="width: 7rem"><template #body="{ data }">{{ formatDate(data.issued_at) }}</template></Column>
      <Column header="Factures" style="width: 6rem"><template #body="{ data }">{{ data.invoices_count }}</template></Column>
      <Column header="Total" style="width: 9rem" class="num"><template #body="{ data }">{{ money(data.total) }}</template></Column>
      <Column header="Reste à payer" style="width: 9rem" class="num">
        <template #body="{ data }"><Tag v-if="!data.remaining_amount" value="Soldé" severity="success" /><template v-else>{{ money(data.remaining_amount) }}</template></template>
      </Column>
    </DataTable>
    <InvoiceStatementDialog v-model:visible="createOpen" :currency="settings.currency()" @created="(s) => open(s.id)" />
  </div>
</template>

<style scoped>
.search {
  max-width: 22rem;
}

.clickable :deep(tbody tr) {
  cursor: pointer;
}

:deep(.num) {
  text-align: right;
  white-space: nowrap;
}
</style>
