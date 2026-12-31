<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import InputText from 'primevue/inputtext'
import Checkbox from 'primevue/checkbox'
import Button from 'primevue/button'
import Message from 'primevue/message'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import DatePicker from 'primevue/datepicker'
import { formatMoney } from '@dash4/shared'
import type { Currency, Invoice, InvoiceStatement } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { formatDate, fromApiDate, toApiDate } from '@/utils/projects'
import ClientPicker, { type ClientOption } from '@/components/ClientPicker.vue'
import FormDialog from '@/components/FormDialog.vue'
import MarkdownEditor from '@/components/MarkdownEditor.vue'

/** Grouper des factures déjà émises d'un client dans un relevé : elles gardent leur numéro et leurs paiements. Avec `statement` : modifier ce relevé, ou seulement lui ajouter des factures (`addOnly`). */
const props = defineProps<{ client?: ClientOption | null; statement?: InvoiceStatement; addOnly?: boolean; currency: Currency }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ created: [statement: InvoiceStatement]; updated: [statement: InvoiceStatement] }>()

const client = ref<ClientOption | null>(null)
const clientId = computed(() => (client.value && typeof client.value === 'object' ? client.value.id : null))
const invoices = ref<Invoice[]>([])
const more = ref(false)
const selected = ref<Invoice[]>([])
const title = ref('')
const issuedAt = ref<Date | null>(null)
const notes = ref('')
const deductDeposits = ref(true)
const loading = ref(false)
const saving = ref(false)
const error = ref<string | null>(null)
const remaining = computed(() => selected.value.reduce((sum, i) => sum + (i.status.value === 'cancelled' ? 0 : i.remaining_amount), 0))
/** Factures déjà dans le relevé : elles peuvent y rester, même soldées ou annulées. */
const current = computed(() => props.statement?.invoices ?? [])
const added = computed(() => selected.value.filter((i) => !current.value.some((c) => c.id === i.id)))
const removed = computed(() => props.addOnly ? [] : current.value.filter((c) => !selected.value.some((i) => i.id === c.id)))
const header = computed(() => {
  if (!props.statement) return 'Grouper des factures émises'
  return props.addOnly ? `Ajouter des factures au relevé ${props.statement.number}` : `Modifier le relevé ${props.statement.number}`
})
const valid = computed(() => props.addOnly ? added.value.length > 0 : selected.value.length >= 2 && (!props.statement || (!!title.value.trim() && !!issuedAt.value)))
const money = (v: number) => formatMoney(v, props.currency)

watch(visible, (open) => {
  if (!open) return
  client.value = props.statement?.client ?? props.client ?? null
  title.value = props.statement?.title ?? 'Relevé de factures'
  issuedAt.value = fromApiDate(props.statement?.issued_at ?? null)
  notes.value = props.statement?.notes ?? ''
  deductDeposits.value = true
  void load()
})
watch(clientId, () => {
  if (visible.value) void load()
})

let seq = 0
async function load(): Promise<void> {
  const call = ++seq
  const kept = props.addOnly ? [] : current.value
  invoices.value = [...kept]
  selected.value = [...kept]
  more.value = false
  error.value = null
  loading.value = false
  if (!clientId.value) return
  loading.value = true
  try {
    const result = await api.invoices.list({ client_id: clientId.value, unpaid: true, per_page: 100 })
    if (call === seq) {
      invoices.value = [...kept, ...result.data.filter((i) => !current.value.some((c) => c.id === i.id))]
      more.value = result.meta.total > result.data.length
    }
  } catch (e) {
    if (call === seq) error.value = apiErrorMessage(e)
  }
  if (call === seq) loading.value = false
}

async function save(): Promise<void> {
  if (!valid.value) return
  error.value = null
  saving.value = true
  try {
    const invoice_ids = selected.value.map((i) => i.id)
    if (props.statement) {
      const ids = props.addOnly ? [...current.value.map((i) => i.id), ...invoice_ids] : invoice_ids
      const updated = await api.invoiceStatements.update(props.statement.id, {
        ...(props.addOnly ? {} : { title: title.value.trim(), issued_at: toApiDate(issuedAt.value) ?? undefined, notes: notes.value.trim() || null }),
        ...(added.value.length || removed.value.length ? { invoice_ids: ids, deduct_deposits: deductDeposits.value } : {}),
      })
      visible.value = false
      emit('updated', updated)
      return
    }
    const statement = await api.invoiceStatements.create({
      invoice_ids,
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
  <FormDialog v-model:visible="visible" :header="header" modal :style="{ width: '760px' }" :breakpoints="{ '800px': '95vw' }">
    <form id="invoice-statement" class="form-grid" @submit.prevent="save">
      <Message v-if="error" class="form-field--full" severity="error" :closable="false">{{ error }}</Message>
      <Message v-if="props.statement?.emails?.length" class="form-field--full" severity="warn" :closable="false">
        Ce relevé a déjà été envoyé au client : renvoyez-le après l'avoir modifié.
      </Message>
      <p v-if="props.statement" class="form-field--full muted small">
        <template v-if="props.addOnly">Factures émises et non soldées du client, pas encore dans ce relevé.</template>
        <template v-else>Cochez les factures à garder ou à ajouter. Une facture retirée garde ses paiements et les acomptes déjà déduits.</template>
      </p>
      <p v-else class="form-field--full muted small">
        Un relevé réunit des factures émises et non soldées d'un client dans un seul document. Chaque facture garde son numéro ; rien n'est compté deux fois.
      </p>
      <div v-if="!props.client && !props.statement" class="form-field form-field--full">
        <label for="st-client">Client</label>
        <ClientPicker v-model="client" input-id="st-client" />
      </div>
      <div v-if="!props.addOnly" class="form-field form-field--full">
        <label for="st-title">Titre du relevé</label>
        <InputText id="st-title" v-model="title" />
      </div>
      <template v-if="props.statement && !props.addOnly">
        <div class="form-field">
          <label for="st-date">Date du relevé</label>
          <DatePicker v-model="issuedAt" input-id="st-date" date-format="dd/mm/yy" show-icon />
        </div>
        <div class="form-field form-field--full">
          <label for="st-notes">Texte (imprimé sur le relevé)</label>
          <MarkdownEditor id="st-notes" v-model="notes" rows="3" auto-resize />
        </div>
      </template>
      <div v-if="clientId" class="form-field form-field--full">
        <DataTable v-model:selection="selected" :value="invoices" :loading="loading" data-key="id" size="small" scrollable scroll-height="45vh">
          <template #empty>{{ loading ? 'Chargement…' : props.addOnly ? 'Aucune autre facture à encaisser pour ce client.' : 'Aucune facture à encaisser pour ce client.' }}</template>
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
              {{ data.status.value === 'cancelled' ? 'Annulée' : money(data.remaining_amount) }}
              <div v-if="data.status.value !== 'cancelled' && data.remaining_amount < data.total" class="muted small">sur {{ money(data.total) }}</div>
            </template>
          </Column>
        </DataTable>
        <small v-if="more" class="muted">Seules les 100 factures les plus récentes sont affichées.</small>
      </div>
      <div v-if="props.statement ? added.length : clientId" class="form-field--full check">
        <Checkbox v-model="deductDeposits" input-id="st-deposits" binary />
        <label for="st-deposits">Déduire les acomptes déjà payés sur les devis {{ props.statement ? 'des factures ajoutées' : 'de ces factures' }}</label>
      </div>
      <p v-if="selected.length" class="form-field--full small">
        {{ selected.length }} facture{{ selected.length > 1 ? 's' : '' }} · <strong>{{ money(remaining) }}</strong> à payer
        <template v-if="props.statement && !props.addOnly && added.length"> · {{ added.length }} ajoutée{{ added.length > 1 ? 's' : '' }}</template>
        <template v-if="removed.length"> · {{ removed.length }} retirée{{ removed.length > 1 ? 's' : '' }}</template>
      </p>
    </form>
    <template #footer>
      <Button label="Annuler" severity="secondary" text @click="visible = false" />
      <Button :label="props.addOnly ? 'Ajouter au relevé' : props.statement ? 'Enregistrer' : 'Créer le relevé'" icon="pi pi-check" type="submit" form="invoice-statement" :loading="saving" :disabled="!valid" />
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
