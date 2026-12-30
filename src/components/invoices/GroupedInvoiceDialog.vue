<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import InputText from 'primevue/inputtext'
import Button from 'primevue/button'
import Message from 'primevue/message'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import { formatMoney } from '@dash4/shared'
import type { Currency, GroupableQuote, Invoice } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { formatDate } from '@/utils/projects'
import { groupCandidates } from '@/utils/groupedQuotes'
import { groupedInvoiceError, remainingTotal } from '@/utils/invoices'
import ClientPicker, { type ClientOption } from '@/components/ClientPicker.vue'
import FormDialog from '@/components/FormDialog.vue'

/** Facture groupée : plusieurs devis acceptés d'un client dans une seule facture, une ligne par devis à son reste à facturer. */
const props = defineProps<{ client?: ClientOption | null; currency: Currency }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ created: [invoice: Invoice] }>()

const client = ref<ClientOption | null>(null)
const clientId = computed(() => (client.value && typeof client.value === 'object' ? client.value.id : null))
const quotes = ref<GroupableQuote[]>([])
const selected = ref<GroupableQuote[]>([])
const search = ref('')
const title = ref('')
const loading = ref(false)
const saving = ref(false)
const error = ref<string | null>(null)
const shown = computed(() => groupCandidates(quotes.value, [], search.value))
const problem = computed(() => (selected.value.length > 1 ? groupedInvoiceError(selected.value) : null))
const deposits = computed(() => selected.value.reduce((sum, q) => sum + (q.deposits_paid ?? 0), 0))
const money = (v: number) => formatMoney(v, props.currency)

watch(visible, (open) => {
  if (!open) return
  client.value = props.client ?? null
  title.value = 'Facture groupée'
  void load()
})
watch(clientId, () => {
  if (visible.value) void load()
})

let seq = 0
async function load(): Promise<void> {
  const current = ++seq
  quotes.value = []
  selected.value = []
  search.value = ''
  error.value = null
  loading.value = false
  if (!clientId.value) return
  loading.value = true
  try {
    const list = await api.invoices.groupableQuotes(clientId.value)
    if (current === seq) quotes.value = list
  } catch (e) {
    if (current === seq) error.value = apiErrorMessage(e)
  }
  if (current === seq) loading.value = false
}

async function save(): Promise<void> {
  error.value = groupedInvoiceError(selected.value)
  if (error.value) return
  saving.value = true
  try {
    // Dans l'ordre de la liste (du plus ancien au plus récent), pas dans celui des clics
    const ids = new Set(selected.value.map((q) => q.id))
    const invoice = await api.invoices.create({
      quote_ids: quotes.value.filter((q) => ids.has(q.id)).map((q) => q.id),
      title: title.value.trim() || null,
      client_uuid: crypto.randomUUID(),
    })
    visible.value = false
    emit('created', invoice)
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FormDialog v-model:visible="visible" header="Nouvelle facture groupée" modal :style="{ width: '760px' }" :breakpoints="{ '800px': '95vw' }">
    <form id="grouped-invoice" class="form-grid" @submit.prevent="save">
      <Message v-if="error" class="form-field--full" severity="error" :closable="false">{{ error }}</Message>
      <p class="form-field--full muted small">
        Une seule facture pour plusieurs devis acceptés d'un client : une ligne par devis, à son reste à facturer hors taxes, puis le détail de chaque devis dans le PDF.
      </p>
      <div v-if="!props.client" class="form-field form-field--full">
        <label for="gi-client">Client</label>
        <ClientPicker v-model="client" input-id="gi-client" />
      </div>
      <div class="form-field form-field--full">
        <label for="gi-title">Titre de la facture</label>
        <InputText id="gi-title" v-model="title" />
      </div>
      <div v-if="clientId" class="form-field form-field--full">
        <InputText v-if="quotes.length > 8" v-model="search" placeholder="Numéro, objet, projet…" aria-label="Rechercher un devis" />
        <DataTable v-model:selection="selected" :value="shown" :loading="loading" data-key="id" size="small" scrollable scroll-height="45vh">
          <template #empty>{{ loading ? 'Chargement…' : 'Aucun devis accepté à facturer pour ce client.' }}</template>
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
          <Column header="Taxe" style="width: 6rem">
            <template #body="{ data }">{{ data.tax_mode.label }}</template>
          </Column>
          <Column header="À facturer HT" style="width: 9rem" class="num">
            <template #body="{ data }">
              {{ money(data.remaining_to_invoice) }}
              <div v-if="data.invoiced_net > 0" class="muted small">sur {{ money(data.net_amount) }}</div>
              <div v-if="data.deposits_paid" class="muted small">acompte payé {{ money(data.deposits_paid) }}</div>
            </template>
          </Column>
        </DataTable>
      </div>
      <Message v-if="problem" class="form-field--full" severity="warn" :closable="false">{{ problem }}</Message>
      <p v-if="selected.length" class="form-field--full small">
        {{ selected.length }} devis · <strong>{{ money(remainingTotal(selected)) }}</strong> hors taxes. La facture est créée en brouillon.
        <template v-if="deposits"><br>Acomptes déjà payés : <strong>{{ money(deposits) }}</strong>, déduits du reste à payer à l'émission.</template>
      </p>
    </form>
    <template #footer>
      <Button label="Annuler" severity="secondary" text @click="visible = false" />
      <Button label="Créer le brouillon" icon="pi pi-check" type="submit" form="grouped-invoice" :loading="saving" :disabled="selected.length < 2 || !!problem" />
    </template>
  </FormDialog>
</template>

<style scoped>
.small {
  margin: 0;
  font-size: 0.85rem;
}

:deep(.num) {
  text-align: right;
}
</style>
