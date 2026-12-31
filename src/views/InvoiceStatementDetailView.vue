<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import SplitButton from 'primevue/splitbutton'
import Card from 'primevue/card'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import DatePicker from 'primevue/datepicker'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { formatMoney, PAYMENT_METHODS } from '@dash4/shared'
import type { Invoice, InvoiceStatement, PaymentMethod } from '@dash4/shared'
import { api } from '@/services/api'
import { useSettingsStore } from '@/stores/settings'
import { apiErrorMessage } from '@/utils/errors'
import { openFile } from '@/utils/files'
import { invoiceStatusSeverity } from '@/utils/invoices'
import { pdfName } from '@/utils/pdfNames'
import { formatDateTime } from '@/utils/clientRequests'
import { formatDate, toApiDate } from '@/utils/projects'
import AttachmentsPanel from '@/components/AttachmentsPanel.vue'
import PrintButton from '@/components/printing/PrintButton.vue'
import RowLink from '@/components/RowLink.vue'
import MarkdownView from '@/components/MarkdownView.vue'
import InvoiceStatementDialog from '@/components/invoices/InvoiceStatementDialog.vue'
import InvoiceStatementEmailDialog from '@/components/invoices/InvoiceStatementEmailDialog.vue'

/** Relevé de factures : liste, reste à payer, règlement global, PDF et envoi. */
const props = defineProps<{ id: string }>()
const router = useRouter()
const toast = useToast()
const confirm = useConfirm()
const settings = useSettingsStore()
const statement = ref<InvoiceStatement | null>(null)
const error = ref<string | null>(null)
const busy = ref(false)
const emailOpen = ref(false)
const editOpen = ref(false)
const addOpen = ref(false)
const documentsKey = ref(0)
const title = ref('')
const payment = reactive({ amount: 0, date: new Date() as Date | null, method: 'bank_transfer' as PaymentMethod, reference: '' })
const currency = computed(() => settings.currency())
const money = (v: number) => formatMoney(v, currency.value)

function set(s: InvoiceStatement): void {
  statement.value = s
  title.value = s.title
  payment.amount = s.remaining_amount
}

async function load(): Promise<void> {
  error.value = null
  statement.value = null
  try {
    set(await api.invoiceStatements.get(Number(props.id)))
  } catch (e) {
    error.value = apiErrorMessage(e)
  }
}
onMounted(() => void settings.load())
watch(() => props.id, load, { immediate: true })

async function run(action: () => Promise<void>, summary: string): Promise<void> {
  busy.value = true
  try {
    await action()
  } catch (e) {
    toast.add({ severity: 'error', summary, detail: apiErrorMessage(e), life: 6000 })
  } finally {
    busy.value = false
  }
}

function saveTitle(): void {
  const s = statement.value
  const value = title.value.trim()
  if (!s || value === s.title) return
  if (!value) {
    title.value = s.title
    return
  }
  void run(async () => set(await api.invoiceStatements.update(s.id, { title: value })), 'Titre non modifié')
}

function pay(): void {
  const s = statement.value
  if (!s || !payment.amount) return
  void run(async () => {
    set(await api.invoiceStatements.addPayment(s.id, {
      amount: payment.amount, paid_at: toApiDate(payment.date) ?? undefined, method: payment.method, reference: payment.reference.trim() || null,
    }))
    payment.reference = ''
    toast.add({ severity: 'success', summary: 'Règlement réparti sur les factures', life: 4000 })
  }, 'Règlement non enregistré')
}

const deductDeposits = () => run(async () => {
  const s = statement.value
  if (!s) return
  set(await api.invoiceStatements.deductDeposits(s.id))
  toast.add({ severity: 'success', summary: 'Acomptes déduits des factures', life: 4000 })
}, 'Acomptes non déduits')

const openPdf = (details: boolean) => run(async () => {
  const s = statement.value
  if (s) openFile(await api.invoiceStatements.pdf(s.id, details), pdfName(s.issued_at, `Relevé ${s.number}`, [s.client?.name]))
}, 'PDF indisponible')
const pdfItems = [{ label: 'La liste seule, sans le détail', icon: 'pi pi-list', command: () => void openPdf(false) }]

/** Une API plus ancienne n'envoie pas `manual_order` : elle ne sait pas ordonner. */
const canOrder = computed(() => !!statement.value?.can.update && statement.value.manual_order !== undefined)

function saveOrder(invoices: Invoice[], manual = true): void {
  const s = statement.value
  if (!s || busy.value) return
  const before = s.invoices
  // Affiché tout de suite, remis en place si l'enregistrement échoue
  s.invoices = invoices
  void run(async () => {
    try {
      set(await api.invoiceStatements.update(s.id, { invoice_ids: invoices.map((i) => i.id), manual_order: manual }))
    } catch (e) {
      s.invoices = before
      throw e
    }
  }, 'Ordre non enregistré')
}

function move(index: number, step: -1 | 1): void {
  const list = [...(statement.value?.invoices ?? [])]
  const [moved] = list.splice(index, 1)
  if (!moved) return
  list.splice(index + step, 0, moved)
  saveOrder(list)
}

function onUpdated(s: InvoiceStatement): void {
  set(s)
  toast.add({ severity: 'success', summary: 'Relevé modifié', life: 4000 })
}

function onSent(s: InvoiceStatement): void {
  set(s)
  documentsKey.value++
  toast.add({ severity: 'success', summary: 'Relevé envoyé', detail: s.emails?.[0]?.to.join(', '), life: 4000 })
}

function remove(): void {
  const s = statement.value
  if (!s) return
  confirm.require({
    header: 'Supprimer le relevé',
    message: `Supprimer le relevé ${s.number} ? Ses factures et leurs paiements ne changent pas.`,
    icon: 'pi pi-exclamation-triangle',
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: () => void run(async () => {
      await api.invoiceStatements.remove(s.id)
      await router.push({ name: 'invoice-statements' })
    }, 'Suppression impossible'),
  })
}
</script>

<template>
  <div class="page">
    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <template v-else-if="statement">
      <section class="record-hero">
        <div class="page-header">
          <div class="title">
            <h1>{{ statement.number }}</h1>
            <Tag :value="statement.remaining_amount ? 'À encaisser' : 'Soldé'" :severity="statement.remaining_amount ? 'info' : 'success'" />
            <span class="muted">
              Relevé du {{ formatDate(statement.issued_at) }} ·
              <RouterLink :to="{ name: 'client', params: { id: statement.client_id } }">{{ statement.client?.name }}</RouterLink>
            </span>
          </div>
          <div class="actions">
            <Button v-if="statement.can.update" label="Envoyer" icon="pi pi-send" @click="emailOpen = true" />
            <Button v-if="statement.can.update" label="Modifier" icon="pi pi-pencil" severity="secondary" :disabled="busy" @click="editOpen = true" />
            <SplitButton label="PDF" icon="pi pi-file-pdf" severity="secondary" :model="pdfItems" :disabled="busy" @click="openPdf(true)" />
            <PrintButton :load="() => api.invoiceStatements.pdf(statement!.id)" :file-name="`Relevé ${statement.number}.pdf`" />
            <Button v-if="statement.can.delete" icon="pi pi-trash" severity="danger" outlined aria-label="Supprimer le relevé" @click="remove" />
          </div>
        </div>
      </section>

      <Card>
        <template #title>Factures</template>
        <template #content>
          <div class="form-field title-field">
            <label for="st-name">Titre</label>
            <InputText id="st-name" v-model="title" :disabled="!statement.can.update" @change="saveTitle" />
          </div>
          <MarkdownView v-if="statement.notes" class="notes" :text="statement.notes" />
          <div v-if="canOrder" class="list-actions">
            <Button label="Ajouter des factures" icon="pi pi-plus" size="small" :disabled="busy" @click="addOpen = true" />
            <Button v-if="statement.manual_order" label="Remettre dans l'ordre des dates" icon="pi pi-sort-amount-down-alt" size="small" severity="secondary" text :disabled="busy" @click="saveOrder(statement.invoices ?? [], false)" />
            <span v-else class="muted small">Classées par date. Glissez une ligne ou utilisez les flèches pour changer l'ordre.</span>
          </div>
          <DataTable :value="statement.invoices" data-key="id" size="small" @row-reorder="(e) => saveOrder(e.value)">
            <Column v-if="canOrder" row-reorder style="width: 2.5rem" />
            <Column header="Facture" style="width: 9rem">
              <template #body="{ data }"><RowLink :to="{ name: 'invoice', params: { id: data.id } }">{{ data.number }}</RowLink></template>
            </Column>
            <Column header="Objet">
              <template #body="{ data }">{{ data.title }}<div v-if="data.project" class="muted small">{{ data.project.name }}</div></template>
            </Column>
            <Column header="Échéance" style="width: 7rem"><template #body="{ data }">{{ formatDate(data.due_at) }}</template></Column>
            <Column header="Statut" style="width: 9rem">
              <template #body="{ data }"><Tag :value="data.status.label" :severity="invoiceStatusSeverity(data.status.value)" /></template>
            </Column>
            <Column header="Total" style="width: 9rem" class="num"><template #body="{ data }">{{ money(data.total) }}</template></Column>
            <Column v-if="statement.deposits_amount" header="Acompte déduit" style="width: 9rem" class="num">
              <template #body="{ data }">{{ data.deposits_amount ? `− ${money(data.deposits_amount)}` : '—' }}</template>
            </Column>
            <Column header="Reste à payer" style="width: 9rem" class="num">
              <template #body="{ data }">{{ data.status.value === 'cancelled' ? '—' : money(data.remaining_amount) }}</template>
            </Column>
            <Column v-if="canOrder" style="width: 6rem" class="num">
              <template #body="{ data, index }">
                <Button icon="pi pi-angle-up" text rounded size="small" :disabled="busy || index === 0" :aria-label="`Monter ${data.number}`" @click="move(index, -1)" />
                <Button icon="pi pi-angle-down" text rounded size="small" :disabled="busy || index === (statement.invoices?.length ?? 0) - 1" :aria-label="`Descendre ${data.number}`" @click="move(index, 1)" />
              </template>
            </Column>
          </DataTable>
          <Message v-if="statement.deductible_deposits" severity="warn" :closable="false" class="deposits">
            <div class="deposits-row">
              <span>Acomptes déjà payés sur les devis, pas encore déduits : <strong>{{ money(statement.deductible_deposits) }}</strong></span>
              <Button v-if="statement.can.update" label="Déduire des factures" size="small" :disabled="busy" @click="deductDeposits" />
            </div>
          </Message>
          <p class="totals">
            Total {{ money(statement.total) }}<template v-if="statement.credited_amount"> · avoirs {{ money(statement.credited_amount) }}</template>
            <template v-if="statement.deposits_amount"> · acomptes déduits {{ money(statement.deposits_amount) }}</template>
            · réglé {{ money(statement.paid_amount - (statement.deposits_amount ?? 0)) }} · <strong>reste à payer {{ money(statement.remaining_amount) }}</strong>
          </p>
        </template>
      </Card>

      <Card v-if="statement.can.update && statement.remaining_amount > 0">
        <template #title>Enregistrer un règlement</template>
        <template #content>
          <p class="muted small">Le montant est réparti sur les factures, de la plus ancienne à la plus récente. Pour corriger, retirez le paiement sur la facture concernée.</p>
          <form class="pay" @submit.prevent="pay">
            <InputNumber v-model="payment.amount" :min="1" :max="statement.remaining_amount" :suffix="currency === 'XOF' ? ' F CFA' : ` ${currency}`" aria-label="Montant" />
            <DatePicker v-model="payment.date" date-format="dd/mm/yy" aria-label="Date" />
            <Select v-model="payment.method" :options="PAYMENT_METHODS" option-label="label" option-value="value" aria-label="Mode de paiement" />
            <InputText v-model="payment.reference" placeholder="Référence (n° de chèque, de transaction…)" aria-label="Référence" />
            <Button type="submit" label="Enregistrer le règlement" icon="pi pi-plus" size="small" :disabled="busy || !payment.amount" />
          </form>
        </template>
      </Card>

      <Card>
        <template #title>Documents</template>
        <template #content>
          <AttachmentsPanel :key="documentsKey" kind="documents" type="invoice-statements" :id="statement.id" :can-add="statement.can.update" :can-manage="statement.can.delete" />
        </template>
      </Card>

      <Card>
        <template #title>Envois</template>
        <template #content>
          <p v-if="!statement.emails?.length" class="muted">Ce relevé n'a pas encore été envoyé par e-mail.</p>
          <p v-for="m in statement.emails" :key="m.id" class="small">
            {{ formatDateTime(m.sent_at) }} · {{ m.to.join(', ') }} · {{ m.attachments.join(', ') }}<span v-if="m.sender" class="muted"> · {{ m.sender.full_name }}</span>
          </p>
        </template>
      </Card>

      <InvoiceStatementDialog v-model:visible="editOpen" :statement="statement" :currency="currency" @updated="onUpdated" />
      <InvoiceStatementDialog v-model:visible="addOpen" :statement="statement" add-only :currency="currency" @updated="onUpdated" />
      <InvoiceStatementEmailDialog v-model:visible="emailOpen" :statement="statement" @sent="onSent" />
    </template>
    <p v-else class="muted">Chargement…</p>
  </div>
</template>

<style scoped>
.deposits {
  margin-top: 1rem;
}

.deposits-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
}

.title-field {
  max-width: 32rem;
  margin-bottom: 1rem;
}

.list-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
  margin-bottom: 0.75rem;
}

.notes {
  margin-bottom: 1rem;
}

.pay {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.small {
  font-size: 0.85rem;
}

.totals {
  margin: 1rem 0 0;
  text-align: right;
}

:deep(.num) {
  text-align: right;
  white-space: nowrap;
}
</style>
