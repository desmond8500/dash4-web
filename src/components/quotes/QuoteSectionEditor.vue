<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import Textarea from 'primevue/textarea'
import MarkdownEditor from '@/components/MarkdownEditor.vue'
import Select from 'primevue/select'
import Button from 'primevue/button'
import Menu from 'primevue/menu'
import ToggleSwitch from 'primevue/toggleswitch'
import Dialog from 'primevue/dialog'
import { useRouter } from 'vue-router'
import { formatMoney, imagePaddingStyle, QUOTE_LINE_CATEGORY_LABELS } from '@dash4/shared'
import type { Currency, QuoteLine, QuoteLineCategory, QuoteLinePayload, QuoteSection } from '@dash4/shared'
import { DEFAULT_COEFFICIENT, hasPurchasableLines, hasQuantities, linePrice, sectionSummary, sortedByCategory } from '@/utils/quotes'
import { useAuthStore } from '@/stores/auth'
import ArticlePicker from '@/components/stock/ArticlePicker.vue'
import type { Article } from '@dash4/shared'

/**
 * Une section du devis et ses lignes, modifiables sur place.
 * Chaque changement part tout de suite à l'API, qui renvoie le devis recalculé.
 */
const props = defineProps<{
  section: QuoteSection
  sections: QuoteSection[]
  editable: boolean
  editPrices: boolean
  showPrices: boolean
  /** Le texte de proposition technique reste modifiable sur un devis accepté. */
  canEditProposal: boolean
  canSaveTemplate: boolean
  currency: Currency
  first: boolean
  last: boolean
  /** Formulaires des lignes ouverts (réglage général du devis ; chaque section peut le changer). */
  forms?: boolean
  /** Lier une ligne à un article du stock (aussi sur un devis accepté). */
  canLink?: boolean
  /** Peut copier la section vers d'autres devis (même si ce devis n'est plus modifiable). */
  canDuplicate?: boolean
  /** Peut réordonner les lignes, même sur un devis accepté, facturé, refusé… (l'ordre ne change aucun montant). */
  canOrder?: boolean
  /** Peut commander les articles de la section (droits sur les achats). */
  canPurchase?: boolean
}>()
const emit = defineEmits<{
  updateSection: [payload: { title?: string; is_visible?: boolean }]
  removeSection: []
  moveSection: [direction: -1 | 1]
  addLine: [payload: QuoteLinePayload]
  updateLine: [lineId: number, payload: Partial<QuoteLinePayload>]
  removeLine: [lineId: number]
  orderLines: [ids: number[]]
  saveProposal: [text: string | null]
  saveAsTemplate: []
  /** Dupliquer la section : dans ce devis, ou dans d'autres devis. */
  duplicate: [where: 'here' | 'others']
  linkArticle: [lineId: number, articleId: number | null]
  /** Quantitatif de la section, sans prix ni forfaits. */
  exportQuantities: [format: 'pdf' | 'csv']
  /** Commander les articles de cette section (choix des lignes dans la fenêtre). */
  purchase: []
}>()
const purchasable = computed(() => !!props.canPurchase && hasPurchasableLines(props.section))

const router = useRouter()

/** Section réduite en carte résumé (lignes par catégorie, sous-total) ; le parent garde l'état par devis. */
const collapsed = defineModel<boolean>('collapsed', { default: false })
const summary = computed(() => sectionSummary(props.section.lines))
const qtyLabel = (v: number) => v.toLocaleString('fr-FR', { maximumFractionDigits: 2 })
/** Premières désignations, pour reconnaître la section d'un coup d'œil. */
const firstDesignations = computed(() => props.section.lines.slice(0, 3).map((l) => l.designation.split('\n')[0]).join(' · '))
function toggleCollapsed(): void {
  if (fullscreen.value) fullscreen.value = false
  collapsed.value = !collapsed.value
}

// Lecture ou formulaires : en lecture, les lignes sont un tableau simple, plus lisible
const formsOpen = ref(props.forms ?? false)

// Section en plein écran, pour lire et modifier les longues sections confortablement (Échap pour sortir)
const fullscreen = ref(false)
function onKey(e: KeyboardEvent): void {
  if (e.key === 'Escape' && fullscreen.value && !document.querySelector('.p-dialog-mask, .p-overlay-mask')) fullscreen.value = false
}
watch(fullscreen, (on) => {
  document.body.classList.toggle('no-scroll', on)
  if (on) window.addEventListener('keydown', onKey)
  else window.removeEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  if (fullscreen.value) document.body.classList.remove('no-scroll')
})
// En-tête du tableau collant : quand le tableau tient en largeur, il colle en haut de la page (ou sous le titre
// de la section en plein écran) ; sinon le tableau défile dans la carte, en-tête collé en haut de cette zone.
const tableWrap = ref<HTMLElement | null>(null)
const sectionHead = ref<HTMLElement | null>(null)
const tableFits = ref(true)
const headHeight = ref(0)
let resizer: ResizeObserver | null = null
function measure(): void {
  const wrap = tableWrap.value
  const table = wrap?.querySelector('table')
  if (wrap && table) tableFits.value = table.offsetWidth <= wrap.clientWidth + 1
  headHeight.value = sectionHead.value?.offsetHeight ?? 0
}
function observe(): void {
  if (typeof ResizeObserver === 'undefined') return
  resizer?.disconnect()
  resizer = new ResizeObserver(measure)
  for (const el of [tableWrap.value, tableWrap.value?.querySelector('table'), sectionHead.value]) if (el) resizer.observe(el)
  measure()
}
onMounted(observe)
onBeforeUnmount(() => resizer?.disconnect())
watch(fullscreen, () => nextTick(measure))
// Section agrandie : le tableau vient d'apparaître, on le mesure de nouveau
watch(() => collapsed.value, (c) => { if (!c) void nextTick(observe) })
// En plein écran, la section défile et son titre colle à -1rem : l'en-tête du tableau se place juste dessous
const stickyTop = computed(() => (fullscreen.value && tableFits.value ? `${Math.max(0, headHeight.value - 16)}px` : '0px'))
watch(() => props.forms, (v) => (formsOpen.value = v ?? false))
const showForms = computed(() => props.editable && formsOpen.value)
/** Devis figé : seules les flèches et le tri par catégorie restent, en lecture. */
const orderOnly = computed(() => !props.editable && !!props.canOrder)
const hasActions = computed(() => props.editable || props.canLink || orderOnly.value)
const columns = computed(() => 5 + (props.editPrices ? 2 : 0) + (props.showPrices ? 2 : 0) + (hasActions.value ? 1 : 0))

// Article du stock lié : photo à gauche, fiche dans un nouvel onglet
const articleHref = (id: number) => router.resolve({ name: 'article', params: { id } }).href
const linkFor = ref<QuoteLine | null>(null)
function pickLinked(article: Article): void {
  if (linkFor.value) emit('linkArticle', linkFor.value.id, article.id)
  linkFor.value = null
}

const categories = (Object.entries(QUOTE_LINE_CATEGORY_LABELS) as Array<[QuoteLineCategory, string]>).map(
  ([value, label]) => ({ value, label }),
)

const title = ref(props.section.title)
watch(() => props.section.title, (t) => (title.value = t))

// Proposition technique de la section
const proposal = ref(props.section.proposal ?? '')
const proposalOpen = ref(!!props.section.proposal)
watch(() => props.section.proposal, (p) => (proposal.value = p ?? ''))
function saveProposal(): void {
  const text = proposal.value.trim()
  if (text === (props.section.proposal ?? '').trim()) return
  emit('saveProposal', text || null)
}

// Copie modifiable des lignes, remise à jour à chaque réponse de l'API
type Draft = { designation: string; reference: string; category: QuoteLineCategory; unit: string; quantity: number; unit_cost: number; coefficient: number }
const drafts = ref<Record<number, Draft>>({})
watch(
  () => props.section.lines,
  (lines) => {
    drafts.value = Object.fromEntries(
      lines.map((l) => [
        l.id,
        {
          designation: l.designation,
          reference: l.reference ?? '',
          category: l.category.value,
          unit: l.unit ?? '',
          quantity: l.quantity,
          unit_cost: l.unit_cost ?? 0,
          coefficient: l.coefficient ?? 1,
        },
      ]),
    )
  },
  { immediate: true, deep: true },
)

/**
 * InputNumber (quantité, coût, coefficient) reformate sa valeur affichée au blur ;
 * la mise à jour du v-model peut arriver juste après l'évènement blur. On attend donc
 * le prochain tick pour être sûr de lire la valeur définitive avant de comparer/sauver.
 */
async function save(line: QuoteLine, field: keyof Draft): Promise<void> {
  await nextTick()
  const draft = drafts.value[line.id]
  if (!draft) return
  const value = draft[field]
  const current: Record<keyof Draft, unknown> = {
    designation: line.designation,
    reference: line.reference ?? '',
    category: line.category.value,
    unit: line.unit ?? '',
    quantity: line.quantity,
    unit_cost: line.unit_cost ?? 0,
    coefficient: line.coefficient ?? 1,
  }
  if (value === current[field]) return
  if (field === 'designation' && !String(value).trim()) {
    draft.designation = line.designation
    return
  }
  const payload: Partial<QuoteLinePayload> =
    field === 'reference' || field === 'unit'
      ? { [field]: String(value).trim() || null }
      : field === 'designation'
        ? { designation: String(value).trim() }
        : { [field]: value }
  emit('updateLine', line.id, payload)
}

function preview(line: QuoteLine): { unitPrice: number; total: number } {
  const d = drafts.value[line.id]
  if (!d || !props.editPrices) return { unitPrice: line.unit_price ?? 0, total: line.line_total ?? 0 }
  return linePrice(d.unit_cost, d.coefficient, d.quantity)
}

// Nouvelle ligne
const canPickArticle = useAuthStore().can('stock.view')
/** Article du stock : la ligne reprend sa désignation, sa catégorie, son coût et son coefficient. */
function addArticle(article: Article): void {
  emit('addLine', { article_id: article.id, quantity: newLine.value.quantity || 1 })
}

const newLine = ref({ designation: '', quantity: 1, unit_cost: 0, coefficient: DEFAULT_COEFFICIENT, category: 'other' as QuoteLineCategory })
function add(): void {
  if (!newLine.value.designation.trim()) return
  emit('addLine', {
    designation: newLine.value.designation.trim(),
    quantity: newLine.value.quantity,
    category: newLine.value.category,
    ...(props.editPrices ? { unit_cost: newLine.value.unit_cost, coefficient: newLine.value.coefficient } : {}),
  })
  newLine.value = { ...newLine.value, designation: '', quantity: 1, unit_cost: 0 }
}

function move(index: number, direction: -1 | 1): void {
  const ids = props.section.lines.map((l) => l.id)
  const target = index + direction
  if (target < 0 || target >= ids.length) return
  ;[ids[index], ids[target]] = [ids[target]!, ids[index]!]
  emit('orderLines', ids)
}

// Dupliquer la section et son contenu : dans ce devis (s'il est modifiable) ou dans d'autres devis
const duplicateMenu = ref<InstanceType<typeof Menu> | null>(null)
const duplicateItems = computed(() => [
  ...(props.editable ? [{ label: 'Dans ce devis', icon: 'pi pi-clone', command: () => emit('duplicate', 'here') }] : []),
  { label: "Dans d'autres devis…", icon: 'pi pi-copy', command: () => emit('duplicate', 'others') },
])

// Quantitatif de la section (sans forfaits ni main-d'œuvre) : PDF ou tableur
const quantitiesMenu = ref<InstanceType<typeof Menu> | null>(null)
const quantitiesItems = [
  { label: 'PDF', icon: 'pi pi-file-pdf', command: () => emit('exportQuantities', 'pdf') },
  { label: 'Tableur (CSV)', icon: 'pi pi-file-excel', command: () => emit('exportQuantities', 'csv') },
]
const canExportQuantities = computed(() => hasQuantities(props.section.lines))

/** Une ligne qui reprend un devis regroupé se modifie depuis ce devis, pas dans le devis groupé. */
function lineEditable(line: QuoteLine): boolean {
  return props.editable && !line.source_quote_id
}

// Menu d'une ligne : déplacer vers une autre section, supprimer
const menu = ref<InstanceType<typeof Menu> | null>(null)
const menuItems = ref<Array<Record<string, unknown>>>([])
function openMenu(event: Event, line: QuoteLine): void {
  const others = props.sections.filter((s) => s.id !== props.section.id)
  menuItems.value = [
    ...(line.article ? [{ label: "Voir l'article du stock", icon: 'pi pi-external-link', command: () => window.open(articleHref(line.article!.id), '_blank') }] : []),
    ...(props.canLink
      ? [
          { label: line.article ? 'Lier à un autre article…' : 'Lier à un article du stock…', icon: 'pi pi-link', command: () => (linkFor.value = line) },
          ...(line.article ? [{ label: "Délier l'article", icon: 'pi pi-times', command: () => emit('linkArticle', line.id, null) }] : []),
        ]
      : []),
    ...(lineEditable(line) && others.length
      ? [{ label: 'Déplacer vers', items: others.map((s) => ({ label: s.title, command: () => emit('updateLine', line.id, { quote_section_id: s.id }) })) }]
      : []),
    ...(lineEditable(line) ? [{ label: 'Supprimer la ligne', icon: 'pi pi-trash', command: () => emit('removeLine', line.id) }] : []),
    ...(line.source_quote_id ? [{ label: 'Ouvrir le devis regroupé', icon: 'pi pi-external-link', command: () => void router.push({ name: 'quote', params: { id: line.source_quote_id! } }) }] : []),
  ]
  menu.value?.toggle(event)
}

/** Trie les lignes par catégorie ; rien n'est envoyé si l'ordre est déjà le bon. */
const alreadySorted = computed(() => {
  const ids = props.section.lines.map((l) => l.id)
  return sortedByCategory(props.section.lines).every((id, i) => id === ids[i])
})
function sortByCategory(): void {
  if (!alreadySorted.value) emit('orderLines', sortedByCategory(props.section.lines))
}

const subtotal = computed(() => props.section.lines.reduce((sum, l) => sum + preview(l).total, 0))
const money = (v: number) => formatMoney(v, props.currency)
</script>

<template>
  <Teleport to="body" :disabled="!fullscreen">
  <section class="quote-section" :class="{ hidden: !props.section.is_visible, fullscreen, collapsed }">
    <header ref="sectionHead">
      <Button
        :icon="collapsed ? 'pi pi-chevron-right' : 'pi pi-chevron-down'"
        text
        rounded
        size="small"
        severity="secondary"
        class="collapse-toggle"
        :aria-expanded="!collapsed"
        :aria-label="collapsed ? 'Agrandir la section' : 'Réduire la section'"
        :title="collapsed ? 'Agrandir pour tout voir' : 'Réduire en carte résumé'"
        @click="toggleCollapsed"
      />
      <InputText
        v-model="title"
        class="title"
        :disabled="!props.editable"
        aria-label="Titre de la section"
        @change="title.trim() ? emit('updateSection', { title: title.trim() }) : (title = props.section.title)"
      />
      <label v-if="props.editable" class="visible">
        <ToggleSwitch
          :model-value="props.section.is_visible"
          @update:model-value="(v: boolean) => emit('updateSection', { is_visible: v })"
        />
        {{ props.section.is_visible ? 'Imprimée et comptée' : 'Masquée' }}
      </label>
      <span v-if="props.showPrices" class="subtotal">{{ money(subtotal) }}</span>
      <template v-if="!collapsed">
      <Button
        v-if="props.editable"
        :icon="formsOpen ? 'pi pi-eye' : 'pi pi-pencil'"
        :label="formsOpen ? 'Lecture' : 'Modifier les lignes'"
        :severity="formsOpen ? 'secondary' : undefined"
        text
        size="small"
        :aria-pressed="formsOpen"
        title="Afficher ou masquer les formulaires des lignes"
        @click="formsOpen = !formsOpen"
      />
      <Button
        :icon="fullscreen ? 'pi pi-window-minimize' : 'pi pi-window-maximize'"
        text
        rounded
        size="small"
        severity="secondary"
        :aria-label="fullscreen ? 'Quitter le plein écran' : 'Afficher la section en plein écran'"
        :title="fullscreen ? 'Quitter le plein écran (Échap)' : 'Plein écran'"
        @click="fullscreen = !fullscreen"
      />
      <Button
        icon="pi pi-list"
        text
        rounded
        size="small"
        severity="secondary"
        aria-label="Quantitatif de la section"
        aria-haspopup="true"
        :disabled="!canExportQuantities"
        :title="canExportQuantities ? 'Quantitatif de la section (sans forfaits ni main-d\'œuvre)' : 'Aucune ligne de matériel dans cette section'"
        @click="quantitiesMenu?.toggle($event)"
      />
      <Menu ref="quantitiesMenu" :model="quantitiesItems" popup />
      <Button
        v-if="purchasable"
        icon="pi pi-shopping-cart"
        text
        rounded
        size="small"
        severity="secondary"
        aria-label="Commander les articles de la section"
        title="Commander les articles de la section (choix des articles)"
        @click="emit('purchase')"
      />
      <Button
        v-if="(props.editable && showForms) || orderOnly"
        icon="pi pi-sort-amount-down"
        label="Trier par catégorie"
        text
        size="small"
        :disabled="props.section.lines.length < 2 || alreadySorted"
        title="Centrale, organes, câble, accessoires, main-d'œuvre, autre"
        @click="sortByCategory"
      />
      <template v-if="props.editable && showForms">
        <Button v-if="props.canSaveTemplate" icon="pi pi-bookmark" text rounded size="small" title="Enregistrer comme modèle" aria-label="Enregistrer comme modèle" :disabled="!props.section.lines.length" @click="emit('saveAsTemplate')" />
        <Button icon="pi pi-arrow-up" text rounded size="small" :disabled="props.first" aria-label="Monter la section" @click="emit('moveSection', -1)" />
        <Button icon="pi pi-arrow-down" text rounded size="small" :disabled="props.last" aria-label="Descendre la section" @click="emit('moveSection', 1)" />
        <Button icon="pi pi-trash" text rounded size="small" severity="danger" aria-label="Supprimer la section" @click="emit('removeSection')" />
      </template>
      <template v-if="props.canDuplicate">
        <Button icon="pi pi-clone" text rounded size="small" title="Dupliquer la section" aria-label="Dupliquer la section" aria-haspopup="true" @click="duplicateMenu?.toggle($event)" />
        <Menu ref="duplicateMenu" :model="duplicateItems" popup />
      </template>
      </template>
    </header>

    <!-- Section réduite : carte résumé ; un clic l'agrandit -->
    <div
      v-if="collapsed"
      class="summary"
      role="button"
      tabindex="0"
      title="Agrandir pour tout voir"
      @click="toggleCollapsed"
      @keydown.enter.prevent="toggleCollapsed"
      @keydown.space.prevent="toggleCollapsed"
    >
      <template v-if="props.section.lines.length">
        <div class="summary-chips">
          <span class="chip total">{{ props.section.lines.length }} ligne{{ props.section.lines.length > 1 ? 's' : '' }}</span>
          <span v-for="g in summary" :key="g.category" class="chip" :class="g.category">
            {{ g.label }} <b>{{ qtyLabel(g.quantity) }}{{ g.unit ? ` ${g.unit}` : '' }}</b>
            <small v-if="g.lines > 1">({{ g.lines }} lignes)</small>
          </span>
          <span v-if="props.section.proposal" class="chip proposal"><i class="pi pi-book" aria-hidden="true" /> Proposition technique</span>
        </div>
        <p class="summary-preview">{{ firstDesignations }}<template v-if="props.section.lines.length > 3"> …</template></p>
      </template>
      <p v-else class="summary-preview">Aucune ligne.</p>
      <span class="summary-expand"><i class="pi pi-angle-down" aria-hidden="true" /> Agrandir</span>
    </div>

    <template v-else>

    <div ref="tableWrap" class="table-wrap" :class="{ fits: tableFits }" :style="{ '--sticky-top': stickyTop }">
    <table class="lines stack-mobile">
      <thead>
        <tr>
          <th class="thumb-col" aria-label="Article" />
          <th>Désignation</th>
          <th style="width: 9rem">Catégorie</th>
          <th style="width: 6.5rem">Quantité</th>
          <th style="width: 4.5rem">Unité</th>
          <template v-if="props.editPrices">
            <th style="width: 8.5rem">Coût unitaire</th>
            <th style="width: 6rem">Coef.</th>
          </template>
          <template v-if="props.showPrices">
            <th class="num" style="width: 8rem">Prix unitaire</th>
            <th class="num" style="width: 9rem">Montant</th>
          </template>
          <th v-if="hasActions" :style="{ width: showForms || orderOnly ? '6.5rem' : '2.5rem' }" />
        </tr>
      </thead>
      <tbody>
        <tr v-for="(line, index) in props.section.lines" :key="line.id" :class="{ zero: !line.quantity || !preview(line).unitPrice }">
          <td class="thumb-col">
            <a
              v-if="line.article"
              :href="articleHref(line.article.id)"
              target="_blank"
              rel="noopener"
              class="thumb"
              :class="{ deleted: line.article.deleted }"
              :title="`${line.article.designation}${line.article.reference ? ` — ${line.article.reference}` : ''} · voir l'article du stock`"
            >
              <img v-if="line.article.image_url" :src="line.article.image_url" :style="imagePaddingStyle(line.article.image_padding)" :alt="line.article.designation" loading="lazy" />
              <i v-else class="pi pi-box" aria-hidden="true" />
            </a>
            <button v-else-if="props.canLink" type="button" class="thumb empty-thumb" title="Lier à un article du stock" aria-label="Lier à un article du stock" @click="linkFor = line">
              <i class="pi pi-link" aria-hidden="true" />
            </button>
          </td>
          <template v-if="!showForms">
            <td>
              <div class="read-designation">{{ line.designation }}</div>
              <div v-if="line.reference" class="read-ref muted">{{ line.reference }}</div>
              <div v-if="line.article" class="read-article">
                <i class="pi pi-box" aria-hidden="true" /> {{ line.article.reference || line.article.designation }}
                <span v-if="line.article.deleted" class="muted">(retiré du stock)</span>
                <span v-else class="muted">· {{ line.article.quantity }} {{ line.article.unit || 'u' }} en stock</span>
              </div>
            </td>
            <td><span class="read-cat">{{ line.category.label }}</span></td>
            <td class="num">{{ line.quantity }}</td>
            <td>{{ line.unit || 'u' }}</td>
            <template v-if="props.editPrices">
              <td class="num muted">{{ money(line.unit_cost ?? 0) }}</td>
              <td class="num muted">× {{ line.coefficient }}</td>
            </template>
            <template v-if="props.showPrices">
              <td class="num">{{ money(line.unit_price ?? 0) }}</td>
              <td class="num strong">{{ money(line.line_total ?? 0) }}</td>
            </template>
            <td v-if="hasActions" class="actions">
              <template v-if="orderOnly">
                <Button icon="pi pi-angle-up" text rounded size="small" :disabled="index === 0" aria-label="Monter" @click="move(index, -1)" />
                <Button icon="pi pi-angle-down" text rounded size="small" :disabled="index === props.section.lines.length - 1" aria-label="Descendre" @click="move(index, 1)" />
              </template>
              <Button v-if="props.editable || props.canLink" icon="pi pi-ellipsis-v" text rounded size="small" aria-label="Plus d'actions" @click="openMenu($event, line)" />
            </td>
          </template>
          <template v-else-if="drafts[line.id]">
            <td>
              <InputText v-model="drafts[line.id]!.designation" class="full" :disabled="!lineEditable(line)" @change="save(line, 'designation')" />
              <Textarea
                v-model="drafts[line.id]!.reference"
                class="full ref"
                rows="1"
                auto-resize
                placeholder="Référence, marque, détail…"
                :disabled="!lineEditable(line)"
                @change="save(line, 'reference')"
              />
            </td>
            <td>
              <Select
                v-model="drafts[line.id]!.category"
                :options="categories"
                option-label="label"
                option-value="value"
                class="full"
                :disabled="!lineEditable(line)"
                @change="save(line, 'category')"
              />
            </td>
            <td>
              <InputNumber
                v-model="drafts[line.id]!.quantity"
                :min="0"
                :max-fraction-digits="2"
                class="full"
                input-class="num-input"
                :disabled="!lineEditable(line)"
                @blur="save(line, 'quantity')"
              />
            </td>
            <td>
              <InputText v-model="drafts[line.id]!.unit" class="full" placeholder="u" :disabled="!lineEditable(line)" @change="save(line, 'unit')" />
            </td>
            <template v-if="props.editPrices">
              <td>
                <InputNumber
                  v-model="drafts[line.id]!.unit_cost"
                  :min="0"
                  :max-fraction-digits="2"
                  class="full"
                  input-class="num-input"
                  :disabled="!lineEditable(line)"
                  @blur="save(line, 'unit_cost')"
                />
              </td>
              <td>
                <InputNumber
                  v-model="drafts[line.id]!.coefficient"
                  :min="0"
                  :max-fraction-digits="4"
                  class="full"
                  input-class="num-input"
                  :disabled="!lineEditable(line)"
                  @blur="save(line, 'coefficient')"
                />
              </td>
            </template>
            <template v-if="props.showPrices">
              <td class="num">{{ money(preview(line).unitPrice) }}</td>
              <td class="num strong">{{ money(preview(line).total) }}</td>
            </template>
            <td v-if="props.editable" class="actions">
              <Button icon="pi pi-angle-up" text rounded size="small" :disabled="index === 0" aria-label="Monter" @click="move(index, -1)" />
              <Button icon="pi pi-angle-down" text rounded size="small" :disabled="index === props.section.lines.length - 1" aria-label="Descendre" @click="move(index, 1)" />
              <Button icon="pi pi-ellipsis-v" text rounded size="small" aria-label="Plus d'actions" @click="openMenu($event, line)" />
            </td>
          </template>
        </tr>
        <tr v-if="!props.section.lines.length">
          <td :colspan="columns" class="muted empty">
            Aucune ligne dans cette section.
            <Button v-if="props.editable && !showForms" label="Ajouter des lignes" icon="pi pi-plus" text size="small" @click="formsOpen = true" />
          </td>
        </tr>
      </tbody>
      <tfoot v-if="showForms">
        <tr class="new-line">
          <td />
          <td>
            <InputText v-model="newLine.designation" class="full" placeholder="Nouvelle ligne : désignation, puis Entrée" @keydown.enter.prevent="add" />
          </td>
          <td>
            <Select v-model="newLine.category" :options="categories" option-label="label" option-value="value" class="full" />
          </td>
          <td><InputNumber v-model="newLine.quantity" :min="0" :max-fraction-digits="2" class="full" input-class="num-input" @keydown.enter.prevent="add" /></td>
          <td />
          <template v-if="props.editPrices">
            <td><InputNumber v-model="newLine.unit_cost" :min="0" :max-fraction-digits="2" class="full" input-class="num-input" @keydown.enter.prevent="add" /></td>
            <td><InputNumber v-model="newLine.coefficient" :min="0" :max-fraction-digits="4" class="full" input-class="num-input" @keydown.enter.prevent="add" /></td>
          </template>
          <template v-if="props.showPrices">
            <td class="num muted">{{ money(linePrice(newLine.unit_cost, newLine.coefficient, newLine.quantity).unitPrice) }}</td>
            <td />
          </template>
          <td><Button icon="pi pi-plus" size="small" aria-label="Ajouter la ligne" :disabled="!newLine.designation.trim()" @click="add" /></td>
        </tr>
        <tr v-if="canPickArticle" class="new-line">
          <td />
          <td :colspan="columns - 1">
            <ArticlePicker placeholder="… ou choisir un article du stock (quantité ci-dessus)" @select="addArticle" />
          </td>
        </tr>
      </tfoot>
    </table>
    </div>
    <div class="proposal">
      <button v-if="!proposalOpen" type="button" class="link small" @click="proposalOpen = true">
        <i class="pi pi-align-left" aria-hidden="true" /> {{ props.canEditProposal ? 'Ajouter la proposition technique de cette section' : '' }}
      </button>
      <template v-else>
        <label class="muted small" :for="`proposal-${props.section.id}`">Proposition technique</label>
        <MarkdownEditor
          :id="`proposal-${props.section.id}`"
          v-model="proposal"
          rows="2"
          auto-resize
          class="full"
          placeholder="Décrivez la solution : matériel, fonctionnement, garanties… (imprimé dans la proposition technique)"
          :disabled="!props.canEditProposal"
          @change="saveProposal"
        />
      </template>
    </div>
    <p v-if="props.editable && !props.editPrices" class="muted hint">
      Vous rédigez les lignes ; le chiffrage (coût et coefficient) revient à un commercial ou au manager.
    </p>
    <Menu ref="menu" :model="menuItems" popup />
    <Dialog :visible="!!linkFor" header="Lier à un article du stock" modal :style="{ width: '520px' }" @update:visible="(v) => !v && (linkFor = null)">
      <p class="muted small">
        Ligne « {{ linkFor?.designation }} » : la ligne garde sa désignation et ses prix ; l'article sert à consulter sa fiche et sa photo.
      </p>
      <ArticlePicker placeholder="Rechercher un article (désignation, référence)…" @select="pickLinked" />
    </Dialog>
    </template>
  </section>
  </Teleport>
</template>

<style scoped>
.quote-section {
  border: 1px solid var(--p-content-border-color);
  border-radius: 10px;
  padding: 0.75rem;
  background: var(--p-content-background);
  min-width: 0;
}

/* Section réduite : carte résumé */
.quote-section.collapsed {
  padding-bottom: 0.6rem;
}

.collapse-toggle {
  flex: none;
}

.summary {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin-top: 0.4rem;
  padding: 0.6rem 0.75rem;
  border-radius: 8px;
  background: var(--p-content-hover-background);
  cursor: pointer;
  transition: box-shadow 0.15s;
}

.summary:hover,
.summary:focus-visible {
  box-shadow: inset 0 0 0 1px var(--p-primary-color);
  outline: none;
}

.summary-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
}

/* Pastilles du résumé : une seule ligne chacune, hauteur fixe, catégorie signalée par un point de couleur */
.chip {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  gap: 0.35rem;
  height: 1.6rem;
  padding: 0 0.6rem;
  border-radius: 999px;
  font-size: 0.8rem;
  line-height: 1;
  white-space: nowrap;
  border: 1px solid var(--p-content-border-color);
  background: var(--p-content-background);
}

.chip small {
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
}

.chip i {
  font-size: 0.8rem;
}

.chip.total {
  font-weight: 600;
  border-color: color-mix(in srgb, var(--p-primary-color) 40%, var(--p-content-border-color));
  color: var(--p-primary-color);
}

.chip.central::before,
.chip.device::before,
.chip.cable::before,
.chip.accessory::before,
.chip.service::before {
  content: '';
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  flex: 0 0 auto;
  background: var(--chip-color);
}

.chip.central { --chip-color: var(--p-blue-500); }
.chip.device { --chip-color: var(--p-teal-500); }
.chip.cable { --chip-color: var(--p-orange-500); }
.chip.accessory { --chip-color: var(--p-purple-500); }
.chip.service { --chip-color: var(--p-gray-500); }

.chip.proposal {
  color: var(--p-primary-color);
  border-color: color-mix(in srgb, var(--p-primary-color) 40%, var(--p-content-border-color));
}

.summary-preview {
  margin: 0;
  font-size: 0.82rem;
  color: var(--p-text-muted-color);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.summary-expand {
  align-self: flex-end;
  font-size: 0.75rem;
  color: var(--p-primary-color);
}

/* Plein écran : la section occupe toute la fenêtre (les fenêtres PrimeVue, à partir de 1100, restent au-dessus) */
.quote-section.fullscreen {
  position: fixed;
  inset: 0;
  z-index: 1000;
  border-radius: 0;
  border: none;
  padding: 1rem 1.5rem;
  overflow: auto;
  opacity: 1;
}

/* Le tableau défile dans la carte au lieu d'en déborder (en-tête collé en haut de cette zone) ;
   s'il tient en largeur, la zone ne défile plus et l'en-tête colle en haut de la page */
.table-wrap {
  overflow: auto;
  max-width: 100%;
  max-height: calc(100vh - 7rem);
}
.table-wrap.fits {
  overflow: visible;
  max-height: none;
}

/* Téléphone : chaque ligne en carte (voir style.css), vignette à côté de la désignation */
@media (max-width: 640px) {
  .table-wrap {
    overflow: visible;
    max-height: none;
  }

  .lines.stack-table > tbody > tr:not(:has(> td.empty)) {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    column-gap: 0.6rem;
  }

  .lines.stack-table > tbody > tr > td {
    grid-column: 1 / -1;
  }

  .lines.stack-table > tbody > tr > td.thumb-col {
    grid-column: 1;
    grid-row: 1;
    align-self: start;
    padding-bottom: 0.45rem !important;
    border-bottom: 1px solid var(--p-content-border-color) !important;
    margin-bottom: 0.2rem;
  }

  .lines.stack-table > tbody > tr > td.thumb-col:empty {
    display: none;
  }

  .lines.stack-table > tbody > tr > td:nth-child(2) {
    grid-column: 2;
    grid-row: 1;
    flex-direction: column;
    align-items: stretch;
    text-align: left;
    font-weight: 600;
    padding-bottom: 0.45rem !important;
    border-bottom: 1px solid var(--p-content-border-color) !important;
    margin-bottom: 0.2rem;
  }

  .lines.stack-table > tbody > tr > td.thumb-col:empty + td {
    grid-column: 1 / -1;
  }

  .lines.stack-table > tbody > tr > td:nth-child(2)::before {
    display: none;
  }

  /* Saisie d'une nouvelle ligne : champs les uns sous les autres */
  .lines.stack-table > tfoot > tr.new-line {
    flex-direction: column;
    align-items: stretch;
    gap: 0.4rem;
    padding: 0.6rem 0.85rem;
    border: 1px dashed var(--p-content-border-color);
    border-radius: 12px;
  }

  .lines.stack-table > tfoot > tr.new-line > td {
    display: block;
  }
}

.lines thead th {
  position: sticky;
  top: var(--sticky-top, 0px);
  z-index: 1;
  background: var(--p-content-background);
  box-shadow: inset 0 -1px 0 var(--p-content-border-color);
}

.quote-section.hidden {
  opacity: 0.6;
  border-style: dashed;
}

header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
}

.fullscreen header {
  position: sticky;
  top: -1rem;
  z-index: 2;
  background: var(--p-content-background);
  padding: 0.5rem 0;
}

.title {
  flex: 1 1 14rem;
  min-width: 10rem;
  font-weight: 600;
}

.visible {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.8rem;
  color: var(--p-text-muted-color);
  white-space: nowrap;
}

.subtotal {
  font-weight: 600;
  white-space: nowrap;
}

.lines {
  width: 100%;
  min-width: 44rem;
  border-collapse: collapse;
}

.lines th:nth-child(2) {
  min-width: 14rem;
}

.lines th {
  text-align: left;
  font-size: 0.75rem;
  text-transform: uppercase;
  color: var(--p-text-muted-color);
  padding: 0.25rem;
}

.lines td {
  padding: 0.25rem;
  vertical-align: top;
}

.lines tbody tr + tr td {
  border-top: 1px solid var(--p-content-border-color);
}

.num {
  text-align: right;
  white-space: nowrap;
  padding-top: 0.6rem !important;
}

.strong {
  font-weight: 600;
}

.full {
  width: 100%;
}

.thumb-col {
  width: 3.25rem;
}
.thumb {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 6px;
  border: 1px solid var(--p-content-border-color);
  background: #fff;
  color: var(--p-text-muted-color);
  overflow: hidden;
  text-decoration: none;
}
.thumb img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.thumb.deleted {
  opacity: 0.5;
}
.empty-thumb {
  border-style: dashed;
  background: none;
  cursor: pointer;
  opacity: 0.5;
}
.empty-thumb:hover {
  opacity: 1;
  color: var(--p-primary-color);
  border-color: var(--p-primary-color);
}
.read-designation {
  font-weight: 600;
  padding-top: 0.35rem;
}
.read-ref {
  font-size: 0.8rem;
  white-space: pre-line;
}
.read-article {
  font-size: 0.75rem;
  color: var(--p-primary-color);
  margin-top: 0.125rem;
}
.read-cat {
  display: inline-block;
  padding-top: 0.35rem;
  font-size: 0.85rem;
}
.small {
  font-size: 0.85rem;
}

.ref {
  margin-top: 0.25rem;
  font-size: 0.8rem;
}

.zero td {
  color: var(--p-text-muted-color);
}

.actions {
  white-space: nowrap;
}

.new-line td {
  padding-top: 0.5rem;
  border-top: 2px solid var(--p-content-border-color);
}

.empty {
  padding: 0.75rem 0.25rem;
}

.proposal {
  margin-top: 0.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  align-items: flex-start;
}

.proposal :deep(textarea) {
  width: 100%;
}

.hint {
  font-size: 0.8rem;
  margin: 0.5rem 0 0;
}

:deep(.num-input) {
  text-align: right;
  width: 100%;
}
</style>
