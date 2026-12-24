<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import { useToast } from 'primevue/usetoast'
import type { Site } from '@dash4/shared'
import { apiErrorMessage } from '@/utils/errors'
import { saveFile } from '@/utils/files'
import { printBlob } from '@/utils/printing'
import {
  defaultLinkLabels, defaultLinks, svgBlob, svgToPng, synopticData, synopticSummary, synopticSvg, synopticSystems,
  type LinkMode, type SheetFormat,
} from '@/utils/synoptic'

/** Synoptique vertical imagé d'un système dans un bâtiment, dessiné depuis les niveaux et les équipements. */
const props = defineProps<{ site: Site }>()
const toast = useToast()

const buildings = computed(() => props.site.buildings.filter((b) => b.levels.length && synopticSystems(props.site, b).length))
const buildingId = ref<number | null>(null)
const building = computed(() => buildings.value.find((b) => b.id === buildingId.value) ?? buildings.value[0] ?? null)
const systems = computed(() => (building.value ? synopticSystems(props.site, building.value) : []))
const systemId = ref<number | null>(null)
const system = computed(() => systems.value.find((s) => s.id === systemId.value) ?? systems.value[0] ?? null)
const data = computed(() => (building.value && system.value ? synopticData(props.site, building.value, system.value) : null))

// Réglages de présentation, par système, gardés sur ce poste : ils ne changent rien au chantier
interface Settings { links: LinkMode; format: SheetFormat; revision: string; main: string; floor: string }
const settings = ref<Settings>({ links: 'star', format: 'A4', revision: 'A', main: '', floor: '' })
const key = computed(() => (system.value && building.value ? `dash4.synoptic.${building.value.id}.${system.value.id}` : null))
function saved(k: string): Partial<Settings> {
  try {
    return JSON.parse(localStorage.getItem(k) ?? '{}') as Partial<Settings>
  } catch {
    return {}
  }
}
watch(key, (k) => {
  if (k && data.value) settings.value = { links: defaultLinks(data.value.family), format: 'A4', revision: 'A', main: '', floor: '', ...saved(k) }
}, { immediate: true })
function keep(): void {
  if (!key.value) return
  try {
    localStorage.setItem(key.value, JSON.stringify(settings.value))
  } catch {
    // Stockage refusé : les réglages valent pour cette visite
  }
}

const linkModes = [{ value: 'star', label: 'Étoile' }, { value: 'loop', label: 'Boucle' }, { value: 'none', label: 'Aucune' }]
const formats: SheetFormat[] = ['A4', 'A3']
const names = computed(() => defaultLinkLabels(data.value?.family ?? 'other', settings.value.links))
const sheet = computed(() => data.value && synopticSvg(data.value, {
  project: props.site.project.name,
  date: new Date().toLocaleDateString('fr-FR'),
  revision: settings.value.revision.trim(),
  format: settings.value.format,
  links: settings.value.links,
  mainLabel: settings.value.main.trim() || names.value.main,
  floorLabel: settings.value.floor.trim() || names.value.floor,
}))
// Affiché comme une image : le SVG reste isolé de la page
const src = computed(() => (sheet.value ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sheet.value.svg)}` : ''))
const fileName = computed(() => `${props.site.project.name} - Synoptique ${system.value?.name ?? ''} - ${building.value?.name ?? ''}`.replace(/[\\/:*?"<>|]/g, '-'))

function print(): void {
  if (sheet.value) printBlob(svgBlob(sheet.value.svg), `${fileName.value}.pdf`, `${settings.value.format} ${sheet.value.landscape ? 'landscape' : 'portrait'}`)
}
function saveSvg(): void {
  if (sheet.value) saveFile(svgBlob(sheet.value.svg), `${fileName.value}.svg`)
}
const saving = ref(false)
async function savePng(): Promise<void> {
  if (!sheet.value) return
  saving.value = true
  try {
    saveFile(await svgToPng(sheet.value.svg, sheet.value.width, sheet.value.height, settings.value.format), `${fileName.value}.png`)
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Image impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <p v-if="!data || !building || !system" class="muted">
    Le synoptique se dessine à partir du chantier : ajoutez un bâtiment avec ses niveaux, puis un système et ses équipements placés sur ces niveaux.
  </p>
  <div v-else class="synoptic">
    <div class="tools" @change="keep">
      <div v-if="buildings.length > 1" class="field">
        <span id="sy-building" class="label">Bâtiment</span>
        <Select :model-value="building.id" aria-labelledby="sy-building" :options="buildings" option-label="name" option-value="id" @update:model-value="(v: number) => (buildingId = v)" />
      </div>
      <div class="field">
        <span id="sy-system-label" class="label">Système</span>
        <Select :model-value="system.id" aria-labelledby="sy-system-label" :options="systems" option-label="name" option-value="id" @update:model-value="(v: number) => (systemId = v)" />
      </div>
      <div class="field">
        <span id="sy-links" class="label">Liaisons</span>
        <SelectButton v-model="settings.links" aria-labelledby="sy-links" :options="linkModes" option-label="label" option-value="value" :allow-empty="false" @update:model-value="keep" />
      </div>
      <template v-if="settings.links !== 'none'">
        <div class="field"><label for="sy-main">{{ names.main }}</label><InputText id="sy-main" v-model="settings.main" :placeholder="data.family === 'video' ? 'Fibre optique…' : 'Type de câble…'" maxlength="40" /></div>
        <div class="field"><label for="sy-floor">{{ names.floor }}</label><InputText id="sy-floor" v-model="settings.floor" :placeholder="data.family === 'video' ? 'Cat 6…' : 'Type de câble…'" maxlength="40" /></div>
      </template>
      <div class="field">
        <span id="sy-format" class="label">Format</span>
        <SelectButton v-model="settings.format" aria-labelledby="sy-format" :options="formats" :allow-empty="false" @update:model-value="keep" />
      </div>
      <div class="field short"><label for="sy-rev">Indice</label><InputText id="sy-rev" v-model="settings.revision" maxlength="6" /></div>
      <span class="grow" />
      <div class="actions">
        <Button label="Imprimer / PDF" icon="pi pi-print" @click="print" />
        <Button label="Image" icon="pi pi-image" text :loading="saving" @click="savePng" />
        <Button label="SVG" icon="pi pi-download" text @click="saveSvg" />
      </div>
    </div>

    <Message v-if="data.unplaced" class="unplaced" severity="warn" :closable="false">
      {{ data.unplaced }} appareil{{ data.unplaced > 1 ? 's' : '' }} sans niveau : absent{{ data.unplaced > 1 ? 's' : '' }} du synoptique. Précisez leur emplacement dans Installation.
    </Message>
    <Message v-if="!data.head && settings.links !== 'none'" severity="info" :closable="false">
      Aucun appareil central (enregistreur, centrale, contrôleur, serveur ou baie) sur un niveau : les étages ne sont pas reliés entre eux.
    </Message>

    <img class="sheet" :class="{ landscape: sheet!.landscape }" :src="src" :alt="`Synoptique ${data.system}, ${data.building}. ${synopticSummary(data)}`" />
    <p v-if="settings.links !== 'none'" class="muted small">Liaisons tracées par principe : le câblage réel n'est pas enregistré dans Dash4. À contrôler avant de remettre le document.</p>
  </div>
</template>

<style scoped>
.synoptic { display: flex; flex-direction: column; gap: 1rem; }
.tools { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.75rem 1rem; }
.field { display: flex; flex-direction: column; gap: 0.3rem; }
.field label, .field .label { font-size: 0.85rem; color: var(--p-text-muted-color); }
.field.short input { width: 5rem; }
.grow { flex: 1; }
.actions { display: flex; flex-wrap: wrap; gap: 0.25rem; }
.sheet { display: block; width: 100%; max-width: 900px; height: auto; margin: 0 auto; background: #fff; border: 1px solid var(--p-content-border-color); border-radius: 6px; }
.sheet.landscape { max-width: 1300px; }
.unplaced :deep(.p-message-text) { color: var(--warning-text); }
.small { font-size: 0.85rem; text-align: center; }
</style>
