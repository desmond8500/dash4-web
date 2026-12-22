<script setup lang="ts">
import { latest, useListQuery } from '@/composables/useListQuery'
import RowLink from '@/components/RowLink.vue'
import PageHero from '@/components/PageHero.vue'
import StatTile from '@/components/StatTile.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import DataTable, { type DataTablePageEvent, type DataTableRowClickEvent } from 'primevue/datatable'
import Column from 'primevue/column'
import Tag from 'primevue/tag'
import InputText from 'primevue/inputtext'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import Paginator, { type PageState } from 'primevue/paginator'
import Button from 'primevue/button'
import Menu from 'primevue/menu'
import ToggleButton from 'primevue/togglebutton'
import { formatDate } from '@/utils/projects'
import { useToast } from 'primevue/usetoast'
import { ApiError, formatMoney, imagePaddingStyle, QUOTE_LINE_CATEGORY_LABELS } from '@dash4/shared'
import type { Article, QuoteLineCategory, StockSummary } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import ArticleFormDialog from '@/components/stock/ArticleFormDialog.vue'
import { formatQty, stockState } from '@/utils/stock'

const auth = useAuthStore()
const toast = useToast()
const router = useRouter()
const route = useRoute()

const articles = ref<Article[]>([])
const summary = ref<StockSummary | null>(null)

// Raccourcis vers les pages voisines du stock, regroupés dans un menu pour garder l'en-tête court
const gotoMenu = ref<InstanceType<typeof Menu> | null>(null)
const gotoItems = computed(() => [
  { label: 'Emplacements', icon: 'pi pi-map-marker', command: () => router.push({ name: 'storage-locations' }) },
  { label: 'Mouvements', icon: 'pi pi-history', command: () => router.push({ name: 'stock-movements' }) },
  ...(auth.canAny(['tools.view', 'tools.view.own']) ? [{ label: 'Outillage', icon: 'pi pi-wrench', command: () => router.push({ name: 'tools' }) }] : []),
  { label: 'Fournisseurs et marques', icon: 'pi pi-truck', command: () => router.push({ name: 'providers' }) },
  { label: 'Icônes des plans', icon: 'pi pi-th-large', command: () => router.push({ name: 'plan-icons' }) },
])
const total = ref(0)
const loading = ref(false)
const createOpen = ref(false)
const categories = [
  { value: null, label: 'Toutes catégories' },
  ...(Object.entries(QUOTE_LINE_CATEGORY_LABELS) as Array<[QuoteLineCategory, string]>).map(([value, label]) => ({ value, label })),
]
const filters = reactive({
  scope: 'active' as 'active' | 'low' | 'inactive',
  search: '',
  category: null as QuoteLineCategory | null,
  provider_id: route.query.provider_id ? Number(route.query.provider_id) : undefined,
  withoutImage: route.query.photo === 'sans',
  // Seulement les articles qui ont du stock d'occasion
  used: route.query.etat === 'occasion',
  page: 1,
  per_page: 50,
})
useListQuery(filters, () => load(), { defaults: { provider_id: undefined, withoutImage: false, used: false }, only: ['scope', 'search', 'category', 'provider_id', 'page', 'per_page'], numbers: ['provider_id'] })
const last = latest()
const showPrices = auth.can('prices.view')
const showCosts = auth.can('costs.view')

// Affichage en liste (tableau) ou en carte (grille avec photos), gardé d'une visite à l'autre
const DISPLAY_KEY = 'dash4.stock.display'
const display = ref<'list' | 'card'>(localStorage.getItem(DISPLAY_KEY) === 'card' ? 'card' : 'list')
watch(display, (v) => localStorage.setItem(DISPLAY_KEY, v))

// Ordre de la liste, gardé d'une visite à l'autre : désignation, ou date d'ajout
type Sort = 'designation' | 'recent' | 'oldest'
const SORT_KEY = 'dash4.stock.sort'
const SORTS: Array<{ value: Sort; label: string }> = [
  { value: 'designation', label: 'Désignation (A → Z)' },
  { value: 'recent', label: 'Ajoutés récemment' },
  { value: 'oldest', label: 'Ajoutés en premier' },
]
const storedSort = localStorage.getItem(SORT_KEY)
const sort = ref<Sort>(SORTS.some((s) => s.value === storedSort) ? (storedSort as Sort) : 'designation')
watch(sort, (v) => localStorage.setItem(SORT_KEY, v))
const byDate = () => sort.value !== 'designation'

async function load(): Promise<void> {
  loading.value = true
  const current = last()
  try {
    const result = await api.articles.list({
      search: filters.search || undefined,
      category: filters.category ?? undefined,
      provider_id: filters.provider_id,
      low: filters.scope === 'low',
      active: filters.scope !== 'inactive',
      without_image: filters.withoutImage || undefined,
      used: filters.used || undefined,
      sort: sort.value,
      page: filters.page,
      per_page: filters.per_page,
    })
    if (!current()) return
    articles.value = result.data
    total.value = result.meta.total
  } catch (e) {
    if (!current()) return
    toast.add({ severity: 'error', summary: 'Chargement impossible', detail: e instanceof ApiError ? e.message : undefined, life: 5000 })
  } finally {
    if (current()) loading.value = false
  }
}

let timer: ReturnType<typeof setTimeout> | undefined
watch(
  () => filters.search,
  () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      filters.page = 1
      void load()
    }, 300)
  },
)
watch(
  () => [filters.scope, filters.category, filters.withoutImage, filters.used, sort.value],
  () => {
    filters.page = 1
    void load()
  },
)

function onPage(event: DataTablePageEvent | PageState): void {
  filters.page = event.page + 1
  filters.per_page = event.rows
  void load()
}

const open = (event: DataTableRowClickEvent) => router.push({ name: 'article', params: { id: (event.data as Article).id } })

onMounted(() => {
  void load()
  api.articles.summary().then((s) => (summary.value = s)).catch(() => undefined)
})
</script>

<template>
  <div class="page">
    <PageHero title="Stock" subtitle="Articles, quantités, seuils d'alerte et emplacements du magasin." icon="pi pi-box">
      <template #actions>
        <Button label="Aller à" icon="pi pi-angle-down" icon-pos="right" severity="secondary" outlined aria-haspopup="true" aria-controls="stock-goto" @click="(e) => gotoMenu?.toggle(e)" />
        <Menu id="stock-goto" ref="gotoMenu" :model="gotoItems" popup />
        <Button v-if="auth.can('stock.create')" label="Nouvel article" icon="pi pi-plus" @click="createOpen = true" />
      </template>
      <template v-if="summary" #stats>
        <StatTile :value="summary.articles" label="Articles actifs" icon="pi pi-box" clickable :active="filters.scope === 'active'" @click="filters.scope = 'active'" />
        <StatTile :value="summary.low" label="Stock bas" icon="pi pi-exclamation-triangle" :tone="summary.low ? 'orange' : 'green'" clickable :active="filters.scope === 'low'" @click="filters.scope = 'low'" />
        <StatTile :value="summary.out" label="En rupture" icon="pi pi-ban" :tone="summary.out ? 'red' : 'green'" />
        <StatTile v-if="summary.stock_value !== undefined" :value="formatMoney(summary.stock_value)" label="Valeur du stock (coût)" icon="pi pi-wallet" tone="gold" />
      </template>
    </PageHero>

    <div class="filters">
      <SelectButton
        v-model="filters.scope"
        :options="[{ v: 'active', l: 'Actifs' }, { v: 'low', l: 'Stock bas' }, { v: 'inactive', l: 'Inactifs' }]"
        option-label="l"
        option-value="v"
        :allow-empty="false"
      />
      <Select v-model="filters.category" aria-label="Catégorie" :options="categories" option-label="label" option-value="value" placeholder="Toutes catégories" />
      <Select v-model="sort" :options="SORTS" option-label="label" option-value="value" aria-label="Trier les articles">
        <template #value="{ value }"><i class="pi pi-sort-alt" aria-hidden="true" /> {{ SORTS.find((s) => s.value === value)?.label }}</template>
      </Select>
      <ToggleButton
        v-model="filters.withoutImage"
        on-label="Sans photo"
        off-label="Sans photo"
        on-icon="pi pi-image"
        off-icon="pi pi-image"
        :title="filters.withoutImage ? 'Afficher tous les articles' : 'Seulement les articles sans photo'"
      />
      <ToggleButton
        v-model="filters.used"
        on-label="Occasion"
        off-label="Occasion"
        on-icon="pi pi-replay"
        off-icon="pi pi-replay"
        :title="filters.used ? 'Afficher tous les articles' : 'Seulement les articles qui ont du stock d’occasion'"
      />
      <IconField>
        <InputIcon class="pi pi-search" />
        <InputText v-model="filters.search" placeholder="Désignation, référence, code-barres, marque" class="search" />
      </IconField>
      <span v-if="filters.provider_id" class="muted">Un seul fournisseur · <a href="#" @click.prevent="(filters.provider_id = undefined), load()">tous</a></span>
      <span class="spacer" />
      <SelectButton
        v-model="display"
        :options="[{ v: 'list', i: 'pi pi-bars' }, { v: 'card', i: 'pi pi-th-large' }]"
        option-value="v"
        :allow-empty="false"
        aria-label="Affichage"
      >
        <template #option="{ option }"><i :class="option.i" :title="option.v === 'list' ? 'Liste' : 'Carte'" /></template>
      </SelectButton>
    </div>

    <template v-if="display === 'card'">
      <div class="cards">
        <button v-for="a in articles" :key="a.id" type="button" class="article-card" @click="router.push({ name: 'article', params: { id: a.id } })">
          <div class="card-image">
            <img v-if="a.image_url" :src="a.image_url" :style="imagePaddingStyle(a.image_padding)" :alt="a.designation" loading="lazy" />
            <i v-else class="pi pi-box" aria-hidden="true" />
          </div>
          <div class="card-body">
            <strong>{{ a.designation }}</strong>
            <span class="muted small">{{ [a.reference, a.brand?.name, a.category.label].filter(Boolean).join(' · ') }}</span>
            <span v-if="byDate() && a.created_at" class="muted small">Ajouté le {{ formatDate(a.created_at) }}</span>
            <div class="card-foot">
              <Tag :value="stockState(a).label" :severity="stockState(a).severity" />
              <span class="muted">{{ formatQty(a.quantity) }} {{ a.unit ?? '' }}</span>
              <span v-if="a.used_quantity" class="used-qty" title="Stock d'occasion">+ {{ formatQty(a.used_quantity) }} occ.</span>
            </div>
            <div v-if="showPrices" class="muted small">{{ formatMoney(a.unit_price ?? 0) }}</div>
          </div>
        </button>
      </div>
      <p v-if="!loading && !articles.length" class="muted">{{ filters.used ? "Aucun article d'occasion en stock." : filters.withoutImage ? 'Tous les articles ont une photo.' : 'Aucun article.' }}</p>
      <Paginator v-if="total > filters.per_page" :rows="filters.per_page" :first="(filters.page - 1) * filters.per_page" :total-records="total" :rows-per-page-options="[50, 100]" @page="onPage" />
    </template>

    <DataTable
      v-else
      :value="articles"
      :loading="loading"
      lazy
      paginator
      :rows="filters.per_page" :first="(filters.page - 1) * filters.per_page"
      :total-records="total"
      :rows-per-page-options="[50, 100]"
      data-key="id"
      row-hover
      class="clickable"
      @row-click="open"
      @page="onPage"
    >
      <template #empty>{{ filters.used ? "Aucun article d'occasion en stock." : filters.withoutImage ? 'Tous les articles ont une photo.' : 'Aucun article.' }}</template>
      <Column header="" style="width: 3.5rem">
        <template #body="{ data }">
          <img v-if="data.image_url" :src="data.image_url" :style="imagePaddingStyle(data.image_padding)" alt="" class="thumb" loading="lazy" />
          <i v-else class="pi pi-box thumb-empty" aria-hidden="true" />
        </template>
      </Column>
      <Column header="Article">
        <template #body="{ data }">
          <div class="title">
            <strong><RowLink :to="{ name: 'article', params: { id: data.id } }">{{ data.designation }}</RowLink></strong>
            <span class="muted">
              {{ [data.reference, data.brand?.name, data.category.label].filter(Boolean).join(' · ') }}
            </span>
            <span v-if="byDate() && data.created_at" class="muted small">Ajouté le {{ formatDate(data.created_at) }}</span>
          </div>
        </template>
      </Column>
      <Column header="Emplacement" style="width: 9rem">
        <template #body="{ data }">{{ data.location ?? '' }}</template>
      </Column>
      <Column header="Stock" class="num" style="width: 9rem">
        <template #body="{ data }">
          <strong>{{ formatQty(data.quantity) }}</strong> {{ data.unit ?? '' }}
          <div v-if="data.used_quantity" class="used-qty" title="Stock d'occasion">+ {{ formatQty(data.used_quantity) }} d'occasion</div>
          <div v-if="data.min_quantity !== null" class="muted small">seuil {{ formatQty(data.min_quantity) }}</div>
        </template>
      </Column>
      <Column header="État" style="width: 7rem">
        <template #body="{ data }"><Tag :value="stockState(data).label" :severity="stockState(data).severity" /></template>
      </Column>
      <Column v-if="showCosts" header="Coût" class="num" style="width: 8rem">
        <template #body="{ data }">
          {{ formatMoney(data.unit_cost ?? 0) }}
          <small v-if="data.foreign_price != null" class="muted foreign-price">{{ data.foreign_price.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) }} {{ data.foreign_currency === 'USD' ? '$' : '€' }}</small>
        </template>
      </Column>
      <Column v-if="showPrices" header="Prix de vente" class="num" style="width: 8rem">
        <template #body="{ data }">{{ formatMoney(data.unit_price ?? 0) }}</template>
      </Column>
    </DataTable>

    <ArticleFormDialog v-model:visible="createOpen" @saved="(a) => router.push({ name: 'article', params: { id: a.id } })" />
  </div>
</template>

<style scoped>
.used-qty {
  font-size: 0.8rem;
  color: var(--warning-text);
  font-weight: 600;
}

.header-actions {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 0.75rem;
}

.kpi {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.875rem 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  background: var(--p-content-background);
  color: inherit;
  font: inherit;
  text-align: left;
}

button.kpi {
  cursor: pointer;
}

.kpi strong {
  font-size: 1.25rem;
}

.kpi.alert strong {
  color: var(--danger-text);
}

.filters {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
  align-items: center;
}

.search {
  min-width: 18rem;
}

.spacer {
  flex: 1;
}

.clickable :deep(tbody tr) {
  cursor: pointer;
}

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 0.75rem;
}

.article-card {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.75rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  background: var(--p-content-background);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.article-card:hover {
  background: var(--p-content-hover-background);
}

.card-image {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100px;
  border-radius: 0.375rem;
  background: var(--p-content-hover-background);
}

.card-image img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

.card-image > .pi {
  font-size: 2rem;
  color: var(--p-text-muted-color);
}

.card-body {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
}

.card-body strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.title {
  display: flex;
  flex-direction: column;
}

.thumb {
  width: 2.5rem;
  height: 2.5rem;
  object-fit: contain;
  border-radius: 0.25rem;
}

.thumb-empty {
  font-size: 1.25rem;
  color: var(--p-text-muted-color);
}

.small {
  font-size: 0.8rem;
}

:deep(td.num),
:deep(th.num) {
  text-align: right;
  white-space: nowrap;
}
.foreign-price {
  display: block;
}
</style>
