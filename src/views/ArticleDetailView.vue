<script setup lang="ts">
import RecordPicker from '@/components/RecordPicker.vue'
import RecordPracticalTools from '@/components/practicalTools/RecordPracticalTools.vue'
import MarkdownView from '@/components/MarkdownView.vue'
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import Card from 'primevue/card'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import SelectButton from 'primevue/selectbutton'
import Slider from 'primevue/slider'
import Tabs from 'primevue/tabs'
import TabList from 'primevue/tablist'
import Tab from 'primevue/tab'
import TabPanels from 'primevue/tabpanels'
import TabPanel from 'primevue/tabpanel'
import ProgressSpinner from 'primevue/progressspinner'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import { ApiError, EUR_XOF_RATE, formatMoney, importCostCfa, IMAGE_PADDING_MAX, imagePaddingStyle, locationLabel } from '@dash4/shared'
import type { Article, ImportCostParameters, StockMovementPayload, Tool, ToolOptions } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { apiErrorMessage } from '@/utils/errors'
import AttachmentsPanel from '@/components/AttachmentsPanel.vue'
import CommentsPanel from '@/components/CommentsPanel.vue'
import ArticleFormDialog from '@/components/stock/ArticleFormDialog.vue'
import ArticlePicker from '@/components/stock/ArticlePicker.vue'
import MovementTable from '@/components/stock/MovementTable.vue'
import ImageEditorDialog from '@/components/ImageEditorDialog.vue'
import ToolFormDialog from '@/components/tools/ToolFormDialog.vue'
import ArticlePurchaseDialog from '@/components/stock/ArticlePurchaseDialog.vue'
import ArticleOffersPanel from '@/components/stock/ArticleOffersPanel.vue'
import { formatQty, stockState } from '@/utils/stock'

const props = defineProps<{ id: string }>()
const auth = useAuthStore()
const toast = useToast()
const confirm = useConfirm()
const router = useRouter()

const article = ref<Article | null>(null)
const commentsCount = ref(0)
const loading = ref(true)
const notFound = ref(false)
const busy = ref(false)
const editOpen = ref(false)
const purchaseOpen = ref(false)
const purchaseProviderId = ref<number | null>(null)
const offersCount = ref<number | null>(null)
function orderFrom(providerId: number | null): void {
  purchaseProviderId.value = providerId
  purchaseOpen.value = true
}
/** Coût ou fournisseur principal changés depuis l'onglet Fournisseurs : fiche rechargée sans tout réafficher. */
async function reloadArticle(): Promise<void> {
  try {
    article.value = await api.articles.get(Number(props.id))
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Rechargement impossible', detail: apiErrorMessage(e), life: 5000 })
  }
}
const duplicating = ref(false)
const tab = ref(useRoute().query.onglet === 'commentaires' ? 'comments' : useRoute().query.onglet === 'fournisseurs' ? 'providers' : 'movements')
const imageInput = ref<HTMLInputElement | null>(null)
const canProjects = auth.canAny(['projects.view', 'projects.view.own'])

const state = computed(() => (article.value ? stockState(article.value) : null))

async function load(): Promise<void> {
  loading.value = true
  notFound.value = false
  try {
    article.value = await api.articles.get(Number(props.id))
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 403)) notFound.value = true
    else toast.add({ severity: 'error', summary: 'Chargement impossible', detail: (e as Error).message, life: 5000 })
  } finally {
    loading.value = false
  }
}
watch(() => props.id, load, { immediate: true })

// --- Acheté hors zone CFA : prix en devise et coût réel en F CFA (taux, taxe, port) -----------
const importParams = ref<ImportCostParameters | null>(null)
const foreign = computed(() => {
  const a = article.value
  if (!a || a.foreign_price == null || !a.foreign_currency) return null
  const symbol = a.foreign_currency === 'EUR' ? '€' : '$'
  const price = `${a.foreign_price.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${symbol}`
  const p = importParams.value
  if (!p) return { price, detail: null, current: null }
  const rate = a.foreign_currency === 'EUR' ? EUR_XOF_RATE : p.rates.USD
  const current = importCostCfa(a.foreign_price, a.foreign_currency, p)
  return {
    price,
    detail: `${price} × ${rate.toLocaleString('fr-FR')} F, + ${p.tax_rate} % de taxe, + ${formatMoney(p.shipping)} de port`,
    // Taux ou frais changés depuis l'enregistrement : coût au taux du jour
    current: a.unit_cost !== undefined && Math.round(a.unit_cost) !== current ? current : null,
  }
})
watch(
  () => article.value?.foreign_price,
  async (price) => {
    if (price == null || importParams.value || !auth.can('costs.view')) return
    try {
      importParams.value = await api.articles.importCosts()
    } catch {
      importParams.value = null // le coût enregistré reste affiché, sans le détail
    }
  },
)

// --- Outillage : outils créés à partir de cet article ------------------------------------------
const canSeeTools = computed(() => auth.canAny(['tools.view', 'tools.view.own']))
const tools = ref<Tool[]>([])
const toolOptions = ref<ToolOptions | null>(null)
const toolOpen = ref(false)
const TOOL_SEVERITY: Record<string, string> = { available: 'success', lent: 'info', late: 'danger', unavailable: 'secondary' }

async function loadTools(): Promise<void> {
  if (!canSeeTools.value) return
  try {
    tools.value = await api.tools.list({ article_id: Number(props.id) })
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Outillage indisponible', detail: apiErrorMessage(e), life: 5000 })
  }
}
watch(() => props.id, loadTools, { immediate: true })

async function openToolForm(): Promise<void> {
  if (!toolOptions.value) {
    try {
      toolOptions.value = await api.tools.options()
    } catch (e) {
      toast.add({ severity: 'error', summary: 'Ouverture impossible', detail: apiErrorMessage(e), life: 5000 })
      return
    }
  }
  toolOpen.value = true
}

function toolsSaved(list: Tool[]): void {
  toast.add({ severity: 'success', summary: list.length > 1 ? `${list.length} outils ajoutés à l'outillage` : "Ajouté à l'outillage", life: 3000 })
  if (list.length === 1) void router.push({ name: 'tool', params: { id: list[0]!.id } })
  else void loadTools()
}

const errorDetail = (e: unknown) => (e instanceof ApiError ? (Object.values(e.errors)[0]?.[0] ?? e.message) : (e as Error).message)

async function run(action: () => Promise<Article>, failure = 'Modification impossible'): Promise<boolean> {
  busy.value = true
  try {
    article.value = await action()
    return true
  } catch (e) {
    toast.add({ severity: 'error', summary: failure, detail: errorDetail(e), life: 5000 })
    return false
  } finally {
    busy.value = false
  }
}

// Mouvement
const move = reactive({
  type: 'in' as StockMovementPayload['type'],
  condition: 'new' as NonNullable<StockMovementPayload['condition']>,
  quantity: 1 as number | null,
  reason: '',
  project_id: null as number | null,
})
// Stock concerné : neuf, ou occasion (déposé d'un chantier, retourné, récupéré)
const conditions = [
  { value: 'new', label: 'Neuf' },
  { value: 'used', label: 'Occasion' },
]
const stockOf = (condition: string) => (condition === 'used' ? (article.value?.used_quantity ?? 0) : (article.value?.quantity ?? 0))
const moveTypes = [
  { value: 'in', label: 'Entrée' },
  { value: 'out', label: 'Sortie' },
  { value: 'inventory', label: 'Inventaire' },
]
watch(
  () => [move.type, move.condition] as const,
  ([t, c]) => (move.quantity = t === 'inventory' ? stockOf(c) : 1),
)
function submitMove(): void {
  const a = article.value
  if (!a || move.quantity === null) return
  const payload: StockMovementPayload = {
    client_uuid: crypto.randomUUID(),
    type: move.type,
    condition: move.condition,
    quantity: move.quantity,
    reason: move.reason.trim() || null,
    project_id: move.project_id,
  }
  void run(() => api.articles.move(a.id, payload), 'Mouvement refusé').then((ok) => {
    if (!ok) return
    toast.add({
      severity: 'success',
      summary: 'Mouvement enregistré',
      detail: `${move.condition === 'used' ? "Stock d'occasion" : 'Stock neuf'} : ${formatQty(stockOf(move.condition))} ${article.value?.unit ?? ''}`,
      life: 3000,
    })
    move.reason = ''
    move.quantity = move.type === 'inventory' ? stockOf(move.condition) : 1
  })
}

// Image
// Image : chaque nouvelle image passe par l'éditeur (recadrer, pivoter…) avant l'envoi
const editorOpen = ref(false)
const editorSource = ref<Blob | null>(null)
const loadingImage = ref(false)
function onImage(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  editorSource.value = file
  editorOpen.value = true
}
/** Ouvre l'éditeur sur l'image actuelle de l'article. */
async function editImage(): Promise<void> {
  if (!article.value) return
  loadingImage.value = true
  try {
    editorSource.value = await api.articles.image(article.value.id)
    editorOpen.value = true
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Image indisponible', detail: errorDetail(e), life: 5000 })
  } finally {
    loadingImage.value = false
  }
}
async function saveImage(image: Blob): Promise<void> {
  if (!article.value) return
  const ext = image.type === 'image/webp' ? 'webp' : image.type === 'image/png' ? 'png' : 'jpg'
  if (await run(() => api.articles.uploadImage(article.value!.id, image, `image.${ext}`), 'Image refusée')) editorOpen.value = false
}

// Marge autour de la photo (photos détourées au ras du produit) : aperçu immédiat, enregistrée après 0,5 s sans changement
const imagePadding = ref(0)
let paddingTimer: ReturnType<typeof setTimeout> | undefined
watch(() => article.value?.image_padding, (value) => (imagePadding.value = value ?? 0), { immediate: true })
watch(imagePadding, (value) => {
  clearTimeout(paddingTimer)
  if (!article.value || value === article.value.image_padding) return
  paddingTimer = setTimeout(() => {
    if (article.value && value !== article.value.image_padding) {
      void run(() => api.articles.update(article.value!.id, { image_padding: value }), 'Marge non enregistrée')
    }
  }, 500)
})

// Articles liés
function setDependencies(items: Array<{ article_id: number; quantity: number }>): void {
  if (article.value) void run(() => api.articles.setDependencies(article.value!.id, items))
}
const dependencyItems = () => (article.value?.dependencies ?? []).map((d) => ({ article_id: d.id, quantity: d.quantity }))
function addDependency(dep: Article): void {
  if (dep.id === article.value?.id || article.value?.dependencies?.some((d) => d.id === dep.id)) return
  setDependencies([...dependencyItems(), { article_id: dep.id, quantity: 1 }])
}
function updateDependency(id: number, quantity: number | null): void {
  if (!quantity) return
  setDependencies(dependencyItems().map((d) => (d.article_id === id ? { ...d, quantity } : d)))
}
const removeDependency = (id: number) => setDependencies(dependencyItems().filter((d) => d.article_id !== id))

async function duplicate(): Promise<void> {
  if (!article.value) return
  duplicating.value = true
  try {
    const copy = await api.articles.duplicate(article.value.id)
    toast.add({ severity: 'success', summary: 'Article dupliqué', detail: copy.designation, life: 3000 })
    await router.push({ name: 'article', params: { id: copy.id } })
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Duplication impossible', detail: errorDetail(e), life: 5000 })
  } finally {
    duplicating.value = false
  }
}

function remove(): void {
  const a = article.value
  if (!a) return
  confirm.require({
    header: "Supprimer l'article",
    message: `Mettre « ${a.designation} » à la corbeille ? Ses mouvements restent dans l'historique.`,
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: async () => {
      await api.articles.remove(a.id)
      void router.push({ name: 'stock' })
    },
  })
}
</script>

<template>
  <div class="page">
    <div v-if="loading && !article" class="center"><ProgressSpinner /></div>
    <div v-else-if="notFound" class="center">
      <p>Cet article n'existe pas ou a été supprimé.</p>
      <RouterLink :to="{ name: 'stock' }">Retour au stock</RouterLink>
    </div>

    <template v-else-if="article">
      <section class="record-hero">

      <div class="page-header">
        <div class="title">
          <h1>{{ article.designation }}</h1>
          <Tag v-if="state" :value="state.label" :severity="state.severity" />
          <Tag v-if="!article.is_active" value="Inactif" severity="secondary" />
        </div>
        <div class="actions">
          <Button
            v-if="auth.canAny(['purchases.create', 'purchases.update']) && article.is_active"
            label="Commander"
            icon="pi pi-shopping-cart"
            @click="orderFrom(null)"
          />
          <Button v-if="auth.can('stock.create')" label="Dupliquer" icon="pi pi-copy" severity="secondary" :loading="duplicating" @click="duplicate" />
          <Button v-if="auth.can('tools.create')" label="Ajouter à l'outillage" icon="pi pi-wrench" severity="secondary" @click="openToolForm" />
          <Button v-if="article.can.update" label="Modifier" icon="pi pi-pencil" severity="secondary" @click="editOpen = true" />
          <Button v-if="article.can.delete" icon="pi pi-trash" severity="danger" outlined aria-label="Supprimer" @click="remove" />
        </div>
      </div>
      </section>
      <RecordPracticalTools type="articles" :id="article.id" />

      <div class="layout">
        <div class="main">
          <Card>
            <template #content>
              <div class="identity">
                <div class="image">
                  <img v-if="article.image_url" :src="article.image_url" :style="imagePaddingStyle(imagePadding)" alt="" loading="lazy" />
                  <i v-else class="pi pi-box" aria-hidden="true" />
                  <div v-if="article.can.update" class="image-actions">
                    <Button v-if="article.image_url" label="Modifier" icon="pi pi-pencil" size="small" text :loading="loadingImage" @click="editImage" />
                    <Button :label="article.image_url ? 'Changer' : 'Ajouter une image'" size="small" text @click="imageInput?.click()" />
                    <Button v-if="article.image_url" label="Retirer" size="small" text severity="danger" @click="run(() => api.articles.removeImage(article!.id))" />
                    <input ref="imageInput" type="file" accept="image/jpeg,image/png,image/webp" hidden @change="onImage" />
                  </div>
                  <div v-if="article.can.update && article.image_url" class="image-padding">
                    <span>Marge autour de la photo : {{ imagePadding }} %</span>
                    <Slider
                      v-model="imagePadding"
                      :min="0"
                      :max="IMAGE_PADDING_MAX"
                      :step="1"
                      aria-label="Marge autour de la photo"
                      class="slider"
                    />
                  </div>
                </div>
                <dl class="facts">
                  <dt>Référence</dt><dd>{{ article.reference ?? '—' }}</dd>
                  <dt>Code-barres</dt><dd>{{ article.barcode ?? '—' }}</dd>
                  <dt>Catégorie</dt><dd>{{ article.category.label }}</dd>
                  <dt>Marque</dt><dd><RouterLink v-if="article.brand" :to="{ name: 'brand', params: { id: article.brand.id } }">{{ article.brand.name }}</RouterLink><template v-else>—</template></dd>
                  <dt>Fournisseur</dt><dd><RouterLink v-if="article.provider" :to="{ name: 'provider', params: { id: article.provider.id } }">{{ article.provider.name }}</RouterLink><template v-else>—</template></dd>
                  <dt>Emplacement</dt><dd><RouterLink v-if="article.storage_location" :to="{ name: 'storage-location', params: { id: article.storage_location.id } }">{{ locationLabel(article.storage_location) }}</RouterLink><template v-else>—</template></dd>
                  <template v-if="article.unit_cost !== undefined && foreign">
                    <dt>Prix à l'étranger</dt><dd>{{ foreign.price }}</dd>
                    <dt>Coût réel</dt>
                    <dd>
                      <strong>{{ formatMoney(article.unit_cost) }}</strong> × {{ article.coefficient?.toLocaleString('fr-FR') }}
                      <small v-if="foreign.detail" class="muted block">{{ foreign.detail }}</small>
                      <small v-if="foreign.current !== null" class="warn block">Au taux et aux frais du jour : {{ formatMoney(foreign.current) }} (modifier l'article pour mettre à jour)</small>
                    </dd>
                  </template>
                  <template v-else-if="article.unit_cost !== undefined">
                    <dt>Coût d'achat</dt><dd>{{ formatMoney(article.unit_cost) }} × {{ article.coefficient?.toLocaleString('fr-FR') }}</dd>
                  </template>
                  <template v-if="article.unit_price !== undefined">
                    <dt>Prix de vente</dt><dd>{{ formatMoney(article.unit_price) }}</dd>
                  </template>
                </dl>
              </div>
              <MarkdownView :text="article.description" />
            </template>
          </Card>

          <Tabs v-model:value="tab">
            <TabList>
              <Tab value="movements">Mouvements</Tab>
              <Tab value="providers">Fournisseurs <span v-if="offersCount ?? article.providers_count" class="count">{{ offersCount ?? article.providers_count }}</span></Tab>
              <Tab value="dependencies">Articles liés <span v-if="article.dependencies?.length" class="count">{{ article.dependencies.length }}</span></Tab>
              <Tab value="documents">Documents</Tab>
              <Tab value="links">Liens</Tab>
              <Tab value="comments">Commentaires <span v-if="commentsCount" class="count">{{ commentsCount }}</span></Tab>
              <Tab value="notes">Notes</Tab>
            </TabList>
            <TabPanels>
              <TabPanel value="movements">
                <MovementTable :movements="article.movements ?? []" />
                <RouterLink v-if="(article.movements?.length ?? 0) >= 50" :to="{ name: 'stock-movements', query: { article_id: article.id } }" class="small">
                  Voir tout l'historique
                </RouterLink>
              </TabPanel>
              <TabPanel value="providers">
                <ArticleOffersPanel :article="article" @changed="reloadArticle" @count="offersCount = $event" @order="orderFrom" />
              </TabPanel>
              <TabPanel value="dependencies">
                <div class="panel">
                  <p class="muted small">À prévoir avec cet article (support, connecteurs…).</p>
                  <table v-if="article.dependencies?.length" class="list">
                    <thead><tr><th>Article</th><th class="num">Quantité par unité</th><th class="num">En stock</th><th v-if="article.can.update" /></tr></thead>
                    <tbody>
                      <tr v-for="d in article.dependencies" :key="d.id">
                        <td><RouterLink :to="{ name: 'article', params: { id: d.id } }">{{ d.designation }}</RouterLink></td>
                        <td class="num">
                          <InputNumber v-if="article.can.update" :model-value="d.quantity" :min="0.01" :max-fraction-digits="2" input-class="qty-input" @update:model-value="(v) => updateDependency(d.id, v)" />
                          <template v-else>{{ formatQty(d.quantity) }}</template>
                        </td>
                        <td class="num">{{ formatQty(d.stock) }} {{ d.unit ?? '' }}</td>
                        <td v-if="article.can.update"><Button icon="pi pi-times" text rounded severity="danger" aria-label="Retirer" @click="removeDependency(d.id)" /></td>
                      </tr>
                    </tbody>
                  </table>
                  <ArticlePicker v-if="article.can.update" placeholder="Ajouter un article lié" @select="addDependency" />
                </div>
              </TabPanel>
              <TabPanel value="comments"><CommentsPanel type="articles" :id="article.id" @changed="commentsCount = $event" /></TabPanel>
              <TabPanel v-for="kind in (['documents', 'links', 'notes'] as const)" :key="kind" :value="kind">
                <AttachmentsPanel :kind="kind" type="articles" :id="article.id" :can-add="article.can.update" :can-manage="article.can.delete" />
              </TabPanel>
            </TabPanels>
          </Tabs>
        </div>

        <aside class="side">
          <Card>
            <template #title>En stock</template>
            <template #content>
              <div class="stocks">
                <div class="quantity">
                  <strong :class="{ alert: article.quantity <= 0 || article.is_low }">{{ formatQty(article.quantity) }}</strong>
                  <span>{{ article.unit ?? '' }} <span class="muted">neuf</span></span>
                </div>
                <div class="quantity used" title="Matériel déjà utilisé : déposé d'un chantier, retourné, récupéré">
                  <strong>{{ formatQty(article.used_quantity ?? 0) }}</strong>
                  <span>{{ article.unit ?? '' }} <span class="muted">d'occasion</span></span>
                </div>
              </div>
              <p class="muted small">
                <template v-if="article.min_quantity !== null">Seuil d'alerte : {{ formatQty(article.min_quantity) }}</template>
                <template v-else>Pas de seuil d'alerte.</template>
                <template v-if="article.stock_value !== undefined"> · Valeur : {{ formatMoney(article.stock_value) }}</template>
              </p>

              <form v-if="article.can.move" class="move" @submit.prevent="submitMove">
                <SelectButton v-model="move.type" :options="moveTypes" option-label="label" option-value="value" :allow-empty="false" />
                <SelectButton v-model="move.condition" :options="conditions" option-label="label" option-value="value" :allow-empty="false" aria-label="Stock concerné" />
                <div class="form-field">
                  <label for="m-qty">
                    {{ move.type === 'inventory' ? 'Quantité comptée' : 'Quantité' }}{{ move.condition === 'used' ? " (occasion)" : '' }}
                  </label>
                  <InputNumber v-model="move.quantity" input-id="m-qty" :min="0" :max-fraction-digits="2" :suffix="article.unit ? ` ${article.unit}` : ''" />
                </div>
                <div class="form-field">
                  <label for="m-reason">Motif</label>
                  <InputText
                    id="m-reason"
                    v-model="move.reason"
                    :placeholder="move.type === 'out' ? 'Chantier, casse…' : move.type === 'in' ? (move.condition === 'used' ? 'Dépose chantier, retour client…' : 'Retour chantier…') : 'Inventaire'"
                  />
                </div>
                <div v-if="canProjects && move.type !== 'inventory'" class="form-field">
                  <label for="m-project">Projet</label>
                  <RecordPicker v-model="move.project_id" kind="projects" input-id="m-project" placeholder="Aucun" />
                </div>
                <Button type="submit" label="Enregistrer" icon="pi pi-check" :loading="busy" :disabled="move.quantity === null || (move.type !== 'inventory' && !move.quantity)" />
              </form>
            </template>
          </Card>
          <Card v-if="canSeeTools && (tools.length || auth.can('tools.create'))">
            <template #title>Outillage <span v-if="tools.length" class="count">{{ tools.length }}</span></template>
            <template #content>
              <ul v-if="tools.length" class="tools">
                <li v-for="t in tools" :key="t.id">
                  <RouterLink :to="{ name: 'tool', params: { id: t.id } }">
                    {{ t.code ?? t.name }}<span v-if="t.code && t.name !== article.designation" class="muted"> · {{ t.name }}</span>
                  </RouterLink>
                  <Tag :value="t.status.label" :severity="TOOL_SEVERITY[t.status.value] ?? 'secondary'" />
                </li>
              </ul>
              <p v-else class="muted small">Aucun outil créé à partir de cet article.</p>
              <Button v-if="auth.can('tools.create')" label="Ajouter à l'outillage" icon="pi pi-plus" size="small" text @click="openToolForm" />
            </template>
          </Card>
        </aside>
      </div>

    <ToolFormDialog v-model:visible="toolOpen" :tool="null" :options="toolOptions" :article="article" @saved="toolsSaved" />
    <ArticlePurchaseDialog v-model:visible="purchaseOpen" :article="article" :initial-provider-id="purchaseProviderId" @done="(p) => router.push({ name: 'purchase', params: { id: p.id } })" />
    <ArticleFormDialog v-model:visible="editOpen" :article="article" @saved="(a) => (article = { ...a })" />

      <ImageEditorDialog v-model:visible="editorOpen" :source="editorSource" :saving="busy" title="Image de l'article" @save="saveImage" />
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

.identity {
  display: flex;
  gap: 1.5rem;
  flex-wrap: wrap;
}

.image {
  width: 160px;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.image img {
  width: 160px;
  height: 160px;
  object-fit: contain;
}

.image > .pi {
  font-size: 4rem;
  color: var(--p-text-muted-color);
  padding: 2rem;
}

.image-padding {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  width: 100%;
  padding: 0.25rem 0.5rem 0;
  font-size: 0.8rem;
  color: var(--p-text-muted-color);
}

.image-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
}

.facts {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.375rem 1rem;
  margin: 0;
  /* Reste à côté de la photo même avec le détail du coût réel (le texte passe à la ligne) */
  flex: 1 1 18rem;
  min-width: 0;
}

.facts dt {
  color: var(--p-text-muted-color);
}

.facts dd {
  margin: 0;
}

.pre {
  white-space: pre-wrap;
}

.quantity {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
}

.quantity strong {
  font-size: 2.25rem;
}

.quantity strong.alert {
  color: var(--danger-text);
}

.stocks {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1.5rem;
}

.quantity.used strong {
  font-size: 1.6rem;
  color: var(--warning-text);
}

.move {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-top: 1rem;
}

.count {
  margin-left: 0.375rem;
  padding: 0 0.4rem;
  border-radius: 999px;
  background: var(--p-content-hover-background);
  font-size: 0.75rem;
}

.small {
  font-size: 0.85rem;
}

:deep(.qty-input) {
  width: 6rem;
}
.tools {
  list-style: none;
  margin: 0 0 0.5rem;
  padding: 0;
  display: grid;
  gap: 0.4rem;
}
.tools li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.block {
  display: block;
}
.warn {
  color: var(--p-orange-600, #c2410c);
}
</style>
