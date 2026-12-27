<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import Select from 'primevue/select'
import Textarea from 'primevue/textarea'
import ToggleSwitch from 'primevue/toggleswitch'
import { useToast } from 'primevue/usetoast'
import { ApiError, formatMoney, isPriceStale, offerGap } from '@dash4/shared'
import type { Article, ArticleOffer, ArticleOfferPayload } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { apiErrorMessage } from '@/utils/errors'
import FormDialog from '@/components/FormDialog.vue'
import RecordPicker from '@/components/RecordPicker.vue'
import RowLink from '@/components/RowLink.vue'
import { askConfirm } from '@/utils/ask'

/**
 * Fournisseurs d'un article (offres) : référence chez eux, prix, délai, minimum de commande, lien, dernier prix payé.
 * Le principal est en tête : son prix est le coût de l'article. Prix visibles et modifiables avec costs.view.
 */
const props = defineProps<{ article: Article }>()
const emit = defineEmits<{
  /** Le coût ou le fournisseur principal de l'article a pu changer : la fiche se recharge. */
  changed: []
  count: [n: number]
  order: [providerId: number]
}>()
const auth = useAuthStore()
const toast = useToast()

const canEdit = computed(() => props.article.can.update)
const canPrices = computed(() => auth.can('costs.view'))
const canOrder = computed(() => auth.can('purchases.create') || auth.can('purchases.update'))

const offers = ref<ArticleOffer[]>([])
const loading = ref(false)
const busyId = ref<number | null>(null)

async function load(): Promise<void> {
  loading.value = true
  try {
    offers.value = await api.articleOffers.list(props.article.id)
    emit('count', offers.value.length)
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Fournisseurs indisponibles', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    loading.value = false
  }
}
watch(() => props.article.id, load, { immediate: true })

const preferredCost = computed(() => offers.value.find((o) => o.is_preferred)?.unit_cost ?? null)

function gapLabel(o: ArticleOffer): { text: string; severity: string } | null {
  if (o.is_preferred) return null
  const gap = offerGap(o.unit_cost, preferredCost.value)
  if (gap === null) return null
  if (gap === 0) return { text: 'même prix', severity: 'secondary' }
  return gap < 0 ? { text: `${gap} %`, severity: 'success' } : { text: `+${gap} %`, severity: 'warn' }
}

const formatDate = (d: string | null | undefined) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('fr-FR') : '')

// --- Ajout / modification ------------------------------------------------------------------
const formOpen = ref(false)
const editing = ref<ArticleOffer | null>(null)
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const form = reactive({
  provider_id: null as number | null,
  provider_reference: '',
  price_mode: 'cfa' as 'cfa' | 'EUR' | 'USD',
  unit_cost: null as number | null,
  foreign_price: null as number | null,
  lead_time_days: null as number | null,
  min_order_quantity: null as number | null,
  url: '',
  notes: '',
  is_active: true,
  preferred: false,
})
const currencies = [
  { label: 'F CFA', value: 'cfa' },
  { label: 'Euro', value: 'EUR' },
  { label: 'Dollar', value: 'USD' },
]

function openForm(offer: ArticleOffer | null): void {
  editing.value = offer
  errors.value = {}
  Object.assign(form, {
    provider_id: offer?.provider_id ?? null,
    provider_reference: offer?.provider_reference ?? '',
    price_mode: offer?.foreign_currency ?? 'cfa',
    unit_cost: offer?.unit_cost ?? null,
    foreign_price: offer?.foreign_price ?? null,
    lead_time_days: offer?.lead_time_days ?? null,
    min_order_quantity: offer?.min_order_quantity ?? null,
    url: offer?.url ?? '',
    notes: offer?.notes ?? '',
    is_active: offer?.is_active ?? true,
    preferred: false,
  })
  formOpen.value = true
}

function payload(): ArticleOfferPayload {
  const data: ArticleOfferPayload = {
    provider_reference: form.provider_reference.trim() || null,
    lead_time_days: form.lead_time_days,
    min_order_quantity: form.min_order_quantity,
    url: form.url.trim() || null,
    notes: form.notes.trim() || null,
    is_active: form.is_active,
    ...(form.preferred ? { preferred: true } : {}),
  }
  if (canPrices.value) {
    if (form.price_mode === 'cfa') Object.assign(data, { unit_cost: form.unit_cost, foreign_price: null })
    else Object.assign(data, { foreign_price: form.foreign_price, foreign_currency: form.price_mode })
  }
  return data
}

async function save(): Promise<void> {
  if (!editing.value && !form.provider_id) {
    errors.value = { provider_id: 'Choisissez un fournisseur.' }
    return
  }
  saving.value = true
  errors.value = {}
  try {
    if (editing.value) await api.articleOffers.update(editing.value.id, payload())
    else await api.articleOffers.create(props.article.id, { ...payload(), provider_id: form.provider_id! })
    formOpen.value = false
    toast.add({ severity: 'success', summary: editing.value ? 'Fournisseur modifié' : 'Fournisseur ajouté', life: 3000 })
    await load()
    emit('changed')
  } catch (e) {
    if (e instanceof ApiError) errors.value = Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [k, v[0] ?? '']))
    toast.add({ severity: 'error', summary: 'Enregistrement impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    saving.value = false
  }
}

// --- Actions sur une ligne -------------------------------------------------------------------
async function makePreferred(o: ArticleOffer): Promise<void> {
  busyId.value = o.id
  try {
    await api.articleOffers.makePreferred(o.id)
    toast.add({
      severity: 'success',
      summary: `${o.provider?.name ?? 'Ce fournisseur'} est le fournisseur principal`,
      detail: o.unit_cost ? `Coût de l'article : ${formatMoney(o.unit_cost)}` : undefined,
      life: 4000,
    })
    await load()
    emit('changed')
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Changement impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    busyId.value = null
  }
}

async function remove(o: ArticleOffer): Promise<void> {
  const ok = await askConfirm({
    title: 'Enlever ce fournisseur ?',
    message: `${o.provider?.name ?? 'Ce fournisseur'} ne sera plus proposé pour cet article (les achats passés restent).`,
    acceptLabel: 'Enlever',
    danger: true,
  })
  if (!ok) return
  busyId.value = o.id
  try {
    await api.articleOffers.remove(o.id)
    await load()
    emit('changed')
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Suppression impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    busyId.value = null
  }
}
</script>

<template>
  <div class="panel">
    <p class="muted small">
      Le fournisseur principal donne son prix au coût de l'article. Une réception d'achat enregistre le dernier prix payé
      au fournisseur de l'achat ; elle ne change le coût que chez le principal.
    </p>
    <p v-if="loading && !offers.length" class="muted">Chargement…</p>
    <p v-else-if="!offers.length" class="muted">Aucun fournisseur pour cet article.</p>
    <div v-else class="table-scroll">
      <table class="list offers">
        <thead>
          <tr>
            <th>Fournisseur</th>
            <th>Réf. fournisseur</th>
            <th v-if="canPrices" class="num">Prix</th>
            <th v-if="canPrices" class="num">Dernier prix payé</th>
            <th class="num">Délai</th>
            <th class="num">Minimum</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="o in offers" :key="o.id" :class="{ inactive: !o.is_active }">
            <td>
              <RowLink :to="{ name: 'provider', params: { id: o.provider_id } }">{{ o.provider?.name ?? '—' }}</RowLink>
              <Tag v-if="o.is_preferred" value="Principal" severity="success" class="tag" />
              <Tag v-if="!o.is_active" value="Inactif" severity="secondary" class="tag" />
              <a v-if="o.url" :href="o.url" target="_blank" rel="noopener" class="link" :aria-label="`Page produit chez ${o.provider?.name ?? 'le fournisseur'}`">
                <i class="pi pi-external-link" />
              </a>
              <div v-if="o.notes" class="muted small">{{ o.notes }}</div>
            </td>
            <td>{{ o.provider_reference ?? '' }}</td>
            <td v-if="canPrices" class="num">
              <template v-if="o.unit_cost != null">
                {{ formatMoney(o.unit_cost) }}
                <Tag v-if="gapLabel(o)" :value="gapLabel(o)!.text" :severity="gapLabel(o)!.severity" class="tag" />
                <div v-if="o.foreign_price != null" class="muted small">{{ o.foreign_price.toLocaleString('fr-FR') }} {{ o.foreign_currency === 'USD' ? '$' : '€' }}</div>
                <div class="small" :class="isPriceStale(o.price_updated_at) ? 'stale' : 'muted'" :title="isPriceStale(o.price_updated_at) ? 'Prix de plus de 6 mois : à vérifier' : undefined">
                  {{ o.price_updated_at ? `au ${formatDate(o.price_updated_at)}` : 'sans date' }}
                </div>
              </template>
              <span v-else class="muted">—</span>
            </td>
            <td v-if="canPrices" class="num">
              <template v-if="o.last_purchase_cost != null">
                {{ formatMoney(o.last_purchase_cost) }}
                <div class="muted small">{{ formatDate(o.last_purchased_at) }}</div>
              </template>
              <span v-else class="muted">—</span>
            </td>
            <td class="num">{{ o.lead_time_days != null ? `${o.lead_time_days} j` : '' }}</td>
            <td class="num">{{ o.min_order_quantity != null ? `${o.min_order_quantity.toLocaleString('fr-FR')} ${article.unit ?? ''}` : '' }}</td>
            <td class="actions">
              <Button v-if="canOrder && o.is_active" icon="pi pi-shopping-cart" text rounded :aria-label="`Commander chez ${o.provider?.name ?? 'ce fournisseur'}`" v-tooltip.top="'Commander chez ce fournisseur'" @click="emit('order', o.provider_id)" />
              <template v-if="canEdit">
                <Button v-if="!o.is_preferred" icon="pi pi-star" text rounded :loading="busyId === o.id" aria-label="Définir comme principal" v-tooltip.top="'Définir comme principal'" @click="makePreferred(o)" />
                <Button icon="pi pi-pencil" text rounded aria-label="Modifier" @click="openForm(o)" />
                <Button icon="pi pi-times" text rounded severity="danger" aria-label="Enlever" :disabled="!!o.is_preferred && offers.length > 1" v-tooltip.top="o.is_preferred && offers.length > 1 ? 'Choisissez d\'abord un autre principal' : 'Enlever'" @click="remove(o)" />
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="canEdit"><Button label="Ajouter un fournisseur" icon="pi pi-plus" text @click="openForm(null)" /></div>

    <FormDialog v-model:visible="formOpen" modal :header="editing ? `Fournisseur : ${editing.provider?.name ?? ''}` : 'Ajouter un fournisseur'" :style="{ width: '34rem' }" :breakpoints="{ '640px': '95vw' }">
      <form id="offer-form" class="form-grid" @submit.prevent="save">
        <div v-if="!editing" class="form-field form-field--full">
          <label for="of-provider">Fournisseur</label>
          <RecordPicker v-model="form.provider_id" kind="providers" input-id="of-provider" />
          <small v-if="errors.provider_id" class="p-error">{{ errors.provider_id }}</small>
        </div>
        <div class="form-field">
          <label for="of-ref">Référence chez ce fournisseur</label>
          <InputText id="of-ref" v-model="form.provider_reference" />
          <small v-if="errors.provider_reference" class="p-error">{{ errors.provider_reference }}</small>
        </div>
        <template v-if="canPrices">
          <div class="form-field">
            <label for="of-currency">Prix en</label>
            <Select id="of-currency" v-model="form.price_mode" :options="currencies" option-label="label" option-value="value" />
          </div>
          <div v-if="form.price_mode === 'cfa'" class="form-field">
            <label for="of-cost">Prix d'achat unitaire</label>
            <InputNumber id="of-cost" v-model="form.unit_cost" :min="0" suffix=" F" fluid />
            <small v-if="errors.unit_cost" class="p-error">{{ errors.unit_cost }}</small>
          </div>
          <div v-else class="form-field">
            <label for="of-foreign">Prix en {{ form.price_mode === 'EUR' ? 'euro' : 'dollar' }}</label>
            <InputNumber id="of-foreign" v-model="form.foreign_price" :min="0" :min-fraction-digits="0" :max-fraction-digits="2" :suffix="form.price_mode === 'EUR' ? ' €' : ' $'" fluid />
            <small class="muted">Le prix en F CFA est calculé comme pour l'article (taux, taxe, port).</small>
          </div>
        </template>
        <div class="form-field">
          <label for="of-lead">Délai d'approvisionnement</label>
          <InputNumber id="of-lead" v-model="form.lead_time_days" :min="0" :max="3650" suffix=" jours" fluid />
        </div>
        <div class="form-field">
          <label for="of-min">Minimum de commande</label>
          <InputNumber id="of-min" v-model="form.min_order_quantity" :min="0" :max-fraction-digits="2" :suffix="article.unit ? ` ${article.unit}` : ''" fluid />
        </div>
        <div class="form-field form-field--full">
          <label for="of-url">Lien vers la page produit</label>
          <InputText id="of-url" v-model="form.url" type="url" placeholder="https://" />
          <small v-if="errors.url" class="p-error">{{ errors.url }}</small>
        </div>
        <div class="form-field form-field--full">
          <label for="of-notes">Notes</label>
          <Textarea id="of-notes" v-model="form.notes" rows="2" auto-resize />
        </div>
        <div v-if="!editing?.is_preferred" class="form-field form-field--full switch">
          <ToggleSwitch v-model="form.preferred" input-id="of-preferred" />
          <label for="of-preferred">Fournisseur principal<span v-if="canPrices" class="muted"> (son prix devient le coût de l'article)</span></label>
        </div>
        <div v-if="!editing?.is_preferred" class="form-field form-field--full switch">
          <ToggleSwitch v-model="form.is_active" input-id="of-active" />
          <label for="of-active">Actif (proposé pour les achats)</label>
        </div>
      </form>
      <template #footer>
        <Button label="Annuler" severity="secondary" text @click="formOpen = false" />
        <Button label="Enregistrer" icon="pi pi-check" type="submit" form="offer-form" :loading="saving" />
      </template>
    </FormDialog>
  </div>
</template>

<style scoped>
.offers .tag {
  margin-left: 0.4rem;
  font-size: 0.75rem;
}

.offers .link {
  margin-left: 0.4rem;
  color: var(--p-text-muted-color);
}

.offers tr.inactive td {
  opacity: 0.6;
}

.stale {
  color: var(--warning-text);
}

.table-scroll {
  overflow-x: auto;
}

.switch {
  flex-direction: row;
  align-items: center;
  gap: 0.6rem;
}
</style>
