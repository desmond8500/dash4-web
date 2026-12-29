<script setup lang="ts">
import FormDialog from '@/components/FormDialog.vue'
import { openFile } from '@/utils/files'
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import Card from 'primevue/card'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import MarkdownEditor from '@/components/MarkdownEditor.vue'
import Select from 'primevue/select'
import DatePicker from 'primevue/datepicker'
import Checkbox from 'primevue/checkbox'
import Dialog from 'primevue/dialog'
import Tabs from 'primevue/tabs'
import TabList from 'primevue/tablist'
import Tab from 'primevue/tab'
import TabPanels from 'primevue/tabpanels'
import TabPanel from 'primevue/tabpanel'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import { ApiError, formatMoney, PAYMENT_METHODS } from '@dash4/shared'
import type { Article, PaymentMethod, Purchase, PurchaseEmailDocument, PurchaseLine, PurchaseLinePayload } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import AttachmentsPanel from '@/components/AttachmentsPanel.vue'
import CommentsPanel from '@/components/CommentsPanel.vue'
import ArticlePicker from '@/components/stock/ArticlePicker.vue'
import PurchaseMergeDialog from '@/components/stock/PurchaseMergeDialog.vue'
import PurchaseEmailDialog from '@/components/stock/PurchaseEmailDialog.vue'
import { formatDate, fromApiDate, toApiDate } from '@/utils/projects'
import { formatDateTime } from '@/utils/clientRequests'
import { formatQty, isPayable, paymentStatusSeverity, purchaseStatusSeverity, receivedProgress, receptionDraft, receptionPayload } from '@/utils/stock'

const props = defineProps<{ id: string }>()
const auth = useAuthStore()
const toast = useToast()
const confirm = useConfirm()
const router = useRouter()

const purchase = ref<Purchase | null>(null)
const commentsCount = ref(0)
const loading = ref(true)
const notFound = ref(false)
const busy = ref(false)
const route = useRoute()
const tab = ref(route.query.onglet === 'commentaires' ? 'comments' : route.query.onglet === 'paiements' ? 'payments' : 'receptions')
const showCosts = computed(() => auth.can('costs.view'))
const editable = computed(() => !!purchase.value?.can.edit)
const isPriceRequest = computed(() => purchase.value?.status.value === 'price_request')
const progress = computed(() => (purchase.value ? receivedProgress(purchase.value) : null))
const money = (v: number | undefined) => (v === undefined ? '' : formatMoney(v))

const header = reactive({ title: '', expected: null as Date | null, tax_mode: 'none' as 'vat' | 'none', notes: '' })
function setPurchase(p: Purchase): void {
  purchase.value = p
  Object.assign(header, { title: p.title ?? '', expected: fromApiDate(p.expected_at), tax_mode: p.tax_mode.value === 'vat' ? 'vat' : 'none', notes: p.notes ?? '' })
}

async function load(): Promise<void> {
  loading.value = true
  notFound.value = false
  try {
    setPurchase(await api.purchases.get(Number(props.id)))
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 403)) notFound.value = true
    else toast.add({ severity: 'error', summary: 'Chargement impossible', detail: (e as Error).message, life: 5000 })
  } finally {
    loading.value = false
  }
}
watch(() => props.id, load, { immediate: true })

// Fusion : autres brouillons du même fournisseur (?fusion=1 ouvre la fenêtre, depuis la liste des achats)
const mergeOpen = ref(false)
const siblings = ref(0)
watch(
  () => [purchase.value?.id, purchase.value?.provider_id, purchase.value?.can.edit] as const,
  async ([pid, providerId, canEdit]) => {
    siblings.value = 0
    if (!pid || !providerId || !canEdit) return
    try {
      const list = await api.purchases.list({ status: 'draft', provider_id: providerId, per_page: 100 })
      siblings.value = list.data.filter((p) => p.id !== pid && p.can.edit).length
      if (siblings.value && route.query.fusion) {
        mergeOpen.value = true
        void router.replace({ query: { ...route.query, fusion: undefined } })
      }
    } catch {
      siblings.value = 0
    }
  },
)
function onMerged(p: Purchase): void {
  setPurchase(p)
  siblings.value = 0
}

const errorDetail = (e: unknown) => (e instanceof ApiError ? (Object.values(e.errors)[0]?.[0] ?? e.message) : (e as Error).message)
async function run(action: () => Promise<Purchase>, failure = 'Modification impossible'): Promise<boolean> {
  busy.value = true
  try {
    setPurchase(await action())
    return true
  } catch (e) {
    toast.add({ severity: 'error', summary: failure, detail: errorDetail(e), life: 5000 })
    if (purchase.value) setPurchase(purchase.value)
    return false
  } finally {
    busy.value = false
  }
}
const id = () => purchase.value!.id

function saveHeader(field: 'title' | 'expected' | 'tax_mode' | 'notes'): void {
  if (!purchase.value?.can.update) return
  const payload =
    field === 'expected'
      ? { expected_at: toApiDate(header.expected) }
      : field === 'tax_mode'
        ? { tax_mode: header.tax_mode }
        : { [field]: header[field].trim() || null }
  void run(() => api.purchases.update(id(), payload))
}

// Lignes
const newLine = reactive({ designation: '', quantity: 1 as number | null, unit_cost: 0 as number | null })
function addFromArticle(article: Article): void {
  void run(() => api.purchases.addLine(id(), { article_id: article.id, quantity: newLine.quantity ?? 1 }))
}
function addFree(): void {
  if (!newLine.designation.trim()) return
  const payload: PurchaseLinePayload = {
    designation: newLine.designation.trim(),
    quantity: newLine.quantity ?? 1,
    ...(showCosts.value ? { unit_cost: newLine.unit_cost ?? 0 } : {}),
  }
  void run(() => api.purchases.addLine(id(), payload)).then((ok) => ok && Object.assign(newLine, { designation: '', quantity: 1, unit_cost: 0 }))
}
function updateLine(line: PurchaseLine, field: 'quantity' | 'unit_cost' | 'designation', value: number | string | null): void {
  if (value === null || value === '' || value === line[field]) return
  void run(() => api.purchases.updateLine(line.id, { [field]: value }))
}

// Commande, annulation, suppression
const orderOpen = ref(false)
const orderForm = reactive({ ordered: new Date() as Date | null, expected: null as Date | null })
function openOrder(): void {
  orderForm.ordered = new Date()
  orderForm.expected = header.expected
  orderOpen.value = true
}
async function order(): Promise<void> {
  const ok = await run(() => api.purchases.order(id(), { ordered_at: toApiDate(orderForm.ordered) ?? undefined, expected_at: toApiDate(orderForm.expected) }), 'Commande impossible')
  if (ok) orderOpen.value = false
}
function cancel(): void {
  confirm.require({
    header: "Annuler l'achat",
    message: `Annuler la commande ${purchase.value?.number} ?`,
    acceptProps: { label: "Annuler l'achat", severity: 'danger' },
    rejectProps: { label: 'Retour', severity: 'secondary', text: true },
    accept: () => run(() => api.purchases.cancel(id()), 'Annulation impossible'),
  })
}
function remove(): void {
  confirm.require({
    header: 'Supprimer le brouillon',
    message: `Supprimer le brouillon ${purchase.value?.number} ?`,
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: async () => {
      await api.purchases.remove(id())
      void router.push({ name: 'purchases' })
    },
  })
}
async function openPdf(document: PurchaseEmailDocument = 'purchase_order'): Promise<void> {
  busy.value = true
  try {
    openFile(await api.purchases.pdf(id(), document))
  } catch (e) {
    toast.add({ severity: 'error', summary: 'PDF impossible', detail: (e as Error).message, life: 5000 })
  } finally {
    busy.value = false
  }
}

// Demande de prix : le brouillon reçoit un numéro DP-…, son PDF sans prix part chez le fournisseur
function requestPrices(): void {
  confirm.require({
    header: 'Demander les prix',
    message: `${purchase.value?.number} devient une demande de prix : vous l'envoyez au fournisseur (PDF sans prix), puis vous saisissez les prix reçus et passez la commande.`,
    acceptProps: { label: 'Demander les prix', icon: 'pi pi-question-circle' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: async () => {
      if (await run(() => api.purchases.priceRequest(id()), 'Demande de prix impossible')) openEmail('price_request')
    },
  })
}

// E-mail au fournisseur
const emailOpen = ref(false)
const emailDocument = ref<PurchaseEmailDocument>('purchase_order')
function openEmail(document: PurchaseEmailDocument): void {
  emailDocument.value = document
  emailOpen.value = true
}
// Fichiers gardés à l'envoi d'un e-mail : l'onglet Documents se recharge
const documentsKey = ref(0)

function onSent(p: Purchase): void {
  setPurchase(p)
  documentsKey.value++
  emailOpen.value = false
  tab.value = 'emails'
  toast.add({ severity: 'success', summary: 'E-mail envoyé', detail: p.provider?.name, life: 3000 })
}

// Paiements au fournisseur
const payment = reactive({ amount: 0, date: new Date() as Date | null, method: 'bank_transfer' as PaymentMethod, reference: '' })
watch(
  () => purchase.value?.remaining_amount,
  (remaining) => (payment.amount = remaining ?? 0),
  { immediate: true },
)
const canAddPayment = computed(() => !!purchase.value?.can.pay && (purchase.value.remaining_amount ?? 0) > 0)
function addPayment(): void {
  if (!payment.amount) return
  void run(
    () =>
      api.purchases.addPayment(id(), {
        amount: payment.amount,
        paid_at: toApiDate(payment.date) ?? undefined,
        method: payment.method,
        reference: payment.reference.trim() || null,
      }),
    'Paiement refusé',
  ).then((ok) => {
    if (ok) {
      payment.reference = ''
      toast.add({ severity: 'success', summary: 'Paiement enregistré', detail: purchase.value?.payment_status?.label, life: 3000 })
    }
  })
}
function removePayment(paymentId: number): void {
  confirm.require({
    header: 'Retirer le paiement',
    message: 'Retirer ce paiement ? Le reste à payer et le bilan seront recalculés.',
    acceptProps: { label: 'Retirer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: () => run(() => api.purchases.removePayment(paymentId), 'Suppression impossible'),
  })
}

// Réception
const receiveOpen = ref(false)
const reception = reactive({ quantities: {} as Record<number, number | null>, date: new Date() as Date | null, note: '', updateCosts: true })
function openReceive(): void {
  reception.quantities = receptionDraft(purchase.value?.lines ?? [])
  reception.date = new Date()
  reception.note = ''
  reception.updateCosts = true
  receiveOpen.value = true
}
async function receive(): Promise<void> {
  const lines = receptionPayload(reception.quantities)
  if (!lines.length) return
  const ok = await run(
    () => api.purchases.receive(id(), { lines, received_at: toApiDate(reception.date) ?? undefined, note: reception.note.trim() || null, update_costs: reception.updateCosts }),
    'Réception refusée',
  )
  if (ok) {
    receiveOpen.value = false
    tab.value = 'receptions'
    toast.add({ severity: 'success', summary: 'Réception enregistrée', detail: `${purchase.value?.status.label} — le stock est à jour.`, life: 4000 })
  }
}
</script>

<template>
  <div class="page">
    <div v-if="loading && !purchase" class="center"><ProgressSpinner /></div>
    <div v-else-if="notFound" class="center">
      <p>Cet achat n'existe pas, a été supprimé, ou ne fait pas partie de vos achats.</p>
      <RouterLink :to="{ name: 'purchases' }">Retour aux achats</RouterLink>
    </div>

    <template v-else-if="purchase">
      <section class="record-hero">

      <div class="page-header">
        <div class="title">
          <h1>{{ purchase.number }}</h1>
          <Tag :value="purchase.status.label" :severity="purchaseStatusSeverity(purchase.status.value)" />
          <Tag v-if="purchase.price_request_number" :value="purchase.price_request_number" severity="secondary" icon="pi pi-question-circle" title="Demande de prix" />
          <Tag v-if="purchase.payment_status && isPayable(purchase.status.value)" :value="purchase.payment_status.label" :severity="paymentStatusSeverity(purchase.payment_status.value)" icon="pi pi-wallet" />
          <Tag v-if="purchase.is_late" value="En retard" severity="danger" icon="pi pi-clock" />
          <span class="muted">
            <RouterLink v-if="purchase.provider" :to="{ name: 'provider', params: { id: purchase.provider.id } }">{{ purchase.provider.name }}</RouterLink>
            <template v-if="purchase.project"> · <RouterLink :to="{ name: 'project', params: { id: purchase.project.id } }">{{ purchase.project.name }}</RouterLink></template>
            <template v-for="q in purchase.quotes ?? []" :key="q.id"> · <RouterLink :to="{ name: 'quote', params: { id: q.id } }" :title="q.title">Devis {{ q.number }}</RouterLink></template>
          </span>
        </div>
        <div class="actions">
          <Button
            v-if="editable && siblings"
            :label="`Fusionner (${siblings})`"
            icon="pi pi-objects-column"
            severity="secondary"
            outlined
            :title="`${siblings} autre${siblings > 1 ? 's' : ''} brouillon${siblings > 1 ? 's' : ''} chez ${purchase.provider?.name ?? 'ce fournisseur'}`"
            @click="mergeOpen = true"
          />
          <Button v-if="purchase.can.price_request" label="Demander les prix" icon="pi pi-question-circle" severity="secondary" :disabled="busy || !purchase.lines?.length" @click="requestPrices" />
          <Button v-if="editable && purchase.can.order" label="Commander" icon="pi pi-send" :disabled="busy || !purchase.lines?.length" @click="openOrder" />
          <Button v-if="purchase.can.receive" label="Réceptionner" icon="pi pi-download" severity="success" @click="openReceive" />
          <Button v-if="purchase.price_request_number" label="Demande de prix" icon="pi pi-file-pdf" severity="secondary" :loading="busy" @click="openPdf('price_request')" />
          <Button v-if="isPriceRequest && purchase.can.order" label="Envoyer" icon="pi pi-envelope" severity="secondary" outlined title="Envoyer la demande de prix au fournisseur" @click="openEmail('price_request')" />
          <Button v-if="showCosts" label="Bon de commande" icon="pi pi-file-pdf" severity="secondary" :loading="busy" @click="openPdf()" />
          <Button
            v-if="showCosts && purchase.can.order && isPayable(purchase.status.value)"
            label="Envoyer"
            icon="pi pi-envelope"
            severity="secondary"
            outlined
            title="Envoyer le bon de commande au fournisseur"
            @click="openEmail('purchase_order')"
          />
          <Button
            v-if="purchase.can.order && ['draft', 'price_request', 'ordered'].includes(purchase.status.value)"
            label="Annuler"
            icon="pi pi-ban"
            severity="secondary"
            outlined
            @click="cancel"
          />
          <Button v-if="purchase.can.delete" icon="pi pi-trash" severity="danger" outlined aria-label="Supprimer" @click="remove" />
        </div>
      </div>
      </section>

      <Message v-if="editable && !purchase.can.order" severity="info" :closable="false">
        Brouillon : ajoutez les lignes et les quantités ; le comptable complète les prix et passe la commande.
      </Message>
      <Message v-if="isPriceRequest && purchase.can.order" severity="info" :closable="false">
        Demande de prix {{ purchase.price_request_number }} : envoyez-la au fournisseur, saisissez les prix reçus dans les lignes, puis passez la commande.
      </Message>

      <div class="layout">
        <div class="main">
          <Card>
            <template #content>
              <div class="form-grid">
                <div class="form-field form-field--full">
                  <label for="pu-title">Objet</label>
                  <InputText id="pu-title" v-model="header.title" :disabled="!editable" @change="saveHeader('title')" />
                </div>
              </div>

              <div class="lines-scroll">
              <table class="list lines">
                <thead>
                  <tr>
                    <th>Désignation</th>
                    <th class="qty">Commandé</th>
                    <th v-if="!editable" class="qty">Reçu</th>
                    <template v-if="showCosts"><th class="num">Prix d'achat</th><th class="num">Montant</th></template>
                    <th v-if="editable" />
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="line in purchase.lines" :key="line.id">
                    <td>
                      <InputText v-if="editable && !line.article_id" :model-value="line.designation" fluid @change="updateLine(line, 'designation', ($event.target as HTMLInputElement).value.trim())" />
                      <template v-else>
                        <RouterLink v-if="line.article" :to="{ name: 'article', params: { id: line.article.id } }">{{ line.designation }}</RouterLink>
                        <template v-else>{{ line.designation }}</template>
                      </template>
                      <div v-if="line.article" class="muted small">En stock : {{ formatQty(line.article.quantity) }} {{ line.unit ?? '' }}</div>
                      <div v-else class="muted small">Ligne libre (n'entre pas en stock)</div>
                    </td>
                    <td class="qty">
                      <InputNumber v-if="editable" :model-value="line.quantity" :min="0.01" :max-fraction-digits="2" input-class="qty-input" @update:model-value="(v) => updateLine(line, 'quantity', v)" />
                      <template v-else>{{ formatQty(line.quantity) }} {{ line.unit ?? '' }}</template>
                    </td>
                    <td v-if="!editable" class="qty" :class="{ done: line.remaining_quantity <= 0 }">{{ formatQty(line.received_quantity) }}</td>
                    <template v-if="showCosts">
                      <td class="num">
                        <InputNumber v-if="editable" :model-value="line.unit_cost" :min="0" :max-fraction-digits="2" input-class="price-input" @update:model-value="(v) => updateLine(line, 'unit_cost', v)" />
                        <template v-else>{{ money(line.unit_cost) }}</template>
                      </td>
                      <td class="num">{{ money(line.line_total) }}</td>
                    </template>
                    <td v-if="editable"><Button icon="pi pi-trash" size="small" text rounded severity="danger" aria-label="Supprimer la ligne" @click="run(() => api.purchases.removeLine(line.id))" /></td>
                  </tr>
                  <tr v-if="!purchase.lines?.length"><td colspan="6" class="muted">Aucune ligne.</td></tr>
                </tbody>
              </table>
              </div>

              <div v-if="editable" class="new-lines">
                <div class="row">
                  <InputNumber v-model="newLine.quantity" :min="0.01" :max-fraction-digits="2" placeholder="Qté" input-class="qty-input" />
                  <div class="grow"><ArticlePicker placeholder="Ajouter un article du stock" @select="addFromArticle" /></div>
                </div>
                <form class="row" @submit.prevent="addFree">
                  <InputText v-model="newLine.designation" placeholder="… ou une ligne libre (transport, frais…)" class="grow" />
                  <InputNumber v-if="showCosts" v-model="newLine.unit_cost" :min="0" placeholder="Prix" input-class="price-input" />
                  <Button type="submit" icon="pi pi-plus" label="Ajouter" size="small" :disabled="!newLine.designation.trim()" />
                </form>
                <small class="muted">La quantité saisie à gauche vaut pour la prochaine ligne ajoutée.</small>
              </div>
            </template>
          </Card>

          <Tabs v-model:value="tab">
            <TabList>
              <Tab value="receptions">Réceptions <span v-if="purchase.receptions?.length" class="count">{{ purchase.receptions.length }}</span></Tab>
              <Tab v-if="showCosts" value="payments">Paiements <span v-if="purchase.payments?.length" class="count">{{ purchase.payments.length }}</span></Tab>
              <Tab value="emails">Envois <span v-if="purchase.emails?.length" class="count">{{ purchase.emails.length }}</span></Tab>
              <Tab value="documents">Documents (facture fournisseur)</Tab>
              <Tab value="comments">Commentaires <span v-if="commentsCount" class="count">{{ commentsCount }}</span></Tab>
              <Tab value="notes">Notes</Tab>
            </TabList>
            <TabPanels>
              <TabPanel value="receptions">
                <div v-if="purchase.receptions?.length" class="receptions">
                  <div v-for="r in purchase.receptions" :key="r.id" class="reception">
                    <strong>{{ formatDateTime(r.received_at) }}</strong>
                    <span class="muted"> · {{ r.receiver?.full_name ?? '—' }}</span>
                    <ul>
                      <li v-for="l in r.lines" :key="l.purchase_line_id">{{ formatQty(l.quantity) }} × {{ l.designation }}</li>
                    </ul>
                    <p v-if="r.note" class="muted small">{{ r.note }}</p>
                  </div>
                </div>
                <p v-else class="muted">Rien de reçu pour le moment.</p>
              </TabPanel>
              <TabPanel v-if="showCosts" value="payments">
                <div class="panel">
                  <table v-if="purchase.payments?.length" class="list">
                    <thead><tr><th>Date</th><th>Mode</th><th>Référence</th><th class="num">Montant</th><th>Par</th><th v-if="purchase.can.pay" /></tr></thead>
                    <tbody>
                      <tr v-for="p in purchase.payments" :key="p.id">
                        <td>{{ formatDate(p.paid_at) }}</td>
                        <td>{{ p.method.label }}</td>
                        <td>{{ p.reference ?? '' }}<div v-if="p.note" class="muted small">{{ p.note }}</div></td>
                        <td class="num">{{ money(p.amount) }}</td>
                        <td>{{ p.creator?.full_name ?? '—' }}</td>
                        <td v-if="purchase.can.pay">
                          <Button icon="pi pi-trash" size="small" text rounded severity="danger" aria-label="Retirer" @click="removePayment(p.id)" />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <p v-else-if="!isPayable(purchase.status.value)" class="muted">Les paiements s'enregistrent une fois l'achat commandé.</p>
                  <p v-else class="muted">Aucun paiement au fournisseur.</p>

                  <form v-if="canAddPayment" class="pay-form" @submit.prevent="addPayment">
                    <InputNumber v-model="payment.amount" :min="1" :max="purchase.remaining_amount" suffix=" F CFA" />
                    <DatePicker v-model="payment.date" date-format="dd/mm/yy" :max-date="new Date()" />
                    <Select v-model="payment.method" :options="PAYMENT_METHODS" option-label="label" option-value="value" />
                    <InputText v-model="payment.reference" placeholder="Référence (n° de chèque, de transaction…)" />
                    <Button type="submit" label="Enregistrer le paiement" icon="pi pi-plus" size="small" :disabled="busy || !payment.amount" />
                  </form>
                </div>
              </TabPanel>
              <TabPanel value="emails">
                <div v-if="purchase.emails?.length" class="receptions">
                  <div v-for="m in purchase.emails" :key="m.id" class="reception">
                    <strong>{{ m.subject }}</strong>
                    <span class="muted"> · {{ formatDateTime(m.sent_at) }} · {{ m.sender?.full_name ?? '—' }}</span>
                    <div class="muted small">À : {{ m.to.join(', ') }}<template v-if="m.cc.length"> · Cc : {{ m.cc.join(', ') }}</template></div>
                    <div v-if="m.attachments.length" class="muted small"><i class="pi pi-paperclip" aria-hidden="true" /> {{ m.attachments.join(', ') }}</div>
                  </div>
                </div>
                <p v-else class="muted">Aucun e-mail envoyé au fournisseur.</p>
              </TabPanel>
              <TabPanel value="comments"><CommentsPanel type="purchases" :id="purchase.id" @changed="commentsCount = $event" /></TabPanel>
              <TabPanel v-for="kind in (['documents', 'notes'] as const)" :key="kind" :value="kind">
                <AttachmentsPanel :key="kind === 'documents' ? documentsKey : 0" :kind="kind" type="purchases" :id="purchase.id" :can-add="purchase.can.update || purchase.can.receive" :can-manage="purchase.can.order" />
              </TabPanel>
            </TabPanels>
          </Tabs>
        </div>

        <aside class="side">
          <Card v-if="showCosts">
            <template #title>Totaux</template>
            <template #content>
              <table class="totals">
                <tr><td>Total hors taxes</td><td>{{ money(purchase.subtotal) }}</td></tr>
                <tr v-if="purchase.tax_mode.value === 'vat'"><td>TVA ({{ purchase.vat_rate }} %)</td><td>{{ money(purchase.tax_amount) }}</td></tr>
                <tr class="grand"><td>{{ purchase.tax_mode.value === 'vat' ? 'Total TTC' : 'Total' }}</td><td>{{ money(purchase.total) }}</td></tr>
                <template v-if="isPayable(purchase.status.value)">
                  <tr><td>Payé</td><td>{{ money(purchase.paid_amount) }}</td></tr>
                  <tr class="remaining"><td>Reste à payer</td><td>{{ money(purchase.remaining_amount) }}</td></tr>
                </template>
              </table>
            </template>
          </Card>
          <Card>
            <template #title>Suivi</template>
            <template #content>
              <div class="settings">
                <p v-if="purchase.price_requested_at" class="muted small">Prix demandés le {{ formatDate(purchase.price_requested_at) }}</p>
                <p v-if="progress && !['draft', 'price_request'].includes(purchase.status.value)" class="small">Reçu : {{ formatQty(progress.received) }} sur {{ formatQty(progress.ordered) }}</p>
                <p v-if="purchase.ordered_at" class="muted small">Commandé le {{ formatDate(purchase.ordered_at) }}</p>
                <div class="form-field">
                  <label for="pu-expected">Livraison prévue le</label>
                  <DatePicker id="pu-expected" v-model="header.expected" date-format="dd/mm/yy" show-button-bar :disabled="!purchase.can.update" @update:model-value="saveHeader('expected')" />
                </div>
                <div v-if="showCosts" class="form-field">
                  <label for="pu-tax">Taxe</label>
                  <Select id="pu-tax" v-model="header.tax_mode" :options="[{ value: 'none', label: 'Sans taxe' }, { value: 'vat', label: 'TVA' }]" option-label="label" option-value="value" :disabled="!editable" @change="saveHeader('tax_mode')" />
                </div>
                <div class="form-field">
                  <label for="pu-notes">Notes internes</label>
                  <MarkdownEditor id="pu-notes" v-model="header.notes" rows="3" auto-resize :disabled="!purchase.can.update" @change="saveHeader('notes')" />
                </div>
              </div>
            </template>
          </Card>
        </aside>
      </div>

      <Dialog v-model:visible="orderOpen" header="Passer la commande" modal :style="{ width: '420px' }">
        <div class="form-grid">
          <div class="form-field form-field--full"><label for="o-date">Commandé le</label><DatePicker id="o-date" v-model="orderForm.ordered" date-format="dd/mm/yy" /></div>
          <div class="form-field form-field--full"><label for="o-exp">Livraison prévue le</label><DatePicker id="o-exp" v-model="orderForm.expected" date-format="dd/mm/yy" show-button-bar /></div>
          <p class="form-field--full muted small">Les lignes ne se modifient plus ensuite. Envoyez ensuite le bon de commande au fournisseur (bouton « Envoyer »).</p>
        </div>
        <template #footer>
          <Button label="Annuler" severity="secondary" text @click="orderOpen = false" />
          <Button label="Commander" icon="pi pi-send" :loading="busy" @click="order" />
        </template>
      </Dialog>

      <FormDialog v-model:visible="receiveOpen" header="Réceptionner" modal :style="{ width: '640px' }" :breakpoints="{ '680px': '95vw' }">
        <table class="list">
          <thead><tr><th>Article</th><th class="num">Reste</th><th class="num">Reçu maintenant</th></tr></thead>
          <tbody>
            <tr v-for="line in (purchase.lines ?? []).filter((l) => l.remaining_quantity > 0)" :key="line.id">
              <td>{{ line.designation }}<div v-if="!line.article_id" class="muted small">Ligne libre</div></td>
              <td class="num">{{ formatQty(line.remaining_quantity) }}</td>
              <td class="num">
                <InputNumber v-model="reception.quantities[line.id]" :min="0" :max="line.remaining_quantity" :max-fraction-digits="2" input-class="qty-input" />
              </td>
            </tr>
          </tbody>
        </table>
        <div class="form-grid reception-form">
          <div class="form-field"><label for="r-date">Date</label><DatePicker id="r-date" v-model="reception.date" date-format="dd/mm/yy" :max-date="new Date()" /></div>
          <div class="form-field"><label for="r-note">Remarque</label><InputText id="r-note" v-model="reception.note" placeholder="Carton abîmé, reliquat…" /></div>
          <label v-if="showCosts" class="form-field--full check">
            <Checkbox v-model="reception.updateCosts" binary /> Mettre les prix de ce fournisseur à jour (et le coût des articles dont il est le fournisseur principal)
          </label>
        </div>
        <template #footer>
          <Button label="Annuler" severity="secondary" text @click="receiveOpen = false" />
          <Button label="Enregistrer la réception" icon="pi pi-check" :loading="busy" :disabled="!receptionPayload(reception.quantities).length" @click="receive" />
        </template>
      </FormDialog>
      <PurchaseMergeDialog v-model:visible="mergeOpen" :purchase="purchase" @merged="onMerged" />
      <PurchaseEmailDialog v-model:visible="emailOpen" :purchase="purchase" :document="emailDocument" @sent="onSent" />
    </template>
  </div>
</template>

<style scoped>
.center {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  padding: 3rem 0;
}

.back {
  color: var(--p-text-muted-color);
  text-decoration: none;
  font-size: 0.9rem;
}

.title,
.actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.title h1 {
  margin: 0;
}

.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 1rem;
  align-items: start;
}

@media (max-width: 1100px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

.main,
.side {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;
}

/* Petite fenêtre : le tableau des lignes défile dans la carte au lieu d'en déborder */
.lines-scroll {
  margin-top: 1rem;
  overflow-x: auto;
  max-width: 100%;
}

.lines {
  min-width: 34rem;
}

.panel {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.pay-form {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  align-items: center;
}

.totals .remaining td {
  font-weight: 600;
}

.lines .qty {
  width: 8rem;
}

.done {
  color: var(--success-text);
  font-weight: 600;
}

.new-lines {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.row {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  flex-wrap: wrap;
}

.grow {
  flex: 1;
  min-width: 14rem;
}

:deep(.qty-input) {
  width: 5.5rem;
}

:deep(.price-input) {
  width: 8rem;
}

.count {
  margin-left: 0.375rem;
  padding: 0 0.4rem;
  border-radius: 999px;
  background: var(--p-content-hover-background);
  font-size: 0.75rem;
}

.receptions {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.reception ul {
  margin: 0.25rem 0 0;
  padding-left: 1.25rem;
}

.totals {
  width: 100%;
  border-collapse: collapse;
}

.totals td {
  padding: 0.3rem 0;
}

.totals td:last-child {
  text-align: right;
  white-space: nowrap;
}

.totals .grand td {
  font-size: 1.1rem;
  font-weight: 700;
  border-top: 2px solid var(--p-content-border-color);
  padding-top: 0.5rem;
}

.settings {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.settings p {
  margin: 0;
}

.reception-form {
  margin-top: 1rem;
}

.check {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.small {
  font-size: 0.85rem;
}
</style>
