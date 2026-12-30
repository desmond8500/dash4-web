<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue'
import Textarea from 'primevue/textarea'
import { applyMarkdown, continueList, enterInTable, indentList, insertTable, moveInTable, type MarkdownAction, type MarkdownEdit } from '@dash4/shared'
import MarkdownView from '@/components/MarkdownView.vue'
import { liveMarkdownPreview, setLiveMarkdownPreview } from '@/utils/markdownEditor'

/**
 * Zone de texte avec mise en forme Markdown : barre d'outils (gras, italique, titre, listes, case à cocher,
 * citation, lien, tableau), aperçu, et aperçu « en direct » sous la zone (mis en forme pendant la saisie).
 * Comme dans VS Code : Entrée dans une liste reprend la puce (une puce vide arrête la liste),
 * Tab / Maj+Tab décalent les éléments de liste. Dans un tableau : Tab passe à la cellule suivante, Entrée ajoute une ligne.
 * Les attributs (id, rows, placeholder, fluid…) vont à la zone de texte.
 */
defineOptions({ inheritAttrs: false })
const model = defineModel<string | null | undefined>()
const props = withDefaults(defineProps<{ disabled?: boolean; autoResize?: boolean }>(), { disabled: false, autoResize: true })

const root = ref<HTMLElement | null>(null)
const preview = ref(false)
const empty = computed(() => !(model.value ?? '').trim())

const tools: { action: MarkdownAction; icon?: string; text?: string; title: string }[] = [
  { action: 'bold', text: 'G', title: 'Gras (Ctrl+B)' },
  { action: 'italic', text: 'I', title: 'Italique (Ctrl+I)' },
  { action: 'heading', icon: 'pi pi-hashtag', title: 'Titre' },
  { action: 'ul', icon: 'pi pi-list', title: 'Liste à puces' },
  { action: 'ol', text: '1.', title: 'Liste numérotée' },
  { action: 'task', icon: 'pi pi-check-square', title: 'Liste de cases à cocher' },
  { action: 'quote', icon: 'pi pi-comment', title: 'Citation' },
  { action: 'link', icon: 'pi pi-link', title: 'Lien' },
]

function element(): HTMLTextAreaElement | null {
  return root.value?.querySelector('textarea') ?? null
}

/**
 * Remplace le texte comme le ferait une saisie (la touche Ctrl+Z annule le changement et l'événement
 * « change » part bien à la sortie du champ) ; à défaut, change directement la valeur.
 */
async function replace(el: HTMLTextAreaElement | null, before: string, result: MarkdownEdit): Promise<void> {
  // Seul le curseur bouge (Tab dans un tableau)
  if (el && before === result.text) {
    el.setSelectionRange(result.start, result.end)
    return
  }
  if (el) {
    let head = 0
    while (head < before.length && head < result.text.length && before[head] === result.text[head]) head++
    let tail = 0
    while (tail < before.length - head && tail < result.text.length - head && before[before.length - 1 - tail] === result.text[result.text.length - 1 - tail]) tail++
    const inserted = result.text.slice(head, result.text.length - tail)
    el.focus()
    el.setSelectionRange(head, before.length - tail)
    const done = inserted ? document.execCommand('insertText', false, inserted) : document.execCommand('delete')
    if (done && el.value === result.text) {
      model.value = el.value
      el.setSelectionRange(result.start, result.end)
      return
    }
  }
  model.value = result.text
  await nextTick()
  el?.focus()
  el?.setSelectionRange(result.start, result.end)
}

async function apply(action: MarkdownAction): Promise<void> {
  const el = element()
  const text = model.value ?? ''
  await replace(el, text, applyMarkdown(text, el?.selectionStart ?? text.length, el?.selectionEnd ?? text.length, action))
}

// Tableau : une grille pour choisir sa taille (souris, ou flèches et Entrée)
const TABLE_COLUMNS = 6
const TABLE_ROWS = 6
const tableOpen = ref(false)
const tableSize = reactive({ columns: 3, rows: 2 })
const sizeLabel = (columns: number, rows: number) => `${columns} colonne${columns > 1 ? 's' : ''} × ${rows} ligne${rows > 1 ? 's' : ''}`

function focusSize(): void {
  void nextTick(() => root.value?.querySelector<HTMLElement>('.md-grid [tabindex="0"]')?.focus())
}

function toggleTable(e: MouseEvent): void {
  tableOpen.value = !tableOpen.value
  Object.assign(tableSize, { columns: 3, rows: 2 })
  // Ouvert au clavier : la grille prend le curseur
  if (tableOpen.value && e.detail === 0) focusSize()
}

function onGridKeydown(e: KeyboardEvent): void {
  const [dc, dr] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0]
  if (e.key === 'Escape') {
    // Ferme la grille, pas la fenêtre qui contient l'éditeur
    e.stopPropagation()
    tableOpen.value = false
    element()?.focus()
  } else if (dc || dr) {
    e.preventDefault()
    tableSize.columns = Math.min(TABLE_COLUMNS, Math.max(1, tableSize.columns + dc!))
    tableSize.rows = Math.min(TABLE_ROWS, Math.max(1, tableSize.rows + dr!))
    focusSize()
  }
}

async function addTable(columns: number, rows: number): Promise<void> {
  tableOpen.value = false
  const el = element()
  const text = model.value ?? ''
  await replace(el, text, insertTable(text, el?.selectionEnd ?? text.length, columns, rows))
}

function onKeydown(e: KeyboardEvent): void {
  // Touche déjà prise par la page (ex. choix d'une mention @ dans les commentaires)
  if (e.defaultPrevented) return
  const el = e.target as HTMLTextAreaElement
  const text = model.value ?? ''
  // Listes : Entrée reprend la puce, Tab / Maj+Tab décalent
  if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing) {
    const result =
      e.key === 'Enter' && !e.shiftKey
        ? (enterInTable(text, el.selectionStart, el.selectionEnd) ?? continueList(text, el.selectionStart, el.selectionEnd))
        : e.key === 'Tab'
          ? (moveInTable(text, el.selectionStart, e.shiftKey) ?? indentList(text, el.selectionStart, el.selectionEnd, e.shiftKey))
          : null
    if (result) {
      e.preventDefault()
      void replace(el, text, result)
    }
    return
  }
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return
  const key = e.key.toLowerCase()
  if (key === 'b' || key === 'i') {
    e.preventDefault()
    void apply(key === 'b' ? 'bold' : 'italic')
  }
}
</script>

<template>
  <div ref="root" class="md-editor" :class="{ disabled: props.disabled }">
    <div v-if="!props.disabled" class="md-toolbar" role="toolbar" aria-label="Mise en forme">
      <template v-if="!preview">
        <button v-for="t in tools" :key="t.action" type="button" class="md-tool" :title="t.title" :aria-label="t.title" @mousedown.prevent @click="apply(t.action)">
          <i v-if="t.icon" :class="t.icon" aria-hidden="true" />
          <span v-else :class="{ b: t.action === 'bold', i: t.action === 'italic' }">{{ t.text }}</span>
        </button>
        <button type="button" class="md-tool" :class="{ active: tableOpen }" title="Tableau" aria-label="Tableau" :aria-expanded="tableOpen" @mousedown.prevent @click="toggleTable">
          <i class="pi pi-table" aria-hidden="true" />
        </button>
      </template>
      <span class="md-spacer" />
      <button
        v-if="!preview"
        type="button"
        class="md-tool md-preview-toggle"
        :class="{ active: liveMarkdownPreview }"
        :aria-pressed="liveMarkdownPreview"
        title="Afficher le texte mis en forme sous la zone, pendant la saisie (réglage gardé pour toutes les zones de texte)"
        @mousedown.prevent
        @click="setLiveMarkdownPreview(!liveMarkdownPreview)"
      >
        <i class="pi pi-eye" aria-hidden="true" /> En direct
      </button>
      <button type="button" class="md-tool md-preview-toggle" :aria-pressed="preview" @click="((preview = !preview), (tableOpen = false))">
        {{ preview ? 'Modifier' : 'Aperçu' }}
      </button>
    </div>
    <div v-if="tableOpen && !props.disabled" class="md-grid" role="group" aria-label="Taille du tableau" @mousedown.prevent @keydown="onGridKeydown">
      <div v-for="r in TABLE_ROWS" :key="r" class="md-grid-row">
        <button
          v-for="c in TABLE_COLUMNS"
          :key="c"
          type="button"
          :class="{ on: c <= tableSize.columns && r <= tableSize.rows }"
          :tabindex="c === tableSize.columns && r === tableSize.rows ? 0 : -1"
          :aria-label="sizeLabel(c, r)"
          @mouseenter="Object.assign(tableSize, { columns: c, rows: r })"
          @click="addTable(c, r)"
        />
      </div>
      <span class="muted">{{ sizeLabel(tableSize.columns, tableSize.rows) }}</span>
    </div>
    <div v-if="preview" class="md-preview">
      <MarkdownView v-if="!empty" :text="model" />
      <span v-else class="muted">Rien à afficher.</span>
    </div>
    <Textarea
      v-show="!preview"
      v-model="model"
      v-bind="$attrs"
      :disabled="props.disabled"
      :auto-resize="props.autoResize"
      @keydown="onKeydown"
    />
    <div v-if="liveMarkdownPreview && !preview && !props.disabled && !empty" class="md-live" aria-live="off">
      <MarkdownView :text="model" />
    </div>
  </div>
</template>

<style scoped>
.md-editor {
  display: flex;
  flex-direction: column;
  width: 100%;
}
.md-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.125rem;
  padding: 0.125rem 0;
}
.md-tool {
  border: none;
  background: none;
  color: var(--p-text-muted-color);
  border-radius: 4px;
  padding: 0.25rem 0.4rem;
  font-size: 0.8rem;
  line-height: 1;
  cursor: pointer;
}
.md-tool:hover {
  background: var(--p-content-hover-background);
  color: var(--p-text-color);
}
.md-tool.active {
  color: var(--p-primary-color);
}
.md-grid {
  align-self: flex-start;
  margin-bottom: 0.375rem;
  padding: 0.5rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 6px;
  background: var(--p-content-background);
  font-size: 0.8rem;
}
.md-grid-row {
  display: flex;
}
.md-grid-row button {
  width: 1.75rem;
  height: 1.5rem;
  margin: 1px;
  padding: 0;
  border: 1px solid var(--p-content-border-color);
  border-radius: 3px;
  background: none;
  cursor: pointer;
}
.md-grid-row button.on {
  border-color: var(--p-primary-color);
  background: color-mix(in srgb, var(--p-primary-color) 25%, transparent);
}
.md-tool .b {
  font-weight: 700;
}
.md-tool .i {
  font-style: italic;
  font-family: serif;
}
.md-spacer {
  flex: 1;
}
.md-preview-toggle {
  font-size: 0.75rem;
}
.md-preview-toggle.active {
  color: var(--p-primary-color);
}
.md-live {
  margin-top: 0.375rem;
  padding: 0.375rem 0.75rem;
  border-left: 3px solid var(--p-primary-color);
  background: var(--p-content-hover-background);
  border-radius: 0 6px 6px 0;
  font-size: 0.9rem;
  max-height: 18rem;
  overflow: auto;
}
.md-preview {
  border: 1px solid var(--p-content-border-color);
  border-radius: 6px;
  padding: 0.5rem 0.75rem;
  min-height: 4rem;
}
.md-editor :deep(textarea) {
  width: 100%;
}
</style>
