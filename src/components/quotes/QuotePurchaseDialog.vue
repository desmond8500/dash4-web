<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import Tag from 'primevue/tag'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import { useToast } from 'primevue/usetoast'
import { quotePurchaseLines, quotePurchasePlan, type Provider, type Purchase, type Quote, type QuotePurchases, type QuotePurchaseSection } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { useAuthStore } from '@/stores/auth'

/**
 * Commander les articles d'un devis : les lignes cochées (hors forfaits) vont dans un nouvel achat
 * chez un fournisseur, ou dans un achat en brouillon. Le reste à commander est proposé par défaut.
 */
const visible = defineModel<boolean>('visible', { required: true })
const props = defineProps<{ quote: Quote }>()
const emit = defineEmits<{ done: [purchase: Purchase] }>()
const toast = useToast()
const router = useRouter()
const auth = useAuthStore()

const loading = ref(false)
const saving = ref(false)
const error = ref<string | null>(null)
const summary = ref<QuotePurchases | null>(null)
const plan = ref<QuotePurchaseSection[]>([])
const providers = ref<Provider[]>([])
const drafts = ref<Purchase[]>([])

const canCreate = computed(() => auth.can('purchases.create'))
const mode = ref<'new' | 'existing'>('new')
const modeOptions = [
  { value: 'new', label: 'Nouvel achat' },
  { value: 'existing', label: 'Achat en brouillon' },
]
const providerId = ref<number | null>(null)
const title = ref('')
const purchaseId = ref<number | null>(null)

watch(visible, async (open) => {
  if (!open) return
  loading.value = true
  error.value = null
  try {
    const [s, p, d] = await Promise.all([
      api.quotes.purchases(props.quote.id),
      canCreate.value ? api.providers.list({ per_page: 500 }) : Promise.resolve({ data: [] as Provider[] }),
      api.purchases.list({ status: 'draft', per_page: 100 }),
    ])
    summary.value = s
    plan.value = quotePurchasePlan(props.quote, s)
    providers.value = p.data.filter((x) => !x.deleted_at)
    drafts.value = d.data.filter((x) => x.can.edit)
    // Brouillon déjà commencé pour ce devis : proposé d'abord
    const own = s.purchases.find((x) => x.can_edit)
    purchaseId.value = own?.id ?? drafts.value[0]?.id ?? null
    mode.value = own || !canCreate.value ? 'existing' : 'new'
    title.value = `Devis ${props.quote.number} — ${props.quote.title}`
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
})

const draftOptions = computed(() =>
  drafts.value.map((p) => ({ value: p.id, label: `${p.number}${p.title ? ` — ${p.title}` : ''} · ${p.provider?.name ?? ''}` })),
)
const lines = computed(() => quotePurchaseLines(plan.value))
const ready = computed(() => lines.value.length > 0 && (mode.value === 'new' ? !!providerId.value : !!purchaseId.value))

function toggleSection(section: QuotePurchaseSection, on: boolean): void {
  section.rows.forEach((r) => (r.selected = on && (r.remaining > 0 || r.selected)))
}

async function submit(): Promise<void> {
  saving.value = true
  try {
    const purchase = await api.quotes.toPurchase(props.quote.id, {
      ...(mode.value === 'new' ? { provider_id: providerId.value!, title: title.value.trim() || null } : { purchase_id: purchaseId.value! }),
      lines: lines.value,
    })
    toast.add({
      severity: 'success',
      summary: `${lines.value.length} article${lines.value.length > 1 ? 's' : ''} dans l'achat ${purchase.number}`,
      detail: auth.can('costs.view') ? undefined : "Le comptable complétera les prix d'achat.",
      life: 4000,
    })
    emit('done', purchase)
    visible.value = false
    void router.push({ name: 'purchase', params: { id: purchase.id } })
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Commande impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog v-model:visible="visible" header="Commander les articles du devis" modal :style="{ width: '820px', maxWidth: '96vw' }">
    <div v-if="loading" class="center"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
    <Message v-else-if="error" severity="warn" :closable="false">{{ error }}</Message>
    <template v-else>
      <div v-if="summary?.purchases.length" class="existing muted">
        Déjà dans :
        <RouterLink v-for="p in summary.purchases" :key="p.id" :to="{ name: 'purchase', params: { id: p.id } }" class="purchase-link" @click="visible = false">
          {{ p.number }}<template v-if="p.provider"> · {{ p.provider.name }}</template>
          <Tag :value="p.status.label" severity="secondary" />
        </RouterLink>
      </div>

      <div class="target">
        <SelectButton v-if="canCreate" v-model="mode" :options="modeOptions" option-label="label" option-value="value" :allow-empty="false" />
        <template v-if="mode === 'new'">
          <Select
            v-model="providerId"
            :options="providers"
            option-label="name"
            option-value="id"
            filter
            placeholder="Fournisseur"
            class="grow"
            aria-label="Fournisseur"
          />
          <InputText v-model="title" class="full" aria-label="Objet de l'achat" placeholder="Objet de l'achat" />
        </template>
        <template v-else>
          <Select
            v-model="purchaseId"
            :options="draftOptions"
            option-label="label"
            option-value="value"
            filter
            placeholder="Achat en brouillon"
            class="grow"
            aria-label="Achat en brouillon"
            empty-message="Aucun achat en brouillon"
          />
        </template>
      </div>

      <Message v-if="!plan.length" severity="info" :closable="false">Ce devis n'a pas d'articles à commander (les forfaits ne sont pas proposés).</Message>

      <section v-for="section in plan" :key="section.sectionId" class="section">
        <header>
          <label class="all">
            <Checkbox binary :model-value="section.rows.some((r) => r.selected)" @update:model-value="toggleSection(section, !!$event)" />
            <strong>{{ section.title }}</strong>
          </label>
        </header>
        <ul>
          <li v-for="r in section.rows" :key="r.line.id" :class="{ done: !r.remaining && !r.selected }">
            <Checkbox v-model="r.selected" binary :input-id="`qp-${r.line.id}`" />
            <label :for="`qp-${r.line.id}`" class="designation">
              {{ r.line.designation }}
              <small v-if="r.line.reference" class="muted">{{ r.line.reference }}</small>
              <small v-if="r.line.article" class="muted"><i class="pi pi-box" /> {{ r.line.article.quantity }} {{ r.line.article.unit || 'u' }} en stock</small>
            </label>
            <Tag :value="r.line.category.label" severity="secondary" />
            <span class="ordered muted">
              {{ r.line.quantity }} {{ r.line.unit || 'u' }} au devis
              <template v-if="r.ordered"><br />{{ r.ordered }} déjà commandé{{ r.ordered > 1 ? 's' : '' }}</template>
            </span>
            <InputNumber
              :model-value="r.quantity"
              @update:model-value="(v: number | null) => (r.quantity = v ?? 0)"
              :min="0"
              :max-fraction-digits="2"
              :disabled="!r.selected"
              input-class="qty-input"
              :aria-label="`Quantité à commander : ${r.line.designation}`"
            />
          </li>
        </ul>
      </section>
    </template>

    <template #footer>
      <Button label="Annuler" text severity="secondary" @click="visible = false" />
      <Button
        :label="lines.length ? `Commander ${lines.length} article${lines.length > 1 ? 's' : ''}` : 'Commander'"
        icon="pi pi-shopping-cart"
        :disabled="!ready"
        :loading="saving"
        @click="submit"
      />
    </template>
  </Dialog>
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
  margin-bottom: 0.75rem;
}

.purchase-link {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}

.target {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
}

.grow {
  flex: 1;
  min-width: 14rem;
}

.full {
  width: 100%;
}

.section {
  border: 1px solid var(--p-content-border-color);
  border-radius: 8px;
  padding: 0.75rem;
  margin-bottom: 0.75rem;
}

.section header {
  margin-bottom: 0.5rem;
}

.all {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

li {
  display: grid;
  grid-template-columns: auto 1fr auto 9rem 7rem;
  align-items: center;
  gap: 0.5rem;
  padding: 0.3rem 0;
  border-top: 1px solid var(--p-content-border-color);
}

li.done {
  opacity: 0.55;
}

.designation small {
  display: block;
}

.ordered {
  text-align: right;
  font-size: 0.85rem;
}

li :deep(.qty-input) {
  width: 100%;
  text-align: right;
}

@media (max-width: 640px) {
  li {
    grid-template-columns: auto 1fr 6rem;
  }

  li :deep(.p-tag),
  .ordered {
    display: none;
  }
}
</style>
