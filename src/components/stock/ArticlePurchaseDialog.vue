<script setup lang="ts">
import RecordPicker from '@/components/RecordPicker.vue'
import FormDialog from '@/components/FormDialog.vue'
import { computed, ref, watch } from 'vue'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import Button from 'primevue/button'
import Message from 'primevue/message'
import { useToast } from 'primevue/usetoast'
import { ApiError, formatMoney } from '@dash4/shared'
import type { Article, ArticleOffer, Purchase } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { apiErrorMessage } from '@/utils/errors'
import { formatQty, suggestedOrderQuantity } from '@/utils/stock'

/**
 * Commander un article depuis sa fiche : quantité (et prix d'achat avec costs.view), puis
 * ajout à un brouillon d'achat existant du fournisseur ou nouvel achat (brouillon) créé avec cette ligne.
 */
const props = defineProps<{ article: Article; initialProviderId?: number | null }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ done: [purchase: Purchase] }>()
const auth = useAuthStore()
const toast = useToast()

const canCreate = computed(() => auth.can('purchases.create'))
const showCost = computed(() => props.article.unit_cost !== undefined)

const canProjects = computed(() => auth.canAny(['projects.view', 'projects.view.own']))
const drafts = ref<Purchase[]>([])
const loadingDrafts = ref(false)

const quantity = ref<number>(1)
const unitCost = ref<number | null>(null)
const providerId = ref<number | null>(null)
const mode = ref<'new' | 'draft'>('new')
const draftId = ref<number | null>(null)
const projectId = ref<number | null>(null)
const title = ref('')
const error = ref<string | null>(null)
const saving = ref(false)

const modes = computed(() => [
  { label: 'Nouvel achat', value: 'new', disabled: !canCreate.value },
  { label: `Brouillon existant (${drafts.value.length})`, value: 'draft', disabled: drafts.value.length === 0 },
])
const draftOptions = computed(() =>
  drafts.value.map((p) => ({ id: p.id, label: `${p.number}${p.title ? ` — ${p.title}` : ''} · ${p.lines?.length ?? 0} ligne(s)` })),
)
const lineTotal = computed(() => (unitCost.value ?? 0) * (quantity.value ?? 0))

watch(visible, async (open) => {
  if (!open) return
  error.value = null
  quantity.value = suggestedOrderQuantity(props.article)
  unitCost.value = props.article.unit_cost ?? null
  await loadOffers()
  providerId.value = props.initialProviderId ?? props.article.provider_id
  if (showCost.value) unitCost.value = offer.value?.unit_cost ?? props.article.unit_cost ?? null
  projectId.value = null
  title.value = ''
  draftId.value = null
  await loadDrafts()
})

// Fournisseurs de l'article (offres) : prix proposé selon le fournisseur choisi
const offers = ref<ArticleOffer[]>([])
async function loadOffers(): Promise<void> {
  try {
    offers.value = await api.articleOffers.list(props.article.id)
  } catch (e) {
    offers.value = []
    toast.add({ severity: 'error', summary: "Fournisseurs de l'article indisponibles", detail: apiErrorMessage(e), life: 5000 })
  }
}
const offer = computed(() => offers.value.find((o) => o.provider_id === providerId.value) ?? null)
const otherOffers = computed(() => offers.value.filter((o) => o.is_active && o.provider_id !== providerId.value))

// Brouillons du fournisseur choisi que l'on peut encore modifier ; prix de son offre
watch(providerId, () => {
  if (!visible.value) return
  if (showCost.value) unitCost.value = offer.value?.unit_cost ?? props.article.unit_cost ?? null
  void loadDrafts()
})

async function loadDrafts(): Promise<void> {
  drafts.value = []
  draftId.value = null
  if (!providerId.value) {
    mode.value = 'new'
    return
  }
  loadingDrafts.value = true
  try {
    const page = await api.purchases.list({ status: 'draft', provider_id: providerId.value, per_page: 50 })
    drafts.value = page.data.filter((p) => p.can.edit)
    draftId.value = drafts.value[0]?.id ?? null
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Brouillons indisponibles', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    loadingDrafts.value = false
    mode.value = drafts.value.length && !canCreate.value ? 'draft' : drafts.value.length ? mode.value : 'new'
  }
}

async function save(): Promise<void> {
  error.value = null
  if (!quantity.value || quantity.value <= 0) {
    error.value = 'Indiquez une quantité.'
    return
  }
  const line = {
    article_id: props.article.id,
    quantity: quantity.value,
    ...(showCost.value && unitCost.value !== null ? { unit_cost: unitCost.value } : {}),
  }
  saving.value = true
  try {
    let purchase: Purchase
    if (mode.value === 'draft') {
      if (!draftId.value) {
        error.value = 'Choisissez le brouillon.'
        return
      }
      purchase = await api.purchases.addLine(draftId.value, line)
    } else {
      if (!providerId.value) {
        error.value = 'Choisissez le fournisseur.'
        return
      }
      purchase = await api.purchases.create({
        client_uuid: crypto.randomUUID(),
        provider_id: providerId.value,
        project_id: projectId.value,
        title: title.value.trim() || null,
        lines: [line],
      })
    }
    visible.value = false
    toast.add({
      severity: 'success',
      summary: mode.value === 'draft' ? 'Article ajouté à l’achat' : 'Achat créé',
      detail: `${formatQty(quantity.value)} × ${props.article.designation} — ${purchase.number}`,
      life: 4000,
    })
    emit('done', purchase)
  } catch (e) {
    error.value = e instanceof ApiError ? (Object.values(e.errors)[0]?.[0] ?? e.message) : apiErrorMessage(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FormDialog v-model:visible="visible" header="Commander l'article" modal :style="{ width: '560px' }" :breakpoints="{ '600px': '95vw' }">
    <form id="article-purchase" class="form-grid" @submit.prevent="save">
      <Message v-if="error" class="form-field--full" severity="error" :closable="false">{{ error }}</Message>
      <p class="form-field--full summary">
        <strong>{{ props.article.designation }}</strong>
        <span v-if="props.article.reference" class="muted"> — {{ props.article.reference }}</span>
        <br />
        <span class="muted">
          En stock : {{ formatQty(props.article.quantity) }} {{ props.article.unit ?? '' }}
          <template v-if="props.article.min_quantity"> · seuil {{ formatQty(props.article.min_quantity) }}</template>
        </span>
      </p>

      <div class="form-field">
        <label for="ap-quantity">Quantité à commander</label>
        <InputNumber id="ap-quantity" v-model="quantity" :min="0.01" :max-fraction-digits="2" show-buttons :suffix="props.article.unit ? ` ${props.article.unit}` : ''" fluid />
      </div>
      <div v-if="showCost" class="form-field">
        <label for="ap-cost">Prix d'achat unitaire</label>
        <InputNumber id="ap-cost" v-model="unitCost" :min="0" suffix=" F" fluid />
        <small class="muted">Total de la ligne : {{ formatMoney(lineTotal) }}</small>
      </div>

      <div class="form-field form-field--full">
        <label for="ap-provider">Fournisseur</label>
        <RecordPicker v-model="providerId" kind="providers" input-id="ap-provider" :loading="loadingDrafts" />
        <small v-if="offer?.provider_reference || offer?.lead_time_days != null" class="muted">
          <template v-if="offer?.provider_reference">Réf. chez ce fournisseur : {{ offer.provider_reference }}</template>
          <template v-if="offer?.provider_reference && offer?.lead_time_days != null"> · </template>
          <template v-if="offer?.lead_time_days != null">délai {{ offer.lead_time_days }} j</template>
        </small>
        <div v-if="otherOffers.length" class="other-offers">
          <span class="muted small">Autres fournisseurs :</span>
          <Button
            v-for="o in otherOffers"
            :key="o.id"
            size="small"
            text
            :label="showCost && o.unit_cost != null ? `${o.provider?.name ?? ''} · ${formatMoney(o.unit_cost)}` : (o.provider?.name ?? '')"
            @click="providerId = o.provider_id"
          />
        </div>
        <small v-if="!props.article.provider_id" class="muted">Cet article n'a pas de fournisseur principal : celui de l'achat le deviendra à la réception.</small>
      </div>

      <div v-if="providerId" class="form-field form-field--full">
        <SelectButton v-model="mode" :options="modes" option-label="label" option-value="value" option-disabled="disabled" :allow-empty="false" />
      </div>

      <template v-if="mode === 'draft'">
        <div class="form-field form-field--full">
          <label for="ap-draft">Ajouter au brouillon</label>
          <Select id="ap-draft" v-model="draftId" :options="draftOptions" option-label="label" option-value="id" />
        </div>
      </template>
      <template v-else>
        <div v-if="canProjects" class="form-field form-field--full">
          <label for="ap-project">Projet (facultatif)</label>
          <RecordPicker v-model="projectId" kind="projects" input-id="ap-project" placeholder="Aucun projet" />
        </div>
        <div class="form-field form-field--full">
          <label for="ap-title">Objet</label>
          <InputText id="ap-title" v-model="title" :placeholder="`Ex. : réassort ${props.article.designation}`" />
        </div>
      </template>
      <small class="form-field--full muted">L'achat reste en brouillon : vérifiez-le puis passez la commande depuis sa page.</small>
    </form>
    <template #footer>
      <Button label="Annuler" severity="secondary" text @click="visible = false" />
      <Button
        :label="mode === 'draft' ? 'Ajouter à l\'achat' : 'Créer l\'achat'"
        icon="pi pi-shopping-cart"
        type="submit"
        form="article-purchase"
        :loading="saving"
      />
    </template>
  </FormDialog>
</template>

<style scoped>
.other-offers {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
}

.summary {
  margin: 0;
  line-height: 1.5;
}
</style>
