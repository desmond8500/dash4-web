<script setup lang="ts">
import RowLink from '@/components/RowLink.vue'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Tag from 'primevue/tag'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import { useToast } from 'primevue/usetoast'
import { formatMoney } from '@dash4/shared'
import type { Currency, Quote } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { formatDate } from '@/utils/projects'
import { quoteStatusSeverity } from '@/utils/quotes'
import { canManageGroup, groupCandidates, groupedNetTotal } from '@/utils/groupedQuotes'

/**
 * Devis groupé : les petits devis du client qu'il regroupe pour les facturer en une fois.
 * Chaque devis a sa ligne dans la section « Devis regroupés », tenue à jour par l'API.
 */
const props = defineProps<{ quote: Quote; currency: Currency; showPrices: boolean }>()
const emit = defineEmits<{ run: [action: () => Promise<Quote>] }>()
const router = useRouter()
const toast = useToast()

const grouped = computed(() => props.quote.grouped_quotes ?? [])
const manageable = computed(() => canManageGroup(props.quote))
const money = (v: number | undefined) => (v === undefined ? '' : formatMoney(v, props.currency))

// Ajout : devis du même client que l'on peut encore regrouper
const addOpen = ref(false)
const candidates = ref<Quote[]>([])
const selected = ref<Quote[]>([])
const search = ref('')
const loading = ref(false)
const shown = computed(() => groupCandidates(candidates.value, grouped.value.map((q) => q.id), search.value))

watch(addOpen, async (open) => {
  if (!open) return
  selected.value = []
  search.value = ''
  loading.value = true
  try {
    candidates.value = (await api.quotes.list({ groupable_for: props.quote.id, per_page: 100 })).data
  } catch (e) {
    candidates.value = []
    toast.add({ severity: 'error', summary: 'Devis introuvables', detail: apiErrorMessage(e), life: 5000 })
  }
  loading.value = false
})

function add(): void {
  const ids = selected.value.map((q) => q.id)
  if (!ids.length) return
  emit('run', () => api.quotes.addGrouped(props.quote.id, ids))
  addOpen.value = false
}

const removeQuote = (id: number) => emit('run', () => api.quotes.removeGrouped(props.quote.id, id))
const open = (id: number) => router.push({ name: 'quote', params: { id } })
</script>

<template>
  <div class="panel">
    <p class="muted intro">
      Ce devis regroupe de petits devis de {{ props.quote.client?.name ?? 'ce client' }} pour les facturer en une fois.
      Chaque devis y a une ligne à son montant net HT ; la taxe et la remise de ce devis s'appliquent à l'ensemble.
    </p>

    <DataTable :value="grouped" data-key="id" row-hover class="clickable" size="small" @row-click="open($event.data.id)">
      <template #empty>Aucun devis regroupé pour l'instant.</template>
      <Column header="Devis" style="width: 9rem">
        <template #body="{ data }"><strong><RowLink :to="{ name: 'quote', params: { id: data.id } }">{{ data.number }}</RowLink></strong></template>
      </Column>
      <Column header="Objet">
        <template #body="{ data }">
          {{ data.title }}
          <div v-if="data.project" class="muted small">{{ data.project.name }}</div>
        </template>
      </Column>
      <Column header="Date" style="width: 7rem">
        <template #body="{ data }">{{ formatDate(data.issued_at) }}</template>
      </Column>
      <Column header="Statut" style="width: 7rem">
        <template #body="{ data }"><Tag :value="data.status.label" :severity="quoteStatusSeverity(data.status.value)" /></template>
      </Column>
      <Column v-if="props.showPrices" header="Net HT" style="width: 9rem" class="num">
        <template #body="{ data }">{{ money(data.net_amount) }}</template>
      </Column>
      <Column v-if="manageable" style="width: 3rem">
        <template #body="{ data }">
          <Button icon="pi pi-times" text rounded size="small" severity="danger" aria-label="Retirer du devis groupé" title="Retirer du devis groupé" @click.stop="removeQuote(data.id)" />
        </template>
      </Column>
    </DataTable>

    <div class="foot">
      <span v-if="props.showPrices && grouped.length" class="muted">
        {{ grouped.length }} devis · {{ money(groupedNetTotal(grouped)) }} HT
      </span>
      <span class="grow" />
      <Button v-if="manageable" label="Ajouter des devis" icon="pi pi-plus" size="small" @click="addOpen = true" />
    </div>

    <Dialog v-model:visible="addOpen" header="Ajouter des devis au devis groupé" modal :style="{ width: '720px' }" :breakpoints="{ '760px': '95vw' }">
      <Message severity="secondary" :closable="false" class="hint">
        Devis de {{ props.quote.client?.name ?? 'ce client' }} en brouillon, envoyés ou acceptés, pas encore facturés ni regroupés ailleurs.
      </Message>
      <InputText v-model="search" placeholder="Numéro, objet, projet…" class="search" aria-label="Rechercher un devis" />
      <DataTable v-model:selection="selected" :value="shown" :loading="loading" data-key="id" size="small" scrollable scroll-height="50vh">
        <template #empty>Aucun devis à regrouper pour ce client.</template>
        <Column selection-mode="multiple" style="width: 3rem" />
        <Column field="number" header="Devis" style="width: 9rem" />
        <Column header="Objet">
          <template #body="{ data }">
            {{ data.title }}
            <div v-if="data.project" class="muted small">{{ data.project.name }}</div>
          </template>
        </Column>
        <Column header="Date" style="width: 7rem">
          <template #body="{ data }">{{ formatDate(data.issued_at) }}</template>
        </Column>
        <Column v-if="props.showPrices" header="Total" style="width: 9rem" class="num">
          <template #body="{ data }">{{ money(data.total) }}</template>
        </Column>
      </DataTable>
      <template #footer>
        <Button label="Annuler" severity="secondary" text @click="addOpen = false" />
        <Button :label="selected.length ? `Ajouter ${selected.length} devis` : 'Ajouter'" icon="pi pi-check" :disabled="!selected.length" @click="add" />
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
.intro {
  margin: 0 0 0.75rem;
  font-size: 0.9rem;
}
.foot {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-top: 0.75rem;
}
.grow {
  flex: 1;
}
.small {
  font-size: 0.8rem;
}
.hint {
  margin-bottom: 0.75rem;
}
.search {
  width: 100%;
  margin-bottom: 0.5rem;
}
:deep(.num) {
  text-align: right;
}
</style>
