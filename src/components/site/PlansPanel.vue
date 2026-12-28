<script setup lang="ts">
import { askConfirm, askText } from '@/utils/ask'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import ProgressSpinner from 'primevue/progressspinner'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import { useRouter } from 'vue-router'
import { placeLabel } from '@dash4/shared'
import type { Equipment, Plan, PlanMarker, Site } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { equipmentStatusSeverity } from '@/utils/site'
import { openFile, saveFile } from '@/utils/files'

/**
 * Plans du chantier. Les plans se dessinent dans DashCAD (nouveau plan, ou fichier .dashcad importé) ; les anciens plans
 * (PDF ou image avec repères) restent consultables et téléchargeables, sans modification.
 */
const props = defineProps<{ site: Site }>()
const toast = useToast()
const router = useRouter()

const plans = ref<Plan[]>([])
const current = ref<Plan | null>(null)
const image = ref<{ url: string; pages: number } | null>(null)
const page = ref(1)
const loadingImage = ref(false)
const zoom = ref(1)
const busy = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const selected = ref<PlanMarker | null>(null)

const can = computed(() => props.site.can)
const isCad = (p: Plan | null) => p?.kind === 'cad'
const sorted = computed(() => [...plans.value].sort((a, b) => Number(isCad(b)) - Number(isCad(a)) || a.position - b.position))
const equipment = computed(() => props.site.systems.flatMap((s) => (s.equipment ?? []).map((e) => ({ ...e, system: s.name }))))
const pageMarkers = computed(() => (isCad(current.value) ? [] : (current.value?.markers ?? []).filter((m) => m.page === page.value)))
const linked = computed(() => (current.value?.markers ?? []).map((m) => ({ marker: m, equipment: findEquipment(m.equipment_id) })).filter((l) => l.equipment))
const findEquipment = (id: number | null): (Equipment & { system: string }) | undefined => equipment.value.find((e) => e.id === id)

async function load(): Promise<void> {
  try {
    plans.value = await api.plans.list(props.site.project.id)
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Plans indisponibles', detail: apiErrorMessage(e), life: 5000 })
  }
  if (!current.value && sorted.value.length) void open(sorted.value[0]!)
}
watch(() => props.site.project.id, load, { immediate: true })

function release(): void {
  if (image.value) URL.revokeObjectURL(image.value.url)
  image.value = null
}
onBeforeUnmount(release)

/** Aperçu : l'image enregistrée par DashCAD pour un plan DashCAD, le fichier pour un ancien plan. */
async function open(plan: Plan, pageNumber = 1): Promise<void> {
  const same = current.value?.id === plan.id
  current.value = plan
  selected.value = null
  if (same && page.value === pageNumber && image.value) return
  page.value = pageNumber
  release()
  const render = plan.renders.find((r) => r.page === 1)
  if (isCad(plan) && !render) return
  loadingImage.value = true
  try {
    if (isCad(plan)) {
      image.value = { url: URL.createObjectURL(await api.plans.file({ download_path: render!.path })), pages: 1 }
      return
    }
    const blob = await api.plans.file(plan)
    if (plan.kind === 'pdf') {
      const { pdfPageImage } = await import('@/utils/pdf')
      const result = await pdfPageImage(await blob.arrayBuffer(), pageNumber)
      image.value = { url: result.url, pages: result.pages }
    } else {
      image.value = { url: URL.createObjectURL(blob), pages: 1 }
    }
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Plan illisible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    loadingImage.value = false
  }
}

const openCad = (plan: Plan) => router.push({ name: 'plan-cad', params: { projectId: props.site.project.id, planId: plan.id } })

/** Nouveau plan DashCAD, vide, ouvert tout de suite. */
async function createPlan(): Promise<void> {
  const name = await askText({ title: 'Nouveau plan DashCAD', label: 'Nom du plan', value: `Plan ${plans.value.length + 1}`, acceptLabel: 'Créer' })
  if (!name) return
  busy.value = true
  try {
    await openCad(await api.plans.createCad(props.site.project.id, { name, client_uuid: crypto.randomUUID() }))
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Création impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    busy.value = false
  }
}

/** Fichier .dashcad (enregistré depuis DashCAD) : devient un plan du chantier. */
async function onImport(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  busy.value = true
  try {
    const doc = await file.text()
    const plan = await api.plans.createCad(props.site.project.id, { name: file.name.replace(/\.dashcad$/i, '').slice(0, 255) || 'Plan', doc, client_uuid: crypto.randomUUID() })
    plans.value = [...plans.value, plan]
    toast.add({ severity: 'success', summary: 'Plan importé', detail: 'Ouvrez-le dans DashCAD puis enregistrez-le pour créer son aperçu.', life: 5000 })
    await open(plan)
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Import impossible', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    busy.value = false
  }
}

async function download(plan: Plan): Promise<void> {
  try {
    const ext = plan.kind === 'cad' ? 'dashcad' : plan.kind === 'pdf' ? 'pdf' : (plan.mime.split('/')[1] ?? 'png')
    saveFile(await api.plans.file(plan), `${plan.name}.${ext}`)
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Téléchargement impossible', detail: apiErrorMessage(e), life: 5000 })
  }
}
async function pdf(plan: Plan): Promise<void> {
  try {
    openFile(await api.plans.pdf(plan.id), `${plan.name}.pdf`)
  } catch (e) {
    toast.add({ severity: 'error', summary: 'PDF impossible', detail: apiErrorMessage(e), life: 5000 })
  }
}

function replace(plan: Plan): void {
  plans.value = plans.value.map((p) => (p.id === plan.id ? plan : p))
  if (current.value?.id === plan.id) current.value = plan
}
async function rename(plan: Plan): Promise<void> {
  const name = await askText({ title: 'Renommer le plan', label: 'Nom du plan', value: plan.name })
  if (!name || name === plan.name) return
  try {
    replace(await api.plans.update(plan.id, { name }))
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Renommage impossible', detail: apiErrorMessage(e), life: 5000 })
  }
}
async function remove(plan: Plan): Promise<void> {
  if (!(await askConfirm({ title: 'Supprimer le plan', message: `Supprimer « ${plan.name} » et ses repères ?`, acceptLabel: 'Supprimer', danger: true }))) return
  try {
    await api.plans.remove(plan.id)
    plans.value = plans.value.filter((p) => p.id !== plan.id)
    if (current.value?.id === plan.id) {
      current.value = null
      release()
    }
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Suppression impossible', detail: apiErrorMessage(e), life: 5000 })
  }
}
</script>

<template>
  <div class="plans">
    <aside class="list">
      <button v-for="p in sorted" :key="p.id" type="button" class="item" :class="{ active: current?.id === p.id }" @click="open(p)">
        <i :class="p.kind === 'cad' ? 'pi pi-pencil' : p.kind === 'pdf' ? 'pi pi-file-pdf' : 'pi pi-image'" aria-hidden="true" />
        <span class="grow">{{ p.name }}<span v-if="p.kind !== 'cad'" class="muted small"> · ancien</span></span>
        <span class="muted small" :title="`${p.markers?.length ?? 0} équipement(s)`">{{ p.markers?.length ?? 0 }}</span>
      </button>
      <p v-if="!plans.length" class="muted small">Aucun plan. Créez un plan DashCAD : le PDF, l'image ou le DWG d'un architecte s'y importe comme fond (Fichier › Importer).</p>
      <template v-if="can.create">
        <Button label="Nouveau plan" icon="pi pi-plus" size="small" :loading="busy" @click="createPlan" />
        <input ref="fileInput" type="file" accept=".dashcad,application/json" hidden @change="onImport" />
        <Button label="Importer un .dashcad" icon="pi pi-upload" size="small" text :disabled="busy" @click="fileInput?.click()" />
      </template>
    </aside>

    <section v-if="current" class="viewer">
      <div class="toolbar">
        <strong class="grow">{{ current.name }}</strong>
        <Tag v-if="!isCad(current)" value="Ancien plan · lecture seule" severity="secondary" />
        <template v-if="image && image.pages > 1">
          <Button icon="pi pi-chevron-left" text rounded size="small" :disabled="page <= 1" aria-label="Page précédente" @click="open(current!, page - 1)" />
          <span class="small">Page {{ page }} / {{ image.pages }}</span>
          <Button icon="pi pi-chevron-right" text rounded size="small" :disabled="page >= image.pages" aria-label="Page suivante" @click="open(current!, page + 1)" />
        </template>
        <template v-if="image">
          <Button icon="pi pi-search-minus" text rounded size="small" :disabled="zoom <= 0.5" aria-label="Dézoomer" @click="zoom = Math.max(0.5, zoom - 0.25)" />
          <span class="small">{{ Math.round(zoom * 100) }} %</span>
          <Button icon="pi pi-search-plus" text rounded size="small" :disabled="zoom >= 4" aria-label="Zoomer" @click="zoom = Math.min(4, zoom + 0.25)" />
        </template>
        <Button v-if="isCad(current)" :label="can.manage ? 'Ouvrir dans DashCAD' : 'Voir dans DashCAD'" icon="pi pi-external-link" size="small" @click="openCad(current!)" />
        <Button v-if="current.renders.length" icon="pi pi-file-pdf" text rounded size="small" aria-label="PDF du plan" v-tooltip.top="'PDF du plan'" @click="pdf(current!)" />
        <Button icon="pi pi-download" text rounded size="small" :aria-label="isCad(current) ? 'Télécharger le fichier .dashcad' : 'Télécharger le fichier'" v-tooltip.top="isCad(current) ? 'Fichier .dashcad' : 'Fichier d\'origine'" @click="download(current!)" />
        <Button v-if="can.manage" icon="pi pi-pencil" text rounded size="small" aria-label="Renommer" @click="rename(current!)" />
        <Button v-if="can.delete" icon="pi pi-trash" text rounded size="small" severity="danger" aria-label="Supprimer le plan" @click="remove(current!)" />
      </div>
      <p v-if="!isCad(current)" class="muted small">Plan d'avant DashCAD : il ne se modifie plus. Pour le reprendre, créez un plan DashCAD et importez-y ce fichier comme fond (Fichier › Importer).</p>
      <div class="canvas">
        <div v-if="loadingImage" class="center"><ProgressSpinner /></div>
        <div v-else-if="image" class="stage" :style="{ width: `${zoom * 100}%` }">
          <img :src="image.url" :alt="current.name" draggable="false" loading="lazy" />
          <button
            v-for="m in pageMarkers"
            :key="m.id"
            type="button"
            class="marker"
            :style="{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, background: m.color ?? '#e11d48' }"
            :title="m.label ?? findEquipment(m.equipment_id)?.name ?? 'Repère'"
            @click.stop="selected = m"
          >
            <span>{{ m.label ?? findEquipment(m.equipment_id)?.name ?? '' }}</span>
          </button>
        </div>
        <div v-else-if="isCad(current)" class="center muted column">
          <i class="pi pi-pencil big" aria-hidden="true" />
          <span>Pas encore d'aperçu : ouvrez le plan dans DashCAD et enregistrez-le.</span>
        </div>
      </div>
      <div v-if="isCad(current) && linked.length" class="linked">
        <h4>Équipements sur ce plan ({{ linked.length }})</h4>
        <ul>
          <li v-for="l in linked" :key="l.marker.id">
            <button type="button" class="link-button" @click="selected = l.marker">{{ l.marker.label || l.equipment!.name }}</button>
            <span class="muted small"> — {{ l.equipment!.name }}, {{ l.equipment!.system }}</span>
          </li>
        </ul>
      </div>
    </section>
    <section v-else class="viewer center muted">Choisissez ou créez un plan.</section>

    <Dialog :visible="!!selected" :header="selected?.label ?? findEquipment(selected?.equipment_id ?? null)?.name ?? 'Repère'" modal :style="{ width: '440px' }" @update:visible="(v: boolean) => !v && (selected = null)">
      <template v-if="selected">
        <template v-if="findEquipment(selected.equipment_id)">
          <p><strong>{{ findEquipment(selected.equipment_id)!.name }}</strong> <span class="muted">— {{ findEquipment(selected.equipment_id)!.system }}</span></p>
          <p><Tag :value="findEquipment(selected.equipment_id)!.status.label" :severity="equipmentStatusSeverity(findEquipment(selected.equipment_id)!.status.value)" /></p>
          <p class="muted small">{{ placeLabel(site, findEquipment(selected.equipment_id)!.level_id, findEquipment(selected.equipment_id)!.room_id) }}</p>
          <div v-for="c in findEquipment(selected.equipment_id)!.characteristics" :key="c.label" class="small"><span class="muted">{{ c.label }} :</span> <code>{{ c.value }}</code></div>
        </template>
        <p v-else class="muted">Repère libre.</p>
      </template>
      <template #footer>
        <Button label="Fermer" text severity="secondary" @click="selected = null" />
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
.plans {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 1rem;
  min-height: 420px;
}

@media (max-width: 900px) {
  .plans {
    grid-template-columns: minmax(0, 1fr);
  }
}

.list {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem;
  border: 1px solid transparent;
  border-radius: 6px;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.item.active,
.item:hover {
  background: var(--p-content-hover-background);
  border-color: var(--p-content-border-color);
}

.viewer {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  flex-wrap: wrap;
}

.hint {
  margin: 0;
  color: var(--p-primary-color);
}

.canvas {
  overflow: auto;
  max-height: 75vh;
  border: 1px solid var(--p-content-border-color);
  border-radius: 6px;
  background: var(--p-content-hover-background);
}

.stage {
  position: relative;
  min-width: 100%;
}

.stage img {
  display: block;
  width: 100%;
  user-select: none;
}


.column {
  flex-direction: column;
  gap: 0.5rem;
  text-align: center;
  padding: 1rem;
}

.big {
  font-size: 2rem;
}

.linked h4 {
  margin: 0.25rem 0;
}

.linked ul {
  margin: 0;
  padding-left: 1.2rem;
}

.link-button {
  background: none;
  border: 0;
  padding: 0;
  color: var(--p-primary-color);
  font: inherit;
  cursor: pointer;
  text-decoration: underline;
}

.marker {
  position: absolute;
  transform: translate(-50%, -50%);
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid #fff;
  box-shadow: 0 1px 4px rgb(0 0 0 / 0.4);
  padding: 0;
  cursor: pointer;
}

.marker span {
  position: absolute;
  left: 20px;
  top: -3px;
  white-space: nowrap;
  font-size: 0.75rem;
  font-weight: 600;
  color: #111827;
  background: rgb(255 255 255 / 0.85);
  padding: 0 0.25rem;
  border-radius: 3px;
}

.marker span:empty {
  display: none;
}

.center {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 300px;
}


.grow {
  flex: 1;
}

.small {
  font-size: 0.85rem;
}
</style>
