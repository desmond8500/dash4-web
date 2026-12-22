<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import Textarea from 'primevue/textarea'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import ToggleSwitch from 'primevue/toggleswitch'
import AutoComplete, { type AutoCompleteCompleteEvent } from 'primevue/autocomplete'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import {
  ApiError,
  BADGE_ELEMENT_TYPES,
  BADGE_FIELD_OPTIONS,
  badgeFieldLabel,
  clampElement,
  moveElement,
  newBadgeElement,
  nextElementId,
  resizeElement,
  type BadgeElement,
  type BadgeElementType,
  type BadgeHolder,
  type BadgeImageKind,
  type BadgeTemplate,
  type BadgeTemplatePayload,
} from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { openFile } from '@/utils/files'
import { badgeSource } from '@/utils/badges'
import ClientPicker, { type ClientOption } from '@/components/ClientPicker.vue'
import BadgeCard from './BadgeCard.vue'

/**
 * Éditeur d'un modèle de badge : éléments placés librement à la souris sur la carte (déplacer, poignée de
 * taille, flèches au clavier), propriétés de l'élément choisi, recto et verso, réglages du modèle, aperçu
 * avec une personne de l'annuaire, aperçu PDF. Lecture seule sans `badges.templates`.
 */
const props = defineProps<{ template: BadgeTemplate; readonly: boolean }>()
const emit = defineEmits<{ saved: [template: BadgeTemplate]; images: [template: BadgeTemplate]; dirty: [dirty: boolean] }>()
const toast = useToast()
const confirm = useConfirm()

type Side = 'front' | 'back'
const side = ref<Side>('front')
const front = ref<BadgeElement[]>([])
const back = ref<BadgeElement[]>([])
const settings = ref<BadgeTemplatePayload>({})
const client = ref<ClientOption | null>(null)
const project = ref<{ id: number; name: string } | null>(null)
const selectedId = ref<string | null>(null)
const scale = ref(7)
const grid = ref(true)
const saving = ref(false)
const errors = ref<Record<string, string[]>>({})
const history = ref<string[]>([])
const saved = ref('')

function reset(t: BadgeTemplate): void {
  front.value = structuredClone(t.front_layout)
  back.value = structuredClone(t.back_layout)
  settings.value = {
    name: t.name, description: t.description, orientation: t.orientation, has_back: t.has_back,
    number_format: t.number_format, next_number: t.next_number, default_validity_months: t.default_validity_months,
  }
  client.value = t.client ?? null
  project.value = t.project ?? null
  history.value = []
  saved.value = snapshot()
}
// Rechargé quand le modèle change vraiment (enregistré ailleurs) ; un envoi d'image garde les modifications en cours
watch(() => props.template, (t, old) => {
  if (old && t.id === old.id && t.updated_at === old.updated_at) return
  reset(t)
}, { immediate: true })

const card = computed(() => (settings.value.orientation === 'portrait' ? { w: 54, h: 85.6 } : { w: 85.6, h: 54 }))
const elements = computed({
  get: () => (side.value === 'front' ? front.value : back.value),
  set: (v: BadgeElement[]) => (side.value === 'front' ? (front.value = v) : (back.value = v)),
})
const selected = computed(() => elements.value.find((e) => e.id === selectedId.value) ?? null)
const step = computed(() => (grid.value ? 0.5 : 0))

function snapshot(): string {
  return JSON.stringify({ f: front.value, b: back.value, s: settings.value, c: client.value?.id ?? null, p: project.value?.id ?? null })
}
const dirty = computed(() => snapshot() !== saved.value)
watch(dirty, (d) => emit('dirty', d), { immediate: true })

/** Garde l'état d'avant une modification, pour Ctrl+Z. */
function remember(): void {
  history.value.push(JSON.stringify({ f: front.value, b: back.value }))
  if (history.value.length > 80) history.value.shift()
}
function undo(): void {
  const last = history.value.pop()
  if (!last) return
  const s = JSON.parse(last) as { f: BadgeElement[]; b: BadgeElement[] }
  front.value = s.f
  back.value = s.b
  if (!elements.value.some((e) => e.id === selectedId.value)) selectedId.value = null
}

function patch(changes: Partial<BadgeElement>): void {
  if (!selected.value || props.readonly) return
  remember()
  const id = selected.value.id
  elements.value = elements.value.map((e) => (e.id === id ? clampElement({ ...e, ...changes }, card.value) : e))
}
type OptionalKey = 'text' | 'field' | 'label' | 'font_size' | 'bold' | 'italic' | 'uppercase' | 'align' | 'color' | 'background' | 'border_color' | 'radius'

/** Propriété facultative : vide = retirée. */
function setOptional<K extends OptionalKey>(key: K, value: BadgeElement[K] | null | undefined): void {
  if (!selected.value || props.readonly) return
  remember()
  const id = selected.value.id
  elements.value = elements.value.map((e) => {
    if (e.id !== id) return e
    const next = { ...e }
    if (value === null || value === undefined || value === '') delete next[key]
    else next[key] = value as BadgeElement[K]
    return next
  })
}

function add(type: BadgeElementType): void {
  if (props.readonly) return
  remember()
  const el = newBadgeElement(type, card.value, [...front.value, ...back.value], { primary: props.template.primary_color, text: props.template.text_color })
  // Une forme se met derrière le reste
  elements.value = type === 'shape' ? [el, ...elements.value] : [...elements.value, el]
  selectedId.value = el.id
}
function duplicate(): void {
  if (!selected.value || props.readonly) return
  remember()
  const copy = clampElement({ ...selected.value, id: nextElementId(selected.value.type, [...front.value, ...back.value]), x: selected.value.x + 2, y: selected.value.y + 2 }, card.value)
  elements.value = [...elements.value, copy]
  selectedId.value = copy.id
}
function removeSelected(): void {
  if (!selected.value || props.readonly) return
  remember()
  elements.value = elements.value.filter((e) => e.id !== selectedId.value)
  selectedId.value = null
}
/** Ordre d'affichage : le dernier est dessiné par-dessus. */
function reorder(id: string, delta: number): void {
  if (props.readonly) return
  const list = [...elements.value]
  const i = list.findIndex((e) => e.id === id)
  const j = i + delta
  if (i < 0 || j < 0 || j >= list.length) return
  remember()
  ;[list[i], list[j]] = [list[j]!, list[i]!]
  elements.value = list
}

// --- Souris : déplacer, redimensionner ------------------------------------------------
let drag: { id: string; mode: 'move' | 'resize'; x: number; y: number; start: BadgeElement; moved: boolean } | null = null

function grab(event: PointerEvent, id: string, mode: 'move' | 'resize'): void {
  selectedId.value = id
  if (props.readonly || event.button !== 0) return
  const start = elements.value.find((e) => e.id === id)
  if (!start) return
  event.preventDefault()
  drag = { id, mode, x: event.clientX, y: event.clientY, start: { ...start }, moved: false }
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp, { once: true })
}
function onMove(event: PointerEvent): void {
  if (!drag) return
  const dx = (event.clientX - drag.x) / scale.value
  const dy = (event.clientY - drag.y) / scale.value
  if (!drag.moved) {
    if (Math.abs(dx) + Math.abs(dy) < 0.3) return
    remember()
    drag.moved = true
  }
  const keepRatio = (drag.start.type === 'photo' || drag.start.type === 'logo') !== event.shiftKey
  const next = drag.mode === 'move'
    ? moveElement(drag.start, dx, dy, card.value, step.value)
    : resizeElement(drag.start, dx, dy, card.value, step.value, drag.mode === 'resize' && keepRatio)
  const id = drag.id
  elements.value = elements.value.map((e) => (e.id === id ? next : e))
}
function onUp(): void {
  drag = null
  window.removeEventListener('pointermove', onMove)
}

// --- Clavier : flèches (0,5 mm, Maj : 2 mm), Suppr, Ctrl+D, Ctrl+Z ------------------
function onKey(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null
  if (target && (target.closest('input, textarea, select, [contenteditable], .p-select, .p-autocomplete'))) return
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault()
    return undo()
  }
  if (!selected.value || props.readonly) return
  const d = event.shiftKey ? 2 : 0.5
  const moves: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }
  if (moves[event.key]) {
    event.preventDefault()
    const [dx, dy] = moves[event.key]!
    remember()
    const id = selected.value.id
    elements.value = elements.value.map((e) => (e.id === id ? moveElement(e, dx, dy, card.value, 0) : e))
  } else if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault()
    removeSelected()
  } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') {
    event.preventDefault()
    duplicate()
  } else if (event.key === 'Escape') {
    selectedId.value = null
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  onUp()
})

// --- Aperçu avec une personne ---------------------------------------------------------
const person = ref<BadgeHolder | null>(null)
const people = ref<BadgeHolder[]>([])
async function searchPeople(event: AutoCompleteCompleteEvent): Promise<void> {
  try {
    people.value = (await api.badgeHolders.list({ search: event.query, per_page: 10 })).data
  } catch {
    people.value = []
  }
}
const source = computed(() => badgeSource(props.template, person.value && typeof person.value === 'object' ? person.value : null))
const photoUrl = computed(() => (person.value && typeof person.value === 'object' ? person.value.photo_url : null))
const previewing = ref(false)
async function pdfPreview(): Promise<void> {
  if (dirty.value) toast.add({ severity: 'info', summary: 'Aperçu de la version enregistrée', detail: 'Enregistrez pour voir vos dernières modifications dans le PDF.', life: 4000 })
  previewing.value = true
  try {
    openFile(await api.badges.templatePreview(props.template.id, person.value && typeof person.value === 'object' ? person.value.id : undefined), `Aperçu — ${props.template.name}.pdf`)
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Aperçu impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    previewing.value = false
  }
}

// --- Projet du modèle -----------------------------------------------------------------
const projects = ref<Array<{ id: number; name: string }>>([])
async function searchProjects(event: AutoCompleteCompleteEvent): Promise<void> {
  try {
    projects.value = (await api.projects.list({ search: event.query, per_page: 10 })).data.map((p) => ({ id: p.id, name: p.name }))
  } catch {
    projects.value = []
  }
}

// --- Enregistrer ------------------------------------------------------------------------
async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  try {
    const t = await api.badges.updateTemplate(props.template.id, {
      ...settings.value,
      name: settings.value.name?.trim() || props.template.name,
      client_id: client.value && typeof client.value === 'object' ? client.value.id : null,
      project_id: project.value && typeof project.value === 'object' ? project.value.id : null,
      front_layout: front.value,
      back_layout: back.value,
    })
    toast.add({ severity: 'success', summary: 'Modèle enregistré', life: 2500 })
    emit('saved', t)
  } catch (e) {
    if (e instanceof ApiError) errors.value = e.errors
    toast.add({ severity: 'error', summary: 'Modèle non enregistré', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    saving.value = false
  }
}
function discard(): void {
  confirm.require({
    header: 'Annuler les modifications',
    message: 'Revenir à la dernière version enregistrée ?',
    acceptProps: { label: 'Annuler les modifications', severity: 'danger' },
    rejectProps: { label: 'Garder', severity: 'secondary', text: true },
    accept: () => reset(props.template),
  })
}
defineExpose({ save, dirty })

// --- Images -----------------------------------------------------------------------------
const imageInput = ref<HTMLInputElement | null>(null)
let imageKind: BadgeImageKind = 'logo'
function pickImage(kind: BadgeImageKind): void {
  imageKind = kind
  imageInput.value?.click()
}
async function onImage(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    emit('images', await api.badges.uploadTemplateImage(props.template.id, imageKind, file, file.name))
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Image refusée', detail: apiErrorMessage(e), life: 5000 })
  }
}
async function removeImage(kind: BadgeImageKind): Promise<void> {
  try {
    emit('images', await api.badges.removeTemplateImage(props.template.id, kind))
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Image non retirée', detail: apiErrorMessage(e), life: 5000 })
  }
}
const backgroundUrl = computed(() => (side.value === 'front' ? props.template.background_url : props.template.back_background_url))

const fieldOptions = BADGE_FIELD_OPTIONS
const alignOptions = [
  { value: 'left', icon: 'pi pi-align-left' },
  { value: 'center', icon: 'pi pi-align-center' },
  { value: 'right', icon: 'pi pi-align-right' },
]
const sideOptions = computed(() => [
  { value: 'front', label: 'Recto' },
  ...(settings.value.has_back ? [{ value: 'back', label: 'Verso' }] : []),
])
watch(() => settings.value.has_back, (on) => {
  if (!on && side.value === 'back') side.value = 'front'
})
watch(side, () => (selectedId.value = null))
const typeIcon = (t: BadgeElementType) => BADGE_ELEMENT_TYPES.find((x) => x.value === t)?.icon ?? 'pi pi-box'
const elementName = (e: BadgeElement) =>
  e.type === 'field' ? badgeFieldLabel(e.field) : e.type === 'text' ? (e.text || 'Texte').split('\n')[0]!.slice(0, 24) : BADGE_ELEMENT_TYPES.find((x) => x.value === e.type)?.label
const fieldError = (k: string) => errors.value[k]?.[0] ?? Object.entries(errors.value).find(([key]) => key.startsWith(`${k}.`))?.[1]?.[0]
</script>

<template>
  <div class="editor" :class="{ readonly }">
    <!-- Barre : ajout d'éléments, face, zoom, enregistrement -->
    <div class="topbar">
      <template v-if="!readonly">
        <Button v-for="t in BADGE_ELEMENT_TYPES" :key="t.value" :label="t.label" :icon="t.icon" size="small" severity="secondary" outlined @click="add(t.value)" />
        <span class="sep" />
      </template>
      <SelectButton v-if="sideOptions.length > 1" v-model="side" :options="sideOptions" option-label="label" option-value="value" :allow-empty="false" size="small" />
      <span class="zoom">
        <Button icon="pi pi-search-minus" text rounded size="small" aria-label="Réduire" :disabled="scale <= 4" @click="scale -= 1" />
        <Button icon="pi pi-search-plus" text rounded size="small" aria-label="Agrandir" :disabled="scale >= 12" @click="scale += 1" />
      </span>
      <label v-if="!readonly" class="grid-toggle"><ToggleSwitch v-model="grid" /> Grille 0,5 mm</label>
      <span class="grow" />
      <Button v-if="!readonly" icon="pi pi-undo" text rounded size="small" aria-label="Annuler (Ctrl+Z)" title="Annuler (Ctrl+Z)" :disabled="!history.length" @click="undo" />
      <Button label="Aperçu PDF" icon="pi pi-file-pdf" size="small" severity="secondary" text :loading="previewing" @click="pdfPreview" />
      <Button v-if="!readonly && dirty" label="Annuler" size="small" severity="secondary" text @click="discard" />
      <Button v-if="!readonly" label="Enregistrer" icon="pi pi-check" size="small" :loading="saving" :disabled="!dirty" @click="save" />
    </div>

    <div class="layout">
      <!-- Éléments de la face, dans l'ordre d'affichage -->
      <aside class="layers">
        <h3>Éléments ({{ side === 'front' ? 'recto' : 'verso' }})</h3>
        <ul>
          <li v-for="(e, i) in [...elements].reverse()" :key="e.id" :class="{ active: e.id === selectedId }" @click="selectedId = e.id">
            <i :class="typeIcon(e.type)" aria-hidden="true" />
            <span class="name" tabindex="0" role="button" :aria-pressed="e.id === selectedId" @keydown.enter="selectedId = e.id">{{ elementName(e) }}</span>
            <template v-if="!readonly">
              <Button icon="pi pi-angle-up" text rounded size="small" aria-label="Devant" title="Mettre devant" :disabled="i === 0" @click.stop="reorder(e.id, 1)" />
              <Button icon="pi pi-angle-down" text rounded size="small" aria-label="Derrière" title="Mettre derrière" :disabled="i === elements.length - 1" @click.stop="reorder(e.id, -1)" />
            </template>
          </li>
        </ul>
        <p v-if="!elements.length" class="muted small">Face vide. {{ readonly ? '' : 'Ajoutez des éléments avec les boutons du haut.' }}</p>
        <p v-if="!readonly" class="muted small help">Glissez pour déplacer, poignée bleue pour la taille (Maj : sans garder les proportions). Flèches : 0,5 mm (Maj : 2 mm). Suppr, Ctrl+D, Ctrl+Z.</p>
      </aside>

      <!-- La carte -->
      <section class="stage">
        <BadgeCard
          :elements="elements"
          :width-mm="card.w"
          :height-mm="card.h"
          :scale="scale"
          :source="source"
          :background-url="backgroundUrl"
          :logo-url="template.logo_url"
          :photo-url="photoUrl"
          :editable="true"
          :selected-id="selectedId"
          @grab="grab"
          @pick="selectedId = $event"
        />
        <p class="muted small">{{ card.w }} × {{ card.h }} mm (carte CR80) · aperçu avec
          <AutoComplete
            v-model="person"
            :suggestions="people"
            option-label="full_name"
            placeholder="la personne exemple"
            size="small"
            class="person"
            force-selection
            @complete="searchPeople"
          />
        </p>
        <p v-if="!template.has_custom_layout && !dirty" class="muted small">Mise en page reprise des réglages d'avant : modifiez-la puis enregistrez.</p>
      </section>

      <!-- Propriétés de l'élément choisi, ou réglages du modèle -->
      <aside class="props">
        <template v-if="selected">
          <h3><i :class="typeIcon(selected.type)" aria-hidden="true" /> {{ elementName(selected) }}</h3>
          <div class="grid4">
            <label>X <InputNumber :model-value="selected.x" :min-fraction-digits="0" :max-fraction-digits="1" suffix=" mm" :disabled="readonly" @update:model-value="(v) => patch({ x: v ?? 0 })" /></label>
            <label>Y <InputNumber :model-value="selected.y" :max-fraction-digits="1" suffix=" mm" :disabled="readonly" @update:model-value="(v) => patch({ y: v ?? 0 })" /></label>
            <label>Largeur <InputNumber :model-value="selected.w" :max-fraction-digits="1" :min="1" suffix=" mm" :disabled="readonly" @update:model-value="(v) => patch({ w: v ?? 1 })" /></label>
            <label>Hauteur <InputNumber :model-value="selected.h" :max-fraction-digits="1" :min="1" suffix=" mm" :disabled="readonly" @update:model-value="(v) => patch({ h: v ?? 1 })" /></label>
          </div>

          <template v-if="selected.type === 'field'">
            <label>Champ
              <Select :model-value="selected.field" :options="fieldOptions" option-label="label" option-value="value" :disabled="readonly" @update:model-value="(v) => patch({ field: v })" />
            </label>
            <label>Libellé au-dessus (facultatif)
              <InputText :model-value="selected.label ?? ''" placeholder="Matricule, Fonction…" :disabled="readonly" @update:model-value="(v) => setOptional('label', v)" />
            </label>
          </template>
          <label v-if="selected.type === 'text'">Texte
            <Textarea :model-value="selected.text ?? ''" rows="3" auto-resize :disabled="readonly" @update:model-value="(v) => setOptional('text', v)" />
          </label>

          <template v-if="selected.type === 'text' || selected.type === 'field'">
            <div class="grid2">
              <label>Taille <InputNumber :model-value="selected.font_size ?? 7" :min="3" :max="40" :max-fraction-digits="1" suffix=" pt" show-buttons :disabled="readonly" @update:model-value="(v) => patch({ font_size: v ?? 7 })" /></label>
              <label>Alignement
                <SelectButton :model-value="selected.align ?? 'left'" :options="alignOptions" option-value="value" :allow-empty="false" :disabled="readonly" @update:model-value="(v) => patch({ align: v })">
                  <template #option="{ option }"><i :class="option.icon" aria-hidden="true" /></template>
                </SelectButton>
              </label>
            </div>
            <div class="toggles">
              <label><ToggleSwitch :model-value="!!selected.bold" :disabled="readonly" @update:model-value="(v) => setOptional('bold', v || null)" /> Gras</label>
              <label><ToggleSwitch :model-value="!!selected.italic" :disabled="readonly" @update:model-value="(v) => setOptional('italic', v || null)" /> Italique</label>
              <label><ToggleSwitch :model-value="!!selected.uppercase" :disabled="readonly" @update:model-value="(v) => setOptional('uppercase', v || null)" /> Majuscules</label>
            </div>
            <label class="color">Couleur du texte <input type="color" :value="selected.color ?? '#111827'" :disabled="readonly" @change="(e) => patch({ color: (e.target as HTMLInputElement).value })" /></label>
          </template>

          <label v-if="selected.type !== 'photo'" class="color">Fond
            <input type="color" :value="selected.background ?? '#ffffff'" :disabled="readonly" @change="(e) => setOptional('background', (e.target as HTMLInputElement).value)" />
            <Button v-if="selected.background && !readonly" label="Aucun" text size="small" @click="setOptional('background', null)" />
          </label>
          <label class="color">Bordure
            <input type="color" :value="selected.border_color ?? '#d1d5db'" :disabled="readonly" @change="(e) => setOptional('border_color', (e.target as HTMLInputElement).value)" />
            <Button v-if="selected.border_color && !readonly" label="Aucune" text size="small" @click="setOptional('border_color', null)" />
          </label>
          <label>Arrondi des coins <InputNumber :model-value="selected.radius ?? 0" :min="0" :max="30" :max-fraction-digits="1" suffix=" mm" :disabled="readonly" @update:model-value="(v) => setOptional('radius', v || null)" /></label>
          <p v-if="selected.type === 'photo'" class="muted small">Photo de la personne, recadrée en 3:4 à l'envoi : gardez ce format (21 × 28 mm…).</p>
          <p v-if="selected.type === 'logo'" class="muted small">Logo du modèle (réglages du modèle), sinon celui de l'entreprise.</p>

          <div v-if="!readonly" class="actions">
            <Button label="Dupliquer" icon="pi pi-copy" size="small" severity="secondary" text @click="duplicate" />
            <Button label="Supprimer" icon="pi pi-trash" size="small" severity="danger" text @click="removeSelected" />
          </div>
        </template>

        <template v-else>
          <h3>Réglages du modèle</h3>
          <label>Nom <InputText v-model="settings.name" :disabled="readonly" :invalid="!!fieldError('name')" /></label>
          <small v-if="fieldError('name')" class="field-error">{{ fieldError('name') }}</small>
          <label>Description <Textarea v-model="settings.description" rows="2" auto-resize :disabled="readonly" placeholder="Usage interne : qui le reçoit, pour quel site…" /></label>
          <label>Client (facultatif) <ClientPicker v-model="client" :disabled="readonly" placeholder="Tous les clients" /></label>
          <label>Projet (facultatif)
            <AutoComplete v-model="project" :suggestions="projects" option-label="name" force-selection :disabled="readonly" placeholder="Aucun" @complete="searchProjects" />
          </label>
          <div class="grid2">
            <label>Orientation
              <SelectButton v-model="settings.orientation" :options="[{ value: 'landscape', label: 'Paysage' }, { value: 'portrait', label: 'Portrait' }]" option-label="label" option-value="value" :allow-empty="false" :disabled="readonly" />
            </label>
            <label class="toggle-line"><ToggleSwitch v-model="settings.has_back" :disabled="readonly" /> Verso</label>
          </div>
          <small v-if="settings.orientation !== template.orientation" class="muted">Les éléments gardent leur position : replacez-les sur la carte {{ settings.orientation === 'portrait' ? 'en portrait' : 'en paysage' }}.</small>
          <div class="grid2">
            <label>Numéro <InputText v-model="settings.number_format" :disabled="readonly" placeholder="{####}" :invalid="!!fieldError('number_format')" /></label>
            <label>Prochain <InputNumber v-model="settings.next_number" :min="1" :use-grouping="false" :disabled="readonly" /></label>
          </div>
          <small class="muted">{####} = compteur sur 4 chiffres, {YYYY} = année. Prochain : {{ template.next_number_preview }}</small>
          <label>Validité par défaut <InputNumber v-model="settings.default_validity_months" :min="1" :max="120" suffix=" mois" placeholder="Sans" :disabled="readonly" /></label>

          <h3>Images</h3>
          <div class="images">
            <div v-for="img in [{ kind: 'logo', label: 'Logo', url: template.logo_url }, { kind: 'background', label: 'Fond du recto', url: template.background_url }, ...(settings.has_back ? [{ kind: 'back_background', label: 'Fond du verso', url: template.back_background_url }] : [])]" :key="img.kind" class="image">
              <span class="thumb"><img v-if="img.url" :src="img.url" alt="" /><i v-else class="pi pi-image" aria-hidden="true" /></span>
              <span class="grow">{{ img.label }}</span>
              <template v-if="!readonly">
                <Button :label="img.url ? 'Changer' : 'Choisir'" text size="small" @click="pickImage(img.kind as BadgeImageKind)" />
                <Button v-if="img.url" icon="pi pi-times" text rounded size="small" severity="secondary" aria-label="Retirer" @click="removeImage(img.kind as BadgeImageKind)" />
              </template>
            </div>
          </div>
          <small class="muted">JPEG, PNG ou WebP, 2 Mo. Un fond couvre toute la carte (85,6 × 54 mm : 1011 × 638 px à 300 dpi).</small>
          <p v-if="fieldError('front_layout') || fieldError('back_layout')" class="field-error">{{ fieldError('front_layout') ?? fieldError('back_layout') }}</p>
          <input ref="imageInput" type="file" accept="image/png,image/jpeg,image/webp" hidden @change="onImage" />
        </template>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.editor {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.topbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
  align-items: center;
}

.sep {
  width: 1px;
  height: 1.5rem;
  background: var(--p-content-border-color);
  margin: 0 0.25rem;
}

.grow {
  flex: 1;
}

.zoom {
  display: inline-flex;
}

.grid-toggle,
.toggle-line,
.toggles label {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.875rem;
}

.layout {
  display: grid;
  grid-template-columns: 210px minmax(0, 1fr) 300px;
  gap: 1rem;
  align-items: start;
}

@media (max-width: 1200px) {
  .layout {
    grid-template-columns: minmax(0, 1fr) 300px;
  }

  .layers {
    grid-column: 1 / -1;
    order: 3;
  }
}

@media (max-width: 800px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

.layers,
.props {
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  padding: 0.75rem;
  background: var(--p-content-background);
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

h3 {
  margin: 0.25rem 0;
  font-size: 0.95rem;
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.layers ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

.layers li {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.125rem 0.375rem;
  border-radius: 0.375rem;
  cursor: pointer;
  font-size: 0.875rem;
}

.layers li.active {
  background: var(--p-highlight-background);
  color: var(--p-highlight-color);
}

.layers .name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.help {
  line-height: 1.4;
}

.stage {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 1.5rem 1rem;
  border-radius: 0.5rem;
  background: repeating-conic-gradient(var(--p-content-hover-background) 0% 25%, transparent 0% 50%) 0 0 / 16px 16px;
  overflow: auto;
}

.stage p {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 0.375rem;
  flex-wrap: wrap;
  justify-content: center;
}

.person {
  width: 14rem;
}

.props label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.85rem;
}

.props label.color {
  flex-direction: row;
  align-items: center;
  gap: 0.5rem;
}

.props label.toggle-line {
  flex-direction: row;
  align-self: end;
  padding-bottom: 0.5rem;
}

.props input[type='color'] {
  width: 2.25rem;
  height: 1.75rem;
  padding: 0;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.25rem;
  background: none;
}

.grid4,
.grid2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
}

.grid4 :deep(.p-inputnumber-input),
.grid2 :deep(.p-inputnumber-input) {
  width: 100%;
  min-width: 0;
}

.toggles {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.actions {
  display: flex;
  justify-content: space-between;
}

.images {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.image {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
}

.thumb {
  width: 2.5rem;
  height: 1.75rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.25rem;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  color: var(--p-text-muted-color);
}

.thumb img {
  max-width: 100%;
  max-height: 100%;
}
</style>
