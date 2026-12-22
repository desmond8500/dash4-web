<script setup lang="ts">
import FormDialog from '@/components/FormDialog.vue'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import InputNumber from 'primevue/inputnumber'
import Tag from 'primevue/tag'
import Select from 'primevue/select'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import { useToast } from 'primevue/usetoast'
import {
  quotePurchaseByProvider,
  quotePurchaseProviderLines,
  type Purchase,
  type Quote,
  type QuotePurchaseMissing,
  type QuotePurchaseProviderGroup,
  type QuotePurchases,
} from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { useAuthStore } from '@/stores/auth'
import { hasPurchasableLines, purchaseSections } from '@/utils/quotes'

/**
 * Commander les articles d'un devis, répartis par fournisseur de l'article du stock :
 * un achat en brouillon par fournisseur (celui qui reprend déjà ce devis est complété).
 * Les forfaits ne sont pas proposés ; les lignes sans fournisseur sont signalées et laissées de côté.
 * `sectionId` : ouvre la fenêtre sur une seule section (on peut repasser à tout le devis).
 */
const visible = defineModel<boolean>('visible', { required: true })
const props = defineProps<{ quote: Quote; sectionId?: number | null }>()
const emit = defineEmits<{ done: [purchases: Purchase[]] }>()
const toast = useToast()
const router = useRouter()
const auth = useAuthStore()

const loading = ref(false)
const saving = ref(false)
const error = ref<string | null>(null)
const summary = ref<QuotePurchases | null>(null)
const groups = ref<QuotePurchaseProviderGroup[]>([])
const missing = ref<QuotePurchaseMissing[]>([])

/** Section commandée (0 : tout le devis ; une valeur nulle ne s'affiche pas dans la liste). */
const sectionFilter = ref(0)
const sectionOptions = computed(() => [
  { label: 'Toutes les sections', value: 0 },
  ...(props.quote.sections ?? [])
    .filter(hasPurchasableLines)
    .map((s) => ({ label: s.title, value: s.id })),
])
const currentSection = computed(() => (props.quote.sections ?? []).find((s) => s.id === sectionFilter.value) ?? null)

function plan(): void {
  if (!summary.value) return
  const result = quotePurchaseByProvider({ sections: purchaseSections(props.quote.sections, sectionFilter.value) }, summary.value)
  groups.value = result.groups
  missing.value = result.missing
}
watch(sectionFilter, plan)

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    summary.value = await api.quotes.purchases(props.quote.id)
    plan()
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}
watch(visible, (open) => {
  if (!open) return
  sectionFilter.value = props.sectionId ?? 0
  void load()
})

/** Brouillon de ce fournisseur qui reprend déjà ce devis : les lignes y seront ajoutées. */
function draftFor(providerId: number) {
  return summary.value?.purchases.find((p) => p.can_edit && p.provider?.id === providerId) ?? null
}

const lines = computed(() => quotePurchaseProviderLines(groups.value))
const providerCount = computed(() => groups.value.filter((g) => g.rows.some((r) => r.selected && r.quantity > 0)).length)

const rowCount = computed(() => groups.value.reduce((n, g) => n + g.rows.length, 0))

/** Tout cocher (y compris les lignes déjà commandées) ou tout décocher. */
function selectAll(on: boolean): void {
  groups.value.forEach((g) => g.rows.forEach((r) => (r.selected = on)))
}

function toggleGroup(group: QuotePurchaseProviderGroup, on: boolean): void {
  group.rows.forEach((r) => (r.selected = on && (r.remaining > 0 || r.selected)))
}

async function submit(): Promise<void> {
  saving.value = true
  try {
    const { purchases, created } = await api.quotes.toPurchases(props.quote.id, lines.value)
    toast.add({
      severity: 'success',
      summary: purchases.length > 1 ? `${purchases.length} achats : ${purchases.map((p) => p.number).join(', ')}` : `Achat ${purchases[0]?.number}`,
      detail: [
        created ? `${created} nouvel${created > 1 ? 's' : ''} achat${created > 1 ? 's' : ''} en brouillon.` : 'Lignes ajoutées aux brouillons existants.',
        auth.can('costs.view') ? '' : "Le comptable complétera les prix d'achat.",
      ].join(' ').trim(),
      life: 5000,
    })
    emit('done', purchases)
    if (purchases.length === 1) {
      visible.value = false
      void router.push({ name: 'purchase', params: { id: purchases[0]!.id } })
    } else {
      // Plusieurs achats : la fenêtre reste ouverte avec leurs liens en tête
      await load()
    }
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Commande impossible', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FormDialog
    v-model:visible="visible"
    :header="currentSection ? `Commander les articles de « ${currentSection.title} »` : 'Commander les articles du devis'"
    modal :style="{ width: '820px', maxWidth: '96vw' }">
    <div v-if="loading" class="center"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
    <Message v-else-if="error" severity="warn" :closable="false">{{ error }}</Message>
    <template v-else>
      <div v-if="summary?.purchases.length" class="existing muted">
        Achats du devis :
        <RouterLink v-for="p in summary.purchases" :key="p.id" :to="{ name: 'purchase', params: { id: p.id } }" class="purchase-link" @click="visible = false">
          {{ p.number }}<template v-if="p.provider"> · {{ p.provider.name }}</template>
          <Tag :value="p.status.label" severity="secondary" />
        </RouterLink>
      </div>

      <p class="muted intro">Un achat en brouillon par fournisseur de l'article du stock. Les forfaits ne sont pas commandés.</p>

      <div class="toolbar">
        <Select
          v-if="sectionOptions.length > 2 || sectionFilter"
          v-model="sectionFilter"
          :options="sectionOptions"
          option-label="label"
          option-value="value"
          aria-label="Section à commander"
          class="section-select"
        />
        <span class="spacer" />
        <template v-if="rowCount">
          <Button label="Tout cocher" icon="pi pi-check-square" text size="small" @click="selectAll(true)" />
          <Button label="Tout décocher" icon="pi pi-stop" text size="small" severity="secondary" @click="selectAll(false)" />
        </template>
      </div>

      <Message v-if="missing.length" severity="warn" :closable="false" class="missing">
        <strong>{{ missing.length }} article{{ missing.length > 1 ? 's' : '' }} sans fournisseur, non commandé{{ missing.length > 1 ? 's' : '' }} :</strong>
        <ul>
          <li v-for="m in missing" :key="m.line.id">
            {{ m.line.designation }} <span class="muted">— {{ m.sectionTitle }} · {{ m.label }}</span>
            <RouterLink v-if="m.reason === 'no_provider' && m.line.article" :to="{ name: 'article', params: { id: m.line.article.id } }" target="_blank">
              fiche de l'article
            </RouterLink>
          </li>
        </ul>
        <small>Liez la ligne à un article du stock, ou donnez un fournisseur à l'article, puis rouvrez cette fenêtre.</small>
      </Message>

      <Message v-if="!groups.length && !missing.length" severity="info" :closable="false">{{ currentSection ? "Cette section n'a pas d'articles à commander." : "Ce devis n'a pas d'articles à commander." }}</Message>

      <section v-for="group in groups" :key="group.provider.id" class="section">
        <header>
          <label class="all">
            <Checkbox binary :model-value="group.rows.some((r) => r.selected)" @update:model-value="toggleGroup(group, !!$event)" />
            <strong>{{ group.provider.name }}</strong>
          </label>
          <span class="muted dest">
            <template v-if="draftFor(group.provider.id)">→ ajouté à {{ draftFor(group.provider.id)!.number }} (brouillon)</template>
            <template v-else>→ nouvel achat</template>
          </span>
        </header>
        <ul>
          <li v-for="r in group.rows" :key="r.line.id" :class="{ done: !r.remaining && !r.selected }">
            <Checkbox v-model="r.selected" binary :input-id="`qp-${r.line.id}`" />
            <label :for="`qp-${r.line.id}`" class="designation">
              {{ r.line.designation }}
              <small v-if="r.line.reference" class="muted">{{ r.line.reference }}</small>
              <small v-if="r.line.article" class="muted"><i class="pi pi-box" aria-hidden="true" /> {{ r.line.article.quantity }} {{ r.line.article.unit || 'u' }} en stock</small>
            </label>
            <Tag :value="r.line.category.label" severity="secondary" />
            <span class="ordered muted">
              {{ r.line.quantity }} {{ r.line.unit || 'u' }} au devis
              <template v-if="r.ordered"><br />{{ r.ordered }} déjà commandé{{ r.ordered > 1 ? 's' : '' }}</template>
            </span>
            <InputNumber
              :model-value="r.quantity"
              :min="0"
              :max-fraction-digits="2"
              :disabled="!r.selected"
              input-class="qty-input"
              :aria-label="`Quantité à commander : ${r.line.designation}`"
              @update:model-value="(v: number | null) => (r.quantity = v ?? 0)"
            />
          </li>
        </ul>
      </section>
    </template>

    <template #footer>
      <Button label="Fermer" text severity="secondary" @click="visible = false" />
      <Button
        :label="lines.length ? `Commander ${lines.length} article${lines.length > 1 ? 's' : ''} chez ${providerCount} fournisseur${providerCount > 1 ? 's' : ''}` : 'Commander'"
        icon="pi pi-shopping-cart"
        :disabled="!lines.length"
        :loading="saving"
        @click="submit"
      />
    </template>
  </FormDialog>
</template>

<style scoped>
.center {
  display: flex;
  justify-content: center;
  padding: 2rem;
}

.existing {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
}

.purchase-link {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}

.intro {
  margin-top: 0;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
}

.toolbar .spacer {
  flex: 1;
}

.section-select {
  min-width: 16rem;
  max-width: 100%;
}

.missing ul {
  margin: 0.35rem 0;
  padding-left: 1.2rem;
}

.missing li a {
  margin-left: 0.35rem;
}

.section {
  border: 1px solid var(--p-content-border-color);
  border-radius: 8px;
  padding: 0.75rem;
  margin-bottom: 0.75rem;
}

.section header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-bottom: 0.5rem;
}

.all {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.dest {
  font-size: 0.9rem;
}

.section ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

.section li {
  display: grid;
  grid-template-columns: auto 1fr auto 9rem 7rem;
  align-items: center;
  gap: 0.5rem;
  padding: 0.3rem 0;
  border-top: 1px solid var(--p-content-border-color);
}

.section li.done {
  opacity: 0.55;
}

.designation small {
  display: block;
}

.ordered {
  text-align: right;
  font-size: 0.85rem;
}

.section li :deep(.qty-input) {
  width: 100%;
  text-align: right;
}

@media (max-width: 640px) {
  .section li {
    grid-template-columns: auto 1fr 6rem;
  }

  .section li :deep(.p-tag),
  .ordered {
    display: none;
  }
}
</style>
