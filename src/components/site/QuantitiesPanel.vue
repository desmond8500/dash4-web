<script setup lang="ts">
import FormDialog from '@/components/FormDialog.vue'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import Select from 'primevue/select'
import MultiSelect from 'primevue/multiselect'
import AutoComplete from 'primevue/autocomplete'
import Message from 'primevue/message'
import Menu from 'primevue/menu'
import type { MenuItem } from 'primevue/menuitem'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import { ApiError, QUANTITY_PDF_MODES, quantityTotals, type QuantityPdfMode } from '@dash4/shared'
import type { Article, Quantity, QuantityRow, Site } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { openFile } from '@/utils/files'
import { apiErrorMessage } from '@/utils/errors'
import ArticleThumb from '@/components/stock/ArticleThumb.vue'
import { expandPlaces, placeKeyOf, placeOptions } from '@/utils/quantityPlaces'

/** Quantitatifs du chantier : lignes par niveau ou pièce (plusieurs d'un coup : une ligne par emplacement), totaux par article, transformation en devis brouillon. */
const props = defineProps<{ site: Site }>()
const auth = useAuthStore()
const router = useRouter()
const toast = useToast()
const confirm = useConfirm()

type Row = Omit<QuantityRow, 'id' | 'position' | 'level_id' | 'room_id'> & { articleRef: Article | NonNullable<QuantityRow['article']> | null; places: string[] }
const list = ref<Quantity[]>([])
const open = ref(false)
const current = ref<Quantity | null>(null)
const form = ref({ name: '', description: '', building_id: null as number | null, installed_system_id: null as number | null, rows: [] as Row[] })
const suggestions = ref<Article[]>([])
const error = ref<string | null>(null)
const saving = ref(false)
const converting = ref<number | null>(null)

const places = computed(() => placeOptions(props.site))
/** Lignes telles qu'elles seront enregistrées : une par emplacement coché. */
const expandedRows = computed(() => expandPlaces(form.value.rows, places.value))
const errorDetail = (e: unknown) => (e instanceof ApiError ? (Object.values(e.errors)[0]?.[0] ?? e.message) : (e as Error).message)

async function load(): Promise<void> {
  list.value = await api.quantities.list(props.site.project.id).catch(() => [])
}
watch(() => props.site.project.id, load, { immediate: true })

const blankRow = (): Row => ({ article_id: null, articleRef: null, designation: '', unit: null, quantity: 1, places: [], description: null })
function edit(q: Quantity | null): void {
  current.value = q
  error.value = null
  form.value = {
    name: q?.name ?? '',
    description: q?.description ?? '',
    building_id: q?.building_id ?? null,
    installed_system_id: q?.installed_system_id ?? null,
    rows: q?.rows?.map(({ level_id, room_id, ...r }) => ({ ...r, articleRef: r.article ?? null, places: [placeKeyOf({ level_id, room_id })].filter((k): k is string => !!k) })) ?? [blankRow()],
  }
  open.value = true
}

async function search(e: { query: string }): Promise<void> {
  suggestions.value = (await api.articles.list({ search: e.query, per_page: 15 }).catch(() => ({ data: [] as Article[] }))).data
}
function pickArticle(row: Row, a: Article | null): void {
  row.article_id = a?.id ?? null
  if (a) {
    row.designation = a.designation
    row.unit = a.unit ?? null
  }
}

async function save(): Promise<void> {
  const f = form.value
  if (!f.name.trim()) return void (error.value = 'Donnez un nom au quantitatif.')
  const rows = expandPlaces(f.rows.filter((r) => r.article_id || r.designation.trim()), places.value).map((r) => ({
    article_id: r.article_id, designation: r.designation.trim(), unit: r.unit, quantity: r.quantity || 0, level_id: r.level_id, room_id: r.room_id, description: r.description,
  }))
  saving.value = true
  try {
    const payload = { name: f.name.trim(), description: f.description.trim() || null, building_id: f.building_id, installed_system_id: f.installed_system_id, rows }
    const saved = current.value ? await api.quantities.update(current.value.id, payload) : await api.quantities.create(props.site.project.id, payload)
    current.value = saved
    open.value = false
    await load()
  } catch (e) {
    error.value = errorDetail(e)
  } finally {
    saving.value = false
  }
}

// PDF sans prix : fusionné, détaillé par niveau, ou les deux
const pdfMenu = ref<InstanceType<typeof Menu> | null>(null)
const pdfFor = ref<Quantity | null>(null)
const exporting = ref<number | null>(null)
const pdfItems: MenuItem[] = QUANTITY_PDF_MODES.map((m) => ({ label: m.label, icon: 'pi pi-file-pdf', command: () => void exportPdf(m.value) }))
function openPdfMenu(event: Event, q: Quantity): void {
  pdfFor.value = q
  pdfMenu.value?.toggle(event)
}
async function exportPdf(mode: QuantityPdfMode): Promise<void> {
  const q = pdfFor.value
  if (!q) return
  exporting.value = q.id
  try {
    openFile(await api.quantities.pdf(q.id, mode))
  } catch (e) {
    toast.add({ severity: 'error', summary: 'PDF impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    exporting.value = null
  }
}

async function toQuote(q: Quantity): Promise<void> {
  converting.value = q.id
  try {
    const quote = await api.quantities.toQuote(q.id)
    toast.add({ severity: 'success', summary: 'Devis créé', detail: quote.number ?? quote.title, life: 3000 })
    void router.push({ name: 'quote', params: { id: quote.id } })
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Devis impossible', detail: errorDetail(e), life: 6000 })
  } finally {
    converting.value = null
  }
}
function remove(q: Quantity): void {
  confirm.require({
    header: 'Supprimer le quantitatif',
    message: `Supprimer « ${q.name} » ?`,
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: async () => {
      await api.quantities.remove(q.id)
      await load()
    },
  })
}
</script>

<template>
  <div class="quantities">
    <div class="head">
      <span class="grow muted">Comptez le matériel pièce par pièce, puis faites-en un devis : une ligne par article, prix repris du stock.</span>
      <Button v-if="props.site.can.create" label="Nouveau quantitatif" icon="pi pi-plus" size="small" @click="edit(null)" />
    </div>
    <p v-if="!list.length" class="muted">Aucun quantitatif.</p>
    <div v-for="q in list" :key="q.id" class="card">
      <div class="row">
        <button type="button" class="link grow" @click="edit(q)"><strong>{{ q.name }}</strong></button>
        <router-link v-if="q.quote" :to="{ name: 'quote', params: { id: q.quote.id } }" class="small">Devis {{ q.quote.number ?? q.quote.title }}</router-link>
        <Button
          label="PDF"
          icon="pi pi-file-pdf"
          size="small"
          text
          aria-haspopup="true"
          aria-controls="qty-pdf-menu"
          :loading="exporting === q.id"
          :disabled="!q.rows?.length"
          @click="(e) => openPdfMenu(e, q)"
        />
        <Button v-if="auth.can('quotes.create')" label="Créer le devis" icon="pi pi-file" size="small" text :loading="converting === q.id" @click="toQuote(q)" />
        <Button v-if="props.site.can.delete" icon="pi pi-trash" text rounded size="small" severity="danger" aria-label="Supprimer" @click="remove(q)" />
      </div>
      <p class="small muted totals">
        <template v-for="(t, i) in quantityTotals(q.rows ?? [])" :key="i">{{ i ? ' · ' : '' }}{{ t.quantity }}{{ t.unit ? ` ${t.unit}` : ' ×' }} {{ t.designation }}</template>
      </p>
    </div>

    <Menu id="qty-pdf-menu" ref="pdfMenu" :model="pdfItems" popup />

    <FormDialog v-model:visible="open" :header="current ? current.name : 'Nouveau quantitatif'" modal :style="{ width: '900px' }" :breakpoints="{ '940px': '96vw' }">
      <form id="qty-form" class="form-grid" @submit.prevent="save">
        <Message v-if="error" class="form-field--full" severity="error" :closable="false">{{ error }}</Message>
        <div class="form-field"><label for="q-name">Nom</label><InputText id="q-name" v-model="form.name" placeholder="Détection incendie bâtiment A" /></div>
        <div v-if="props.site.systems.length" class="form-field">
          <label for="q-sys">Système</label>
          <Select id="q-sys" v-model="form.installed_system_id" :options="[{ id: null, name: '—' }, ...props.site.systems]" option-label="name" option-value="id" />
        </div>
        <div class="form-field form-field--full">
          <table class="list rows">
            <thead><tr><th>Article / désignation</th><th style="width:110px">Quantité</th><th style="width:80px">Unité</th><th style="width:260px">Emplacement(s)</th><th /></tr></thead>
            <tbody>
              <tr v-for="(r, i) in form.rows" :key="i">
                <td>
                  <div class="article-cell">
                  <ArticleThumb v-if="r.articleRef?.image_url" :url="r.articleRef.image_url" :padding="r.articleRef.image_padding" />
                  <AutoComplete v-if="auth.can('stock.view')" v-model="r.articleRef" :suggestions="suggestions" option-label="designation" placeholder="Article du stock" fluid @complete="search" @option-select="(e) => pickArticle(r, e.value)" @clear="pickArticle(r, null)" />
                  </div>
                  <InputText v-model="r.designation" placeholder="Désignation" fluid class="designation" />
                </td>
                <td><InputNumber v-model="r.quantity" :min="0" :max-fraction-digits="2" fluid /></td>
                <td><InputText v-model="r.unit" placeholder="u, m…" fluid /></td>
                <td>
                  <MultiSelect v-model="r.places" :options="places" option-label="label" option-value="key" filter fluid display="comma" :max-selected-labels="2" selected-items-label="{0} emplacements" placeholder="—" aria-label="Niveaux ou pièces" />
                  <small v-if="r.places.length > 1" class="muted">{{ r.places.length }} lignes, une par emplacement</small>
                </td>
                <td><Button icon="pi pi-times" text rounded severity="secondary" aria-label="Retirer" @click="form.rows.splice(i, 1)" /></td>
              </tr>
            </tbody>
          </table>
          <Button label="Ajouter une ligne" icon="pi pi-plus" text size="small" @click="form.rows.push(blankRow())" />
        </div>
        <p v-if="form.rows.some((r) => r.places.length)" class="form-field--full small muted">
          Total : <template v-for="(t, i) in quantityTotals(expandedRows)" :key="i">{{ i ? ' · ' : '' }}{{ t.quantity }} {{ t.designation || '—' }}</template>
        </p>
      </form>
      <template #footer>
        <Button label="Annuler" text severity="secondary" @click="open = false" />
        <Button v-if="!current || props.site.can.manage" label="Enregistrer" icon="pi pi-check" type="submit" form="qty-form" :loading="saving" />
      </template>
    </FormDialog>
  </div>
</template>

<style scoped>
.article-cell {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.article-cell > :last-child {
  flex: 1;
  min-width: 0;
}

.quantities {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.head,
.row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.card {
  border: 1px solid var(--p-content-border-color);
  border-radius: 6px;
  padding: 0.5rem 0.75rem;
}

.totals {
  margin: 0.25rem 0 0;
}

.rows td {
  vertical-align: top;
}

.designation {
  margin-top: 0.25rem;
}

.grow {
  flex: 1;
}

.small {
  font-size: 0.85rem;
}

.link {
  background: none;
  border: 0;
  padding: 0;
  color: var(--p-primary-color);
  cursor: pointer;
  font: inherit;
  text-align: left;
}
</style>
