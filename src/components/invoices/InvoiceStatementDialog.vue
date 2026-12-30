<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import InputText from 'primevue/inputtext'
import Checkbox from 'primevue/checkbox'
import Button from 'primevue/button'
import Message from 'primevue/message'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import { formatMoney } from '@dash4/shared'
import type { Currency, Invoice, InvoiceStatement } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { formatDate } from '@/utils/projects'
import ClientPicker, { type ClientOption } from '@/components/ClientPicker.vue'
import FormDialog from '@/components/FormDialog.vue'

/** Grouper des factures déjà émises d'un client dans un relevé : elles gardent leur numéro et leurs paiements. */
const props = defineProps<{ client?: ClientOption | null; currency: Currency }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ created: [statement: InvoiceStatement] }>()

const client = ref<ClientOption | null>(null)
const clientId = computed(() => (client.value && typeof client.value === 'object' ? client.value.id : null))
const invoices = ref<Invoice[]>([])
const more = ref(false)
const selected = ref<Invoice[]>([])
const title = ref('')
const deductDeposits = ref(true)
const loading = ref(false)
const saving = ref(false)
const error = ref<string | null>(null)
const remaining = computed(() => selected.value.reduce((sum, i) => sum + i.remaining_amount, 0))
const money = (v: number) => formatMoney(v, props.currency)

watch(visible, (open) => {
  if (!open) return
  client.value = props.client ?? null
  title.value = 'Relevé de factures'
  deductDeposits.value = true
  void load()
})
watch(clientId, () => {
  if (visible.value) void load()
})

let seq = 0
async function load(): Promise<void> {
  const current = ++seq
  invoices.value = []
  selected.value = []
  more.value = false
  error.value = null
  loading.value = false
  if (!clientId.value) return
  loading.value = true
  try {
    const result = await api.invoices.list({ client_id: clientId.value, unpaid: true, per_page: 100 })
    if (current === seq) {
      invoices.value = result.data
      more.value = result.meta.total > result.data.length
    }
  } catch (e) {
    if (current === seq) error.value = apiErrorMessage(e)
  }
  if (current === seq) loading.value = false
}

async function save(): Promise<void> {
  if (selected.value.length < 2) return
  error.value = null
  saving.value = true
  try {
    const statement = await api.invoiceStatements.create({
      invoice_ids: selected.value.map((i) => i.id),
      title: title.value.trim() || null,
      deduct_deposits: deductDeposits.value,
      client_uuid: crypto.randomUUID(),
    })
    visible.value = false
    emit('created', statement)
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FormDialog v-model:visible="visible" header="Grouper des factures émises" modal :style="{ width: '760px' }" :breakpoints="{ '800px': '95vw' }">
    <form id="invoice-statement" class="form-grid" @submit.prevent="save">
      <Message v-if="error" class="form-field--full" severity="error" :closable="false">{{ error }}</Message>
      <p class="form-field--full muted small">
        Un relevé réunit des factures émises et non soldées d'un client dans un seul document. Chaque facture garde son numéro ; rien n'est compté deux fois.
      </p>
      <div v-if="!props.client" class="form-field form-field--full">
        <label for="st-client">Client</label>
        <ClientPicker v-model="client" input-id="st-client" />
      </div>
      <div class="form-field form-field--full">
        <label for="st-title">Titre du relevé</label>
        <InputText id="st-title" v-model="title" />
      </div>
      <div v-if="clientId" class="form-field form-field--full">
        <DataTable v-model:selection="selected" :value="invoices" :loading="loading" data-key="id" size="small" scrollable scroll-height="45vh">
          <template #empty>{{ loading ? 'Chargement…' : 'Aucune facture à encaisser pour ce client.' }}</template>
          <Column selection-mode="multiple" style="width: 3rem" />
          <Column field="number" header="Facture" style="width: 9rem" />
          <Column header="Objet">
            <template #body="{ data }">
              {{ data.title }}
              <div v-if="data.project" class="muted small">{{ data.project.name }}</div>
            </template>
          </Column>
          <Column header="Date" style="width: 7rem">
            <template #body="{ data }">{{ formatDate(data.issued_at) }}</template>
          </Column>
          <Column header="Reste à payer" style="width: 9rem" class="num">
            <template #body="{ data }">
              {{ money(data.remaining_amount) }}
              <div v-if="data.remaining_amount < data.total" class="muted small">sur {{ money(data.total) }}</div>
            </template>
          </Column>
        </DataTable>
        <small v-if="more" class="muted">Seules les 100 factures les plus récentes sont affichées.</small>
      </div>
      <div v-if="clientId" class="form-field--full check">
        <Checkbox v-model="deductDeposits" input-id="st-deposits" binary />
        <label for="st-deposits">Déduire les acomptes déjà payés sur les devis de ces factures</label>
      </div>
      <p v-if="selected.length" class="form-field--full small">
        {{ selected.length }} facture{{ selected.length > 1 ? 's' : '' }} · <strong>{{ money(remaining) }}</strong> à payer
      </p>
    </form>
    <template #footer>
      <Button label="Annuler" severity="secondary" text @click="visible = false" />
      <Button label="Créer le relevé" icon="pi pi-check" type="submit" form="invoice-statement" :loading="saving" :disabled="selected.length < 2" />
    </template>
  </FormDialog>
</template>

<style scoped>
.check {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.small {
  margin: 0;
  font-size: 0.85rem;
}

:deep(.num) {
  text-align: right;
}
</style>
