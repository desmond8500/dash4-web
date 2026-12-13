<script setup lang="ts">
import { openFile, saveFile } from '@/utils/files'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import ContextMenu from 'primevue/contextmenu'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import ProgressSpinner from 'primevue/progressspinner'
import Select from 'primevue/select'
import Slider from 'primevue/slider'
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import ToggleSwitch from 'primevue/toggleswitch'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import type { MenuItem } from 'primevue/menuitem'
import {
  ApiError,
  angleFrom,
  groupLegend,
  PLAN_ICON_CATEGORIES,
  clampPosition,
  clampSize,
  layerKey,
  markerColor,
  normalizeAngle,
  planLayers,
  planLegend,
  visibleMarkers,
} from '@dash4/shared'
import type { Equipment, Plan, PlanIcon, PlanMarker, PlanMarkerPayload, Site } from '@dash4/shared'
import { api } from '@/services/api'
import { usePlanIconsStore } from '@/stores/planIcons'
import { matchesSearch } from '@/utils/listSearch'
import { legendLayout, legendPanelWidth, legendPlacement, legendScale, renderPlan, renderSize } from '@/utils/planRender'
import { planToDxf } from '@/utils/planDxf'
import { tintCanvas } from '@/utils/iconTint'
import { zipStore, type ZipEntry } from '@/utils/zip'
import PlanIconGlyph from '@/components/plans/PlanIconGlyph.vue'
import PlanLegendBox from '@/components/plans/PlanLegendBox.vue'

/**
 * Éditeur de plans d'un chantier : repères d'équipements avec icônes (taille, rotation, couleur),
 * déplacement à la souris, menu contextuel, calques par système, légende. Après chaque changement,
 * un aperçu de la page est envoyé au serveur : c'est lui qui va dans le DOE et le PDF du plan.
 */
const props = defineProps<{ projectId: string; planId?: string }>()
const router = useRouter()
const toast = useToast()
const confirm = useConfirm()
const iconsStore = usePlanIconsStore()

const COLORS = ['#e11d48', '#ea580c', '#ca8a04', '#16a34a', '#0891b2', '#2563eb', '#7c3aed', '#db2777', '#111827']

const site = ref<Site | null>(null)
const plans = ref<Plan[]>([])
const current = ref<Plan | null>(null)
const page = ref(1)
const base = ref<{ url: string; img: HTMLImageElement; pages: number } | null>(null)
const loadingImage = ref(false)
const zoom = ref(1)
const selectedId = ref<number | null>(null)
const stage = ref<HTMLElement | null>(null)
const viewport = ref<HTMLElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const uploading = ref(false)
const paletteTab = ref('equipment')
const paletteSearch = ref('')
const newLayer = ref<number | null>(null)
const lastSize = ref(0.03)
/** Outil de pose : équipement, icône de la bibliothèque ou repère libre. */
type Tool = { kind: 'equipment'; equipment: Equipment & { system: string } } | { kind: 'icon'; icon: PlanIcon } | { kind: 'free' }
const tool = ref<Tool | null>(null)

const canEdit = computed(() => !!site.value?.can.manage)
const errorDetail = (e: unknown) => (e instanceof ApiError ? (Object.values(e.errors)[0]?.[0] ?? e.message) : (e as Error).message)

// --- Données ------------------------------------------------------------------------------
const systems = computed(() => site.value?.systems ?? [])
const equipment = computed(() => systems.value.flatMap((s) => (s.equipment ?? []).map((e) => ({ ...e, system: s.name }))))
const equipmentById = computed(() => new Map(equipment.value.map((e) => [e.id, e])))
const equipmentName = (id: number | null) => (id ? (equipmentById.value.get(id)?.name ?? null) : null)
const placedIds = computed(() => new Set(plans.value.flatMap((p) => (p.markers ?? []).map((m) => m.equipment_id)).filter(Boolean)))
const iconById = computed(() => new Map(iconsStore.icons.map((i) => [i.id, i])))
const iconOf = (m: Pick<PlanMarker, 'icon_id'>) => (m.icon_id ? (iconById.value.get(m.icon_id) ?? null) : null)

const markers = computed(() => current.value?.markers ?? [])
const pageMarkers = computed(() => markers.value.filter((m) => m.page === page.value))
const hidden = computed(() => current.value?.settings.hidden_layers ?? [])
const shownMarkers = computed(() => visibleMarkers(pageMarkers.value, hidden.value))
const layers = computed(() => planLayers(markers.value, systems.value, hidden.value))
const selected = computed(() => markers.value.find((m) => m.id === selectedId.value) ?? null)
const legend = computed(() => planLegend(shownMarkers.value, iconsStore.icons, equipmentName))
const legendGroups = computed(() => groupLegend(legend.value))

// --- Légende : place et taille, à l'écran comme dans l'aperçu des PDF -----------------------
const legendShown = computed(() => !!current.value?.settings.legend && legend.value.length > 0)
const legendPos = computed(() => current.value?.settings.legend_position ?? 'below')
const legendSize = computed(() => current.value?.settings.legend_scale ?? 1)
/** Largeur du plan dans l'aperçu (px) et largeur de la colonne de légende. */
const planRenderWidth = computed(() => (base.value ? renderSize(base.value.img.naturalWidth, base.value.img.naturalHeight).width : 1600))
const planRenderHeight = computed(() => (base.value ? renderSize(base.value.img.naturalWidth, base.value.img.naturalHeight).height : 1000))
const panelRenderWidth = computed(() => legendPanelWidth(planRenderWidth.value, legendSize.value))
const belowColumns = computed(() => legendLayout(legendGroups.value.map((g) => g.entries.length), planRenderWidth.value, legendScale(planRenderWidth.value, legendSize.value)).columns)
/** Largeur affichée du plan, suivie pour garder les proportions de la légende. */
const planPx = ref(0)
let resizeObserver: ResizeObserver | undefined
watch(stage, (el) => {
  resizeObserver?.disconnect()
  if (!el) return
  resizeObserver = new ResizeObserver(([entry]) => (planPx.value = entry!.contentRect.width))
  resizeObserver.observe(el)
})
const legendUnit = computed(() => (planPx.value / planRenderWidth.value) * legendScale(planRenderWidth.value, legendSize.value))
/** Légende posée sur le plan : même calcul que l'aperçu (gardée dans le plan). */
const overlayStyle = computed(() => {
  const s = current.value!.settings
  const place = legendPlacement(legendGroups.value.map((g) => g.entries.length), { width: planRenderWidth.value, height: planRenderHeight.value }, 'overlay', legendSize.value, {
    x: s.legend_x,
    y: s.legend_y,
  })
  return {
    left: `${(place.x / planRenderWidth.value) * 100}%`,
    top: `${(place.y / planRenderHeight.value) * 100}%`,
    width: `${(panelRenderWidth.value / planRenderWidth.value) * 100}%`,
  }
})

let legendDrag: { startX: number; startY: number; x: number; y: number } | null = null
function startLegendDrag(e: PointerEvent): void {
  if (!canEdit.value || e.button !== 0 || !current.value) return
  legendDrag = { startX: e.clientX, startY: e.clientY, x: current.value.settings.legend_x, y: current.value.settings.legend_y }
  window.addEventListener('pointermove', onLegendMove)
  window.addEventListener('pointerup', onLegendUp, { once: true })
}
function onLegendMove(e: PointerEvent): void {
  if (!legendDrag || !stage.value || !current.value) return
  const rect = stage.value.getBoundingClientRect()
  const panel = panelRenderWidth.value / planRenderWidth.value
  current.value.settings.legend_x = clampPosition(Math.min(1 - panel, legendDrag.x + (e.clientX - legendDrag.startX) / rect.width))
  current.value.settings.legend_y = clampPosition(legendDrag.y + (e.clientY - legendDrag.startY) / rect.height)
}
function onLegendUp(): void {
  window.removeEventListener('pointermove', onLegendMove)
  if (!legendDrag || !current.value) return
  legendDrag = null
  // Ramène la position enregistrée dans le plan (comme à l'affichage)
  const s = current.value.settings
  const place = legendPlacement(legendGroups.value.map((g) => g.entries.length), { width: planRenderWidth.value, height: planRenderHeight.value }, 'overlay', legendSize.value, { x: s.legend_x, y: s.legend_y })
  updateSettings({ legend_x: clampPosition(place.x / planRenderWidth.value), legend_y: clampPosition(place.y / planRenderHeight.value) })
}
const LEGEND_POSITIONS = [
  { value: 'below', label: 'Sous le plan' },
  { value: 'right', label: 'À droite du plan' },
  { value: 'overlay', label: 'Sur le plan (à déplacer)' },
] as const
const labelOf = (m: PlanMarker) => (current.value?.settings.labels !== false && m.show_label ? (m.label ?? equipmentName(m.equipment_id)) : null)

const paletteEquipment = computed(() =>
  equipment.value
    .filter((e) => matchesSearch(paletteSearch.value, e.name, e.system, e.model, e.article?.designation))
    .sort((a, b) => Number(placedIds.value.has(a.id)) - Number(placedIds.value.has(b.id)) || a.system.localeCompare(b.system, 'fr') || a.name.localeCompare(b.name, 'fr', { numeric: true })),
)
const paletteIcons = computed(() => {
  const groups = new Map<string, PlanIcon[]>()
  for (const icon of iconsStore.icons.filter((i) => matchesSearch(paletteSearch.value, i.name, i.category))) {
    const key = icon.category || 'Sans catégorie'
    groups.set(key, [...(groups.get(key) ?? []), icon])
  }
  return [...groups.entries()].sort(([a], [b]) => categoryRank(a) - categoryRank(b) || a.localeCompare(b, 'fr'))
})
const categoryRank = (c: string) => (PLAN_ICON_CATEGORIES.includes(c) ? PLAN_ICON_CATEGORIES.indexOf(c) : 100)
const layerOptions = computed(() => [{ id: null as number | null, name: 'Sans système' }, ...systems.value.map((s) => ({ id: s.id as number | null, name: s.name }))])

// --- Chargement ---------------------------------------------------------------------------
async function load(): Promise<void> {
  const projectId = Number(props.projectId)
  const [s, p] = await Promise.all([api.sites.get(projectId), api.plans.list(projectId), iconsStore.load()])
  site.value = s
  plans.value = p
  const wanted = plans.value.find((x) => x.id === Number(props.planId)) ?? plans.value[0]
  if (wanted) await open(wanted)
}
onMounted(() => {
  void load().catch((e) => toast.add({ severity: 'error', summary: 'Plans indisponibles', detail: errorDetail(e), life: 6000 }))
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  resizeObserver?.disconnect()
  if (renderTimer) {
    clearTimeout(renderTimer)
    void doRender()
  }
  release()
})

function release(): void {
  if (base.value) URL.revokeObjectURL(base.value.url)
  base.value = null
}

async function open(plan: Plan, pageNumber = 1): Promise<void> {
  if (renderTimer) {
    clearTimeout(renderTimer)
    await doRender()
  }
  const same = current.value?.id === plan.id
  current.value = plan
  selectedId.value = null
  tool.value = null
  if (!same) void router.replace({ name: 'plan-editor', params: { projectId: props.projectId, planId: plan.id } })
  if (same && page.value === pageNumber && base.value) return
  page.value = pageNumber
  loadingImage.value = true
  release()
  try {
    const blob = await api.plans.file(plan)
    let url: string
    let pages = 1
    if (plan.kind === 'pdf') {
      const { pdfPageImage } = await import('@/utils/pdf')
      const result = await pdfPageImage(await blob.arrayBuffer(), pageNumber)
      url = result.url
      pages = result.pages
    } else {
      url = URL.createObjectURL(blob)
    }
    const img = new Image()
    img.src = url
    await img.decode()
    base.value = { url, img, pages }
    // Aperçu absent ou plus ancien que le plan : on le refait
    const render = plan.renders.find((r) => r.page === pageNumber)
    if (canEdit.value && (!render || (plan.updated_at && render.updated_at && render.updated_at < plan.updated_at))) scheduleRender(500)
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Plan illisible', detail: errorDetail(e), life: 5000 })
  } finally {
    loadingImage.value = false
  }
}

function replacePlan(plan: Plan): void {
  plans.value = plans.value.map((p) => (p.id === plan.id ? plan : p))
  if (current.value?.id === plan.id) current.value = plan
}

async function onUpload(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  uploading.value = true
  try {
    const plan = await api.plans.upload(Number(props.projectId), file, file.name)
    plans.value = [...plans.value, plan]
    await open(plan)
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Plan refusé', detail: errorDetail(e), life: 6000 })
  } finally {
    uploading.value = false
  }
}

function renamePlan(): void {
  const plan = current.value
  if (!plan) return
  const name = window.prompt('Nom du plan', plan.name)?.trim()
  if (name && name !== plan.name) void api.plans.update(plan.id, { name }).then(replacePlan)
}

function removePlan(): void {
  const plan = current.value
  if (!plan) return
  confirm.require({
    header: 'Supprimer le plan',
    message: `Supprimer « ${plan.name} » et ses ${plan.markers?.length ?? 0} repère(s) ?`,
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: async () => {
      await api.plans.remove(plan.id)
      plans.value = plans.value.filter((p) => p.id !== plan.id)
      current.value = null
      release()
      if (plans.value[0]) await open(plans.value[0])
    },
  })
}

// --- Aperçu pour les PDF ------------------------------------------------------------------
const renderState = ref<'idle' | 'pending' | 'saving' | 'saved' | 'error'>('idle')
let renderTimer: ReturnType<typeof setTimeout> | undefined
function scheduleRender(delay = 2500): void {
  if (!canEdit.value) return
  renderState.value = 'pending'
  clearTimeout(renderTimer)
  renderTimer = setTimeout(() => void doRender(), delay)
}
async function doRender(): Promise<void> {
  renderTimer = undefined
  const plan = current.value
  if (!plan || !base.value || !canEdit.value) return
  renderState.value = 'saving'
  try {
    const result = await renderPlan({
      base: base.value.img,
      markers: shownMarkers.value,
      icons: iconById.value,
      images: iconsStore.images,
      legend: plan.settings.legend ? legend.value : null,
      legendPosition: plan.settings.legend_position,
      legendSize: plan.settings.legend_scale,
      legendAt: { x: plan.settings.legend_x, y: plan.settings.legend_y },
      labelOf,
      title: plan.name,
    })
    const updated = await api.plans.uploadRender(plan.id, page.value, result.blob, result)
    // Ne garder que les aperçus : les repères ont pu changer pendant l'envoi
    const keep = plans.value.find((p) => p.id === plan.id)
    if (keep) replacePlan({ ...keep, renders: updated.renders })
    renderState.value = 'saved'
  } catch {
    renderState.value = 'error'
  }
}

// --- Export DXF (test) : DXF + fond + images des icônes, dans un ZIP -------------------------
const exportingDxf = ref(false)
function canvasPng(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? void b.arrayBuffer().then((buf) => resolve(new Uint8Array(buf))) : reject(new Error('Image impossible à créer.'))), 'image/png'),
  )
}
async function exportDxf(): Promise<void> {
  const plan = current.value
  if (!plan || !base.value) return
  exportingDxf.value = true
  try {
    const img = base.value.img
    const { width, height } = renderSize(img.naturalWidth, img.naturalHeight)
    const result = planToDxf({
      title: plan.name,
      width,
      height,
      markers: shownMarkers.value,
      icons: iconById.value,
      layerName: (m) => layers.value.find((l) => l.key === layerKey(m))?.name ?? 'Sans système',
      labelOf,
      equipmentName,
      legend: plan.settings.legend ? legend.value : null,
      background: 'fond.png',
      imageRatio: (icon) => {
        const im = iconsStore.images.get(icon.id)
        return im?.naturalWidth ? im.naturalWidth / im.naturalHeight : 1
      },
    })
    const files: ZipEntry[] = [{ name: 'plan.dxf', data: new TextEncoder().encode(result.dxf) }]
    const fond = document.createElement('canvas')
    fond.width = width
    fond.height = height
    const fctx = fond.getContext('2d')!
    fctx.fillStyle = '#ffffff'
    fctx.fillRect(0, 0, width, height)
    fctx.drawImage(img, 0, 0, width, height)
    files.push({ name: 'fond.png', data: await canvasPng(fond) })
    for (const req of result.images) {
      const im = iconsStore.images.get(req.icon.id)
      if (!im?.naturalWidth) continue
      const c = document.createElement('canvas')
      c.width = req.width
      c.height = req.height
      c.getContext('2d')!.drawImage(req.icon.tintable ? tintCanvas(im, req.color) : im, 0, 0, req.width, req.height)
      files.push({ name: req.path, data: await canvasPng(c) })
    }
    files.push({
      name: 'LISEZMOI.txt',
      data: new TextEncoder().encode(
        [
          `Plan « ${plan.name} » exporté de Dash4 (DXF AutoCAD 2007).`,
          '',
          '- Décompresser le dossier entier : le DXF lie fond.png et le dossier icones (images à côté du fichier).',
          `- Unité : 1 = 1 pixel de l'image du plan (${width} × ${height}). Mettre à l'échelle avec une cote connue (commande ECHELLE / SCALE, option Référence).`,
          '- Calques : un par système, FOND (verrouillé), LEGENDE.',
          '- Chaque repère est un bloc avec les attributs NOM (affiché), EQUIPEMENT, SYSTEME, ICONE (masqués, utilisables par EXTRACTDONNEES).',
          '- Seuls les calques affichés dans Dash4 sont exportés.',
        ].join('\r\n'),
      ),
    })
    const safe = plan.name.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim() || 'plan'
    saveFile(new Blob([zipStore(files) as Uint8Array<ArrayBuffer>], { type: 'application/zip' }), `${safe} - DXF.zip`)
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Export DXF impossible', detail: errorDetail(e), life: 5000 })
  } finally {
    exportingDxf.value = false
  }
}

async function openPdf(): Promise<void> {
  if (!current.value) return
  if (renderTimer) {
    clearTimeout(renderTimer)
    await doRender()
  }
  openFile(await api.plans.pdf(current.value.id))
}

// --- Repères : création, modification ----------------------------------------------------
async function saveMarker(m: PlanMarker, payload: PlanMarkerPayload, before?: PlanMarkerPayload): Promise<void> {
  record({ type: 'update', id: m.id, before: before ?? pick(m, payload), after: { ...payload } })
  Object.assign(m, payload)
  try {
    replacePlan(await api.plans.updateMarker(m.id, payload))
    scheduleRender()
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Repère non enregistré', detail: errorDetail(e), life: 5000 })
    if (current.value) replacePlan({ ...current.value, markers: (await api.plans.list(Number(props.projectId))).find((p) => p.id === current.value!.id)?.markers ?? [] })
  }
}

async function createMarker(payload: PlanMarkerPayload & { x: number; y: number }): Promise<number | null> {
  if (!current.value) return null
  const uuid = crypto.randomUUID()
  const data = { page: page.value, size: lastSize.value, ...payload }
  try {
    const plan = await api.plans.addMarker(current.value.id, { ...data, client_uuid: uuid })
    replacePlan(plan)
    const id = plan.markers?.find((m) => m.client_uuid === uuid)?.id ?? null
    selectedId.value = id
    if (id) record({ type: 'create', id, data })
    scheduleRender()
    return id
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Repère refusé', detail: errorDetail(e), life: 5000 })
    return null
  }
}

function toolPayload(t: Tool): PlanMarkerPayload {
  if (t.kind === 'equipment') return { equipment_id: t.equipment.id }
  if (t.kind === 'icon') return { plan_icon_id: t.icon.id, installed_system_id: newLayer.value, color: t.icon.color }
  return { installed_system_id: newLayer.value }
}

async function placeAt(x: number, y: number, t: Tool): Promise<void> {
  await createMarker({ x: clampPosition(x), y: clampPosition(y), ...toolPayload(t) })
  // Un équipement se place une fois ; une icône se pose autant de fois qu'on veut
  if (t.kind === 'equipment') tool.value = null
}

function duplicate(m: PlanMarker): void {
  void createMarker({
    x: clampPosition(m.x + 0.02), y: clampPosition(m.y + 0.02), size: m.size, rotation: m.rotation, mirrored: m.mirrored, color: m.color, plan_icon_id: m.plan_icon_id,
    installed_system_id: m.installed_system_id ?? m.layer_id, label: m.label, show_label: m.show_label,
  })
}

function removeMarker(m: PlanMarker): void {
  record({ type: 'delete', id: m.id, data: markerData(m) })
  if (current.value) current.value = { ...current.value, markers: markers.value.filter((x) => x.id !== m.id) }
  selectedId.value = null
  void api.plans.removeMarker(m.id).then((plan) => {
    replacePlan(plan)
    scheduleRender()
  })
}

// --- Souris : poser, déplacer, redimensionner, pivoter ------------------------------------
function relative(e: { clientX: number; clientY: number }): { x: number; y: number } {
  const rect = stage.value!.getBoundingClientRect()
  return { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height }
}

function onStagePointerDown(e: PointerEvent): void {
  if (e.button !== 0) return
  if (mode.value === 'pan') return startPan(e)
  if (tool.value && canEdit.value) {
    const { x, y } = relative(e)
    void placeAt(x, y, tool.value)
    return
  }
  selectedId.value = null
}

type Drag = { kind: 'move' | 'resize' | 'rotate'; marker: PlanMarker; startX: number; startY: number; origin: { x: number; y: number; size: number; rotation: number }; moved: boolean }
let drag: Drag | null = null

function startDrag(e: PointerEvent, m: PlanMarker, kind: Drag['kind']): void {
  if (e.button !== 0) return
  if (mode.value === 'pan') return startPan(e)
  selectedId.value = m.id
  if (!canEdit.value) return
  drag = { kind, marker: m, startX: e.clientX, startY: e.clientY, origin: { x: m.x, y: m.y, size: m.size, rotation: m.rotation }, moved: false }
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragEnd, { once: true })
}

function onDragMove(e: PointerEvent): void {
  if (!drag || !stage.value) return
  const rect = stage.value.getBoundingClientRect()
  const m = drag.marker
  if (Math.abs(e.clientX - drag.startX) + Math.abs(e.clientY - drag.startY) > 3) drag.moved = true
  if (!drag.moved) return
  const cx = rect.left + drag.origin.x * rect.width
  const cy = rect.top + drag.origin.y * rect.height
  if (drag.kind === 'move') {
    m.x = clampPosition(drag.origin.x + (e.clientX - drag.startX) / rect.width)
    m.y = clampPosition(drag.origin.y + (e.clientY - drag.startY) / rect.height)
  } else if (drag.kind === 'resize') {
    const half = Math.max(Math.abs(e.clientX - cx), Math.abs(e.clientY - cy))
    m.size = clampSize((half * 2) / rect.width)
  } else {
    m.rotation = angleFrom(cx, cy, e.clientX, e.clientY, e.shiftKey ? 1 : 15)
  }
}

function onDragEnd(): void {
  window.removeEventListener('pointermove', onDragMove)
  const d = drag
  drag = null
  if (!d || !d.moved) return
  const m = d.marker
  if (d.kind === 'move') void saveMarker(m, { x: m.x, y: m.y }, { x: d.origin.x, y: d.origin.y })
  else if (d.kind === 'resize') {
    lastSize.value = m.size
    void saveMarker(m, { size: m.size }, { size: d.origin.size })
  } else void saveMarker(m, { rotation: m.rotation }, { rotation: d.origin.rotation })
}

// Glisser un équipement ou une icône de la palette sur le plan
function onPaletteDragStart(e: DragEvent, t: Tool): void {
  tool.value = null
  dragTool = t
  e.dataTransfer?.setData('text/plain', 'dash4-plan')
}
let dragTool: Tool | null = null
function onDrop(e: DragEvent): void {
  if (!dragTool || !canEdit.value) return
  const { x, y } = relative(e)
  void placeAt(x, y, dragTool)
  dragTool = null
}

function onWheel(e: WheelEvent): void {
  if (!e.ctrlKey) return
  e.preventDefault()
  setZoom(zoom.value * (e.deltaY < 0 ? 1.15 : 1 / 1.15))
}
function setZoom(z: number): void {
  zoom.value = Math.min(6, Math.max(0.25, Math.round(z * 100) / 100))
}

// --- Clavier ------------------------------------------------------------------------------
function onKeydown(e: KeyboardEvent): void {
  const target = e.target as HTMLElement | null
  if (target && (target.closest('input, textarea, [contenteditable="true"], .p-dialog') || target.isContentEditable)) return
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    void (e.shiftKey ? redo() : undo())
    return
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
    e.preventDefault()
    void redo()
    return
  }
  if (e.key === 'Escape') {
    tool.value = null
    selectedId.value = null
    return
  }
  const m = selected.value
  if (!m || !canEdit.value) return
  const step = e.shiftKey ? 0.01 : 0.002
  const nudges: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
  if (nudges[e.key]) {
    e.preventDefault()
    const [dx, dy] = nudges[e.key]!
    m.x = clampPosition(m.x + dx)
    m.y = clampPosition(m.y + dy)
    queueSave(m, () => ({ x: m.x, y: m.y }))
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault()
    removeMarker(m)
  } else if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey) {
    void saveMarker(m, { mirrored: !m.mirrored })
  } else if (e.key.toLowerCase() === 'r') {
    m.rotation = normalizeAngle(m.rotation + (e.shiftKey ? -15 : 15))
    queueSave(m, () => ({ rotation: m.rotation }))
  } else if (e.key === '+' || e.key === '=') {
    m.size = clampSize(m.size * 1.15)
    queueSave(m, () => ({ size: m.size }))
  } else if (e.key === '-') {
    m.size = clampSize(m.size / 1.15)
    queueSave(m, () => ({ size: m.size }))
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
    e.preventDefault()
    duplicate(m)
  }
}
let saveTimer: ReturnType<typeof setTimeout> | undefined
function queueSave(m: PlanMarker, payload: () => PlanMarkerPayload): void {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => void saveMarker(m, payload()), 400)
}

// --- Menu contextuel ----------------------------------------------------------------------
const menu = ref<InstanceType<typeof ContextMenu> | null>(null)
const menuTarget = ref<PlanMarker | null>(null)
const menuPoint = ref<{ x: number; y: number } | null>(null)
const menuItems = computed<MenuItem[]>(() => {
  const m = menuTarget.value
  if (!canEdit.value) return m ? [{ label: 'Sélectionner', icon: 'pi pi-check', command: () => (selectedId.value = m.id) }] : []
  if (!m) {
    const p = menuPoint.value
    return [
      { label: 'Poser un repère libre ici', icon: 'pi pi-map-marker', command: () => p && void placeAt(p.x, p.y, { kind: 'free' }) },
      ...(tool.value ? [{ label: 'Arrêter la pose', icon: 'pi pi-times', command: () => (tool.value = null) }] : []),
    ]
  }
  return [
    { label: 'Dupliquer', icon: 'pi pi-copy', command: () => duplicate(m) },
    { label: 'Pivoter de 90°', icon: 'pi pi-replay', command: () => void saveMarker(m, { rotation: normalizeAngle(m.rotation + 90) }) },
    { label: 'Remettre droit', icon: 'pi pi-arrow-up', disabled: m.rotation === 0, command: () => void saveMarker(m, { rotation: 0 }) },
    { label: m.mirrored ? 'Annuler le miroir' : 'Miroir (gauche ↔ droite)', icon: 'pi pi-arrow-right-arrow-left', command: () => void saveMarker(m, { mirrored: !m.mirrored }) },
    { label: 'Agrandir', icon: 'pi pi-plus', command: () => void saveMarker(m, { size: clampSize(m.size * 1.25) }) },
    { label: 'Réduire', icon: 'pi pi-minus', command: () => void saveMarker(m, { size: clampSize(m.size / 1.25) }) },
    {
      label: 'Couleur',
      icon: 'pi pi-palette',
      items: [
        { label: "Couleur de l'icône", command: () => void saveMarker(m, { color: null }) },
        ...COLORS.map((c) => ({ label: c, icon: 'pi pi-circle-fill', style: { color: c }, command: () => void saveMarker(m, { color: c }) })),
      ],
    },
    { label: "Changer d'icône…", icon: 'pi pi-th-large', command: () => openIconPicker(m) },
    { label: m.show_label ? 'Masquer le nom' : 'Afficher le nom', icon: 'pi pi-tag', command: () => void saveMarker(m, { show_label: !m.show_label }) },
    {
      label: 'Calque',
      icon: 'pi pi-clone',
      items: layerOptions.value.map((l) => ({
        label: l.name,
        icon: (m.installed_system_id ?? m.layer_id) === l.id ? 'pi pi-check' : undefined,
        command: () => void saveMarker(m, { installed_system_id: l.id }),
      })),
    },
    { separator: true },
    { label: 'Supprimer', icon: 'pi pi-trash', class: 'danger', command: () => removeMarker(m) },
  ]
})
function openMenu(e: MouseEvent, m: PlanMarker | null): void {
  menuTarget.value = m
  menuPoint.value = m ? null : relative(e)
  if (m) selectedId.value = m.id
  void nextTick(() => menu.value?.show(e))
}

// --- Icônes -------------------------------------------------------------------------------
const pickerFor = ref<PlanMarker | null>(null)
function openIconPicker(m: PlanMarker): void {
  pickerFor.value = m
}
function pickIcon(icon: PlanIcon | null): void {
  const m = pickerFor.value
  pickerFor.value = null
  if (m) void saveMarker(m, { plan_icon_id: icon?.id ?? null, ...(icon?.color ? { color: null } : {}) })
}

// --- Calques et affichage -----------------------------------------------------------------
let settingsTimer: ReturnType<typeof setTimeout> | undefined
function updateSettings(change: Partial<Plan['settings']>): void {
  const plan = current.value
  if (!plan) return
  replacePlan({ ...plan, settings: { ...plan.settings, ...change } })
  scheduleRender()
  if (!canEdit.value) return
  clearTimeout(settingsTimer)
  settingsTimer = setTimeout(() => void api.plans.update(plan.id, { settings: current.value!.settings }).then((p) => replacePlan({ ...p, renders: current.value?.renders ?? p.renders })), 500)
}
function toggleLayer(key: string): void {
  const list = hidden.value.includes(key) ? hidden.value.filter((k) => k !== key) : [...hidden.value, key]
  updateSettings({ hidden_layers: list })
  if (selected.value && list.includes(layerKey(selected.value))) selectedId.value = null
}
function onlyLayer(key: string): void {
  updateSettings({ hidden_layers: layers.value.map((l) => l.key).filter((k) => k !== key) })
}

// --- Panneau de propriétés ----------------------------------------------------------------
const labelDraft = ref('')
watch(selected, (m) => (labelDraft.value = m?.label ?? ''), { immediate: true })
function saveLabel(): void {
  const m = selected.value
  if (m && (labelDraft.value.trim() || null) !== m.label) void saveMarker(m, { label: labelDraft.value.trim() || null })
}
const sizePercent = computed({
  get: () => Math.round((selected.value?.size ?? 0.03) * 1000) / 10,
  set: (v: number) => {
    if (selected.value) selected.value.size = clampSize(v / 100)
  },
})
function onSizeEnd(): void {
  const m = selected.value
  if (m) {
    lastSize.value = m.size
    void saveMarker(m, { size: m.size })
  }
}
const rotation = computed({
  get: () => selected.value?.rotation ?? 0,
  set: (v: number) => {
    if (selected.value) selected.value.rotation = normalizeAngle(v)
  },
})
const equipmentOptions = computed(() => [
  { id: null as number | null, label: 'Aucun (repère libre)' },
  ...equipment.value.map((e) => ({ id: e.id as number | null, label: `${placedIds.value.has(e.id) && e.id !== selected.value?.equipment_id ? '✓ ' : ''}${e.name} — ${e.system}` })),
])


// --- Annuler / rétablir -------------------------------------------------------------------
type MarkerData = PlanMarkerPayload & { x: number; y: number; page: number }
type Step =
  | { type: 'update'; id: number; before: PlanMarkerPayload; after: PlanMarkerPayload }
  | { type: 'create'; id: number; data: MarkerData }
  | { type: 'delete'; id: number; data: MarkerData }
const undoStack = ref<Step[]>([])
const redoStack = ref<Step[]>([])
let replaying = false
function record(step: Step): void {
  if (replaying) return
  undoStack.value = [...undoStack.value.slice(-49), step]
  redoStack.value = []
}
function pick(m: PlanMarker, payload: PlanMarkerPayload): PlanMarkerPayload {
  const out: Record<string, unknown> = {}
  for (const k of Object.keys(payload)) out[k] = (m as unknown as Record<string, unknown>)[k] ?? null
  return out as PlanMarkerPayload
}
function markerData(m: PlanMarker): MarkerData {
  return {
    page: m.page, x: m.x, y: m.y, size: m.size, rotation: m.rotation, mirrored: m.mirrored, color: m.color, label: m.label, show_label: m.show_label,
    plan_icon_id: m.plan_icon_id, equipment_id: m.equipment_id, installed_system_id: m.installed_system_id ?? m.layer_id ?? null,
  }
}
/** Un repère recréé change d'identifiant : on met à jour l'historique. */
function remap(oldId: number, newId: number): void {
  for (const st of [...undoStack.value, ...redoStack.value]) if (st.id === oldId) st.id = newId
}
async function apply(step: Step, reverse: boolean): Promise<void> {
  const m = markers.value.find((x) => x.id === step.id)
  if (step.type === 'update') {
    if (m) await saveMarker(m, reverse ? step.before : step.after)
  } else if ((step.type === 'create') === reverse) {
    if (m) removeMarker(m)
  } else {
    if (step.data.page !== page.value && current.value) await open(current.value, step.data.page)
    const id = await createMarker(step.data)
    if (id) remap(step.id, id)
  }
}
async function undo(): Promise<void> {
  const step = undoStack.value.at(-1)
  if (!step || !canEdit.value) return
  undoStack.value = undoStack.value.slice(0, -1)
  replaying = true
  try {
    await apply(step, true)
  } finally {
    replaying = false
  }
  redoStack.value = [...redoStack.value, step]
}
async function redo(): Promise<void> {
  const step = redoStack.value.at(-1)
  if (!step || !canEdit.value) return
  redoStack.value = redoStack.value.slice(0, -1)
  replaying = true
  try {
    await apply(step, false)
  } finally {
    replaying = false
  }
  undoStack.value = [...undoStack.value, step]
}
watch(() => current.value?.id, () => {
  undoStack.value = []
  redoStack.value = []
})

// --- Outils d'affichage : main, zoom, plein écran, panneaux ------------------------------
const mode = ref<'select' | 'pan'>('select')
let pan: { x: number; y: number; left: number; top: number } | null = null
function startPan(e: PointerEvent): void {
  if (!viewport.value) return
  pan = { x: e.clientX, y: e.clientY, left: viewport.value.scrollLeft, top: viewport.value.scrollTop }
  window.addEventListener('pointermove', onPan)
  window.addEventListener('pointerup', () => {
    pan = null
    window.removeEventListener('pointermove', onPan)
  }, { once: true })
}
function onPan(e: PointerEvent): void {
  if (!pan || !viewport.value) return
  viewport.value.scrollLeft = pan.left - (e.clientX - pan.x)
  viewport.value.scrollTop = pan.top - (e.clientY - pan.y)
}
const ZOOMS = [
  { label: 'Ajuster', value: 1 },
  ...[0.5, 0.75, 1.25, 1.5, 2, 3, 4].map((z) => ({ label: `${Math.round(z * 100)} %`, value: z })),
]
const editorEl = ref<HTMLElement | null>(null)
const fullscreen = ref(false)
function toggleFullscreen(): void {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void editorEl.value?.requestFullscreen?.()
}
function onFullscreenChange(): void {
  fullscreen.value = document.fullscreenElement === editorEl.value
}
onMounted(() => document.addEventListener('fullscreenchange', onFullscreenChange))
onBeforeUnmount(() => document.removeEventListener('fullscreenchange', onFullscreenChange))
const rightTab = ref<'props' | 'layers'>('props')
const legendBarOpen = ref(true)
watch(selectedId, (id) => {
  if (id) rightTab.value = 'props'
})

// --- Palette : filtre par système, repère d'un équipement déjà placé ----------------------
const systemFilter = ref<number>(0)
const systemOptions = computed(() => [{ id: 0, name: 'Tous les systèmes' }, ...systems.value.map((s) => ({ id: s.id, name: s.name }))])
const filteredEquipment = computed(() =>
  paletteEquipment.value.filter((e) => systemFilter.value === 0 || e.installed_system_id === systemFilter.value),
)
/** Équipement déjà posé : on affiche son repère (page et sélection) plutôt que d'en poser un second. */
async function pickEquipment(e: Equipment & { system: string }): Promise<void> {
  if (!placedIds.value.has(e.id)) {
    if (canEdit.value) tool.value = { kind: 'equipment', equipment: e }
    return
  }
  const plan = plans.value.find((p) => p.markers?.some((m) => m.equipment_id === e.id))
  const m = plan?.markers?.find((x) => x.equipment_id === e.id)
  if (!plan || !m) return
  if (current.value?.id !== plan.id || page.value !== m.page) await open(plan, m.page)
  selectedId.value = m.id
}

// --- Propriétés : repère précédent / suivant ----------------------------------------------
function stepMarker(delta: number): void {
  const list = shownMarkers.value
  if (!list.length) return
  const i = list.findIndex((m) => m.id === selectedId.value)
  selectedId.value = list[(i + delta + list.length) % list.length]!.id
}
const fileLabel = computed(() => (current.value?.kind === 'pdf' ? `PDF · ${base.value?.pages ?? 1} page${(base.value?.pages ?? 1) > 1 ? 's' : ''}` : 'Image'))
const saveChip = computed(() => ({ idle: 'Sauvegarde automatique', pending: 'Enregistré · aperçu PDF à venir', saving: 'Mise à jour de l’aperçu PDF…', saved: 'Sauvegarde automatique', error: 'Aperçu PDF non envoyé' })[renderState.value])

const renderLabel = computed(() => ({ idle: '', pending: 'Aperçu PDF à mettre à jour…', saving: 'Mise à jour de l’aperçu PDF…', saved: 'Aperçu PDF à jour', error: "Aperçu PDF non envoyé" })[renderState.value])
</script>

<template>
  <div ref="editorEl" class="editor" :class="{ fullscreen }">
    <!-- En-tête du plan : nom, projet, bâtiment, niveau, fichier, sauvegarde -->
    <header class="plan-head">
      <Button icon="pi pi-arrow-left" text rounded aria-label="Retour au projet" title="Retour au projet" @click="router.push({ name: 'project', params: { id: props.projectId }, query: { onglet: 'chantier' } })" />
      <div class="ph-title">
        <div class="ph-name">
          <Select
            v-if="plans.length > 1"
            :model-value="current?.id"
            :options="plans"
            option-label="name"
            option-value="id"
            class="plan-select"
            aria-label="Plan affiché"
            @update:model-value="(id) => open(plans.find((x) => x.id === id)!)"
          />
          <h1 v-else>{{ current?.name ?? 'Plans' }}</h1>
          <Button v-if="canEdit && current" icon="pi pi-pencil" text rounded size="small" aria-label="Renommer le plan" title="Renommer le plan" @click="renamePlan" />
          <template v-if="site?.can.create">
            <input ref="fileInput" type="file" accept="application/pdf,image/png,image/jpeg,image/webp" hidden @change="onUpload" />
            <Button icon="pi pi-upload" text rounded size="small" :loading="uploading" aria-label="Envoyer un plan" title="Envoyer un plan (PDF ou image)" @click="fileInput?.click()" />
          </template>
          <Button v-if="current && site?.can.delete" icon="pi pi-trash" text rounded severity="danger" size="small" aria-label="Supprimer le plan" title="Supprimer le plan" @click="removePlan" />
        </div>
        <RouterLink v-if="site" :to="{ name: 'project', params: { id: props.projectId } }" class="ph-project">Projet : {{ site.project.name }}</RouterLink>
      </div>
      <div v-if="current" class="ph-facts">
        <div class="ph-fact"><i class="pi pi-building" aria-hidden="true" /><span><b>{{ site?.project.name }}</b><small>Projet</small></span></div>
        <div v-if="current.building" class="ph-fact"><i class="pi pi-th-large" aria-hidden="true" /><span><b>{{ current.building.name }}</b><small>Bâtiment</small></span></div>
        <div v-if="current.level" class="ph-fact"><i class="pi pi-clone" aria-hidden="true" /><span><b>{{ current.level.name }}</b><small>Niveau</small></span></div>
        <div class="ph-fact"><i :class="current.kind === 'pdf' ? 'pi pi-file-pdf' : 'pi pi-image'" aria-hidden="true" /><span><b>{{ fileLabel }}</b><small>Plan importé</small></span></div>
      </div>
      <span class="grow" />
      <span v-if="canEdit && current" class="save-chip" :class="renderState"><i :class="renderState === 'error' ? 'pi pi-exclamation-triangle' : renderState === 'saving' || renderState === 'pending' ? 'pi pi-spin pi-spinner' : 'pi pi-check-circle'" aria-hidden="true" /> {{ saveChip }}</span>
    </header>

    <!-- Barre d'outils -->
    <div v-if="current" class="toolbar" role="toolbar" aria-label="Outils du plan">
      <div class="tgroup">
        <Button icon="pi pi-undo" text rounded size="small" :disabled="!canEdit || !undoStack.length" aria-label="Annuler" title="Annuler (Ctrl+Z)" @click="undo" />
        <Button icon="pi pi-refresh" text rounded size="small" :disabled="!canEdit || !redoStack.length" aria-label="Rétablir" title="Rétablir (Ctrl+Maj+Z)" @click="redo" />
      </div>
      <div class="tgroup">
        <Button icon="pi pi-arrow-up-left" :text="mode !== 'select'" rounded size="small" aria-label="Sélection" title="Sélectionner et déplacer les repères" :aria-pressed="mode === 'select'" @click="mode = 'select'" />
        <Button icon="pi pi-arrows-alt" :text="mode !== 'pan'" rounded size="small" aria-label="Main" title="Se déplacer sur le plan" :aria-pressed="mode === 'pan'" @click="mode = 'pan'" />
      </div>
      <div class="tgroup">
        <Button icon="pi pi-search-minus" text rounded size="small" aria-label="Dézoomer" title="Dézoomer (−)" @click="setZoom(zoom / 1.25)" />
        <Select
          :model-value="ZOOMS.some((z) => z.value === zoom) ? zoom : null"
          :options="ZOOMS"
          option-label="label"
          option-value="value"
          :placeholder="`${Math.round(zoom * 100)} %`"
          class="zoom-select"
          aria-label="Zoom"
          @update:model-value="(v) => setZoom(v)"
        />
        <Button icon="pi pi-search-plus" text rounded size="small" aria-label="Zoomer" title="Zoomer (+)" @click="setZoom(zoom * 1.25)" />
      </div>
      <div v-if="base && base.pages > 1" class="tgroup pages">
        <Button icon="pi pi-chevron-left" text rounded size="small" :disabled="page <= 1" aria-label="Page précédente" @click="open(current!, page - 1)" />
        <span class="page-label">Page {{ page }} / {{ base.pages }}</span>
        <Button icon="pi pi-chevron-right" text rounded size="small" :disabled="page >= base.pages" aria-label="Page suivante" @click="open(current!, page + 1)" />
      </div>
      <Button :icon="fullscreen ? 'pi pi-window-minimize' : 'pi pi-window-maximize'" text rounded size="small" :aria-label="fullscreen ? 'Quitter le plein écran' : 'Plein écran'" :title="fullscreen ? 'Quitter le plein écran' : 'Plein écran'" @click="toggleFullscreen" />
      <span class="grow" />
      <Button label="Calques" icon="pi pi-clone" severity="secondary" :outlined="rightTab !== 'layers'" size="small" @click="rightTab = 'layers'" />
      <Button
        label="Légende"
        icon="pi pi-list"
        severity="secondary"
        :outlined="!current.settings.legend"
        size="small"
        :disabled="!canEdit"
        :aria-pressed="current.settings.legend"
        title="Afficher la légende sur le plan et dans le PDF"
        @click="updateSettings({ legend: !current.settings.legend })"
      />
      <Button label="PDF du plan" icon="pi pi-file-pdf" size="small" @click="openPdf" />
      <Button
        label="DXF"
        icon="pi pi-download"
        size="small"
        severity="secondary"
        outlined
        :loading="exportingDxf"
        title="Exporter pour AutoCAD (DXF, fond et icônes dans un ZIP) — en test"
        @click="exportDxf"
      />
    </div>

    <div class="body">
      <!-- Palette : équipements du chantier et icônes -->
      <aside class="side left" aria-label="Palette">
        <p v-if="!plans.length" class="muted small empty-plans">Aucun plan. Envoyez un PDF ou une image (un DWG est à exporter en PDF).</p>
        <template v-else-if="current">
          <Tabs v-model:value="paletteTab">
            <TabList>
              <Tab value="equipment">Équipements</Tab>
              <Tab value="icons">Icônes</Tab>
            </TabList>
          </Tabs>
          <IconField class="pal-search">
            <InputIcon class="pi pi-search" />
            <InputText v-model="paletteSearch" :placeholder="paletteTab === 'equipment' ? 'Rechercher un équipement…' : 'Rechercher une icône…'" aria-label="Rechercher dans la palette" />
          </IconField>
          <div v-if="tool" class="tool-active">
            <span class="grow">
              Cliquez sur le plan pour poser
              <strong>{{ tool.kind === 'equipment' ? tool.equipment.name : tool.kind === 'icon' ? tool.icon.name : 'un repère libre' }}</strong>
            </span>
            <Button icon="pi pi-times" text rounded size="small" aria-label="Arrêter la pose" @click="tool = null" />
          </div>
          <template v-if="paletteTab === 'equipment'">
            <Select v-model="systemFilter" :options="systemOptions" option-label="name" option-value="id" class="sys-filter" aria-label="Système" />
            <p v-if="!equipment.length" class="muted small">Aucun équipement : ajoutez-les dans les systèmes du chantier.</p>
            <div class="pal-list">
              <button
                v-for="e in filteredEquipment"
                :key="e.id"
                type="button"
                class="pal-item"
                :class="{ active: tool?.kind === 'equipment' && tool.equipment.id === e.id, placed: placedIds.has(e.id) }"
                :draggable="canEdit && !placedIds.has(e.id)"
                :title="placedIds.has(e.id) ? 'Déjà placé : cliquer pour voir son repère' : canEdit ? 'Cliquer puis cliquer sur le plan, ou glisser sur le plan' : e.name"
                @click="pickEquipment(e)"
                @dragstart="onPaletteDragStart($event, { kind: 'equipment', equipment: e })"
              >
                <span class="pal-icon"><PlanIconGlyph :icon="iconsStore.byId(e.article?.plan_icon_id)" :color="iconsStore.byId(e.article?.plan_icon_id)?.color ?? '#e11d48'" /></span>
                <span class="grow pal-text">
                  <span class="pal-name">{{ e.name }}</span>
                  <span class="muted small">{{ [e.model, e.system].filter(Boolean).join(' · ') }}</span>
                </span>
                <span v-if="placedIds.has(e.id)" class="placed-chip"><i class="pi pi-check" aria-hidden="true" /> Déjà placé</span>
              </button>
            </div>
          </template>
          <template v-else>
            <div v-if="canEdit" class="form-field">
              <label for="new-layer">Calque des nouveaux repères</label>
              <Select input-id="new-layer" v-model="newLayer" :options="layerOptions" option-label="name" option-value="id" />
            </div>
            <button v-if="canEdit" type="button" class="pal-item" :class="{ active: tool?.kind === 'free' }" @click="tool = { kind: 'free' }">
              <span class="pal-icon"><PlanIconGlyph :icon="null" color="#e11d48" /></span>
              <span class="grow">Repère libre</span>
            </button>
            <template v-for="[category, list] in paletteIcons" :key="category">
              <h4>{{ category }}</h4>
              <div class="icon-grid">
                <button
                  v-for="icon in list"
                  :key="icon.id"
                  type="button"
                  class="icon-cell"
                  :class="{ active: tool?.kind === 'icon' && tool.icon.id === icon.id }"
                  :title="icon.name"
                  :disabled="!canEdit"
                  draggable="true"
                  @click="tool = { kind: 'icon', icon }"
                  @dragstart="onPaletteDragStart($event, { kind: 'icon', icon })"
                >
                  <span class="pal-icon big"><PlanIconGlyph :icon="icon" :color="icon.color ?? '#e11d48'" /></span>
                  <span class="small">{{ icon.name }}</span>
                </button>
              </div>
            </template>
            <Button label="Gérer la bibliothèque d'icônes" icon="pi pi-cog" text size="small" @click="router.push({ name: 'plan-icons' })" />
          </template>
        </template>
      </aside>

      <main ref="viewport" class="canvas" :class="{ panning: mode === 'pan' }" @wheel="onWheel">
        <div v-if="loadingImage" class="center"><ProgressSpinner /></div>
        <div v-else-if="!current" class="center muted">Choisissez ou envoyez un plan.</div>
        <div
          v-else-if="base"
          class="stage"
          :class="[`legend-${legendPos}`, { placing: !!tool }]"
          :style="{ width: `${zoom * 100}%`, ...(legendPos === 'right' && legendShown ? { gridTemplateColumns: `${planRenderWidth}fr ${panelRenderWidth}fr` } : {}) }"
        >
          <div
            ref="stage"
            class="plan-area"
            @pointerdown="onStagePointerDown"
            @contextmenu.prevent="openMenu($event, null)"
            @dragover.prevent
            @drop.prevent="onDrop"
          >
            <img :src="base.url" :alt="current.name" draggable="false" />
            <div
              v-for="m in shownMarkers"
              :key="m.id"
              class="marker"
              :class="{ selected: m.id === selectedId, editable: canEdit }"
              :style="{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, width: `${m.size * 100}%` }"
              :title="m.label ?? equipmentName(m.equipment_id) ?? 'Repère'"
              @pointerdown.stop="startDrag($event, m, 'move')"
              @contextmenu.prevent.stop="openMenu($event, m)"
            >
              <div class="glyph" :style="{ transform: `rotate(${m.rotation}deg)` }">
                <PlanIconGlyph :icon="iconOf(m)" :color="markerColor(m, iconOf(m))" :mirrored="m.mirrored" />
              </div>
              <span v-if="labelOf(m)" class="label">{{ labelOf(m) }}</span>
              <template v-if="m.id === selectedId && canEdit">
                <span class="handle resize" title="Redimensionner" @pointerdown.stop="startDrag($event, m, 'resize')" />
                <span class="handle rotate" title="Pivoter (Maj : degré par degré)" @pointerdown.stop="startDrag($event, m, 'rotate')" />
              </template>
            </div>
            <div
              v-if="legendShown && legendPos === 'overlay'"
              class="legend-overlay"
              :class="{ movable: canEdit }"
              :style="overlayStyle"
              title="Glisser pour déplacer la légende"
              @pointerdown.stop="startLegendDrag"
              @contextmenu.stop.prevent
            >
              <PlanLegendBox :groups="legendGroups" :unit="legendUnit" :title="current.name" framed />
            </div>
          </div>
          <PlanLegendBox
            v-if="legendShown && legendPos !== 'overlay'"
            class="legend-side"
            :groups="legendGroups"
            :unit="legendUnit"
            :columns="legendPos === 'below' ? belowColumns : 1"
            :title="current.name"
          />
        </div>
      </main>

      <!-- Propriétés du repère et calques -->
      <aside class="side right" aria-label="Propriétés et calques">
        <Tabs v-model:value="rightTab">
          <TabList>
            <Tab value="props">Propriétés</Tab>
            <Tab value="layers">Calques</Tab>
          </TabList>
        </Tabs>

        <section v-if="rightTab === 'props' && selected" class="props">
          <div class="props-head">
            <Button icon="pi pi-chevron-left" text rounded size="small" aria-label="Repère précédent" title="Repère précédent" @click="stepMarker(-1)" />
            <span class="props-icon"><PlanIconGlyph :icon="iconOf(selected)" :color="markerColor(selected, iconOf(selected))" :mirrored="selected.mirrored" /></span>
            <div class="grow props-title">
              <strong>{{ iconOf(selected)?.name ?? equipmentName(selected.equipment_id) ?? 'Repère libre' }}</strong>
              <div class="muted small">{{ selected.label || equipmentName(selected.equipment_id) || layers.find((l) => l.key === layerKey(selected!))?.name }}</div>
            </div>
            <Button icon="pi pi-chevron-right" text rounded size="small" aria-label="Repère suivant" title="Repère suivant" @click="stepMarker(1)" />
          </div>
          <template v-if="canEdit">
            <div class="prop-row">
              <label>Icône</label>
              <Button :label="iconOf(selected)?.name ?? 'Symbole par défaut'" icon="pi pi-th-large" severity="secondary" outlined size="small" class="grow" @click="openIconPicker(selected!)" />
            </div>
            <div class="prop-row top">
              <label>Couleur</label>
              <div class="swatches">
                <button type="button" class="swatch auto" :class="{ active: !selected.color }" title="Couleur de l'icône" @click="saveMarker(selected!, { color: null })">A</button>
                <button v-for="c in COLORS" :key="c" type="button" class="swatch" :class="{ active: selected.color === c }" :style="{ background: c }" :aria-label="c" @click="saveMarker(selected!, { color: c })" />
                <input type="color" class="swatch picker" :value="selected.color ?? '#e11d48'" aria-label="Autre couleur" @change="(e) => saveMarker(selected!, { color: (e.target as HTMLInputElement).value })" />
              </div>
            </div>
            <div class="prop-row">
              <label>Taille</label>
              <Slider :model-value="sizePercent" :min="0.5" :max="30" :step="0.1" class="grow" @update:model-value="(v) => (sizePercent = Array.isArray(v) ? v[0]! : v)" @slideend="onSizeEnd" />
              <span class="prop-value">{{ sizePercent }} %</span>
            </div>
            <div class="prop-row">
              <label>Rotation</label>
              <div class="rot-buttons">
                <Button label="−90°" severity="secondary" outlined size="small" @click="saveMarker(selected!, { rotation: normalizeAngle(selected!.rotation - 90) })" />
                <Button :label="`${rotation}°`" severity="secondary" outlined size="small" title="Remettre droit" @click="saveMarker(selected!, { rotation: 0 })" />
                <Button label="+90°" severity="secondary" outlined size="small" @click="saveMarker(selected!, { rotation: normalizeAngle(selected!.rotation + 90) })" />
              </div>
            </div>
            <div class="prop-row">
              <label>Miroir</label>
              <Button
                label="Retourner"
                icon="pi pi-arrow-right-arrow-left"
                severity="secondary"
                :outlined="!selected.mirrored"
                size="small"
                :aria-pressed="selected.mirrored"
                title="Retourner le symbole gauche ↔ droite (M)"
                @click="saveMarker(selected!, { mirrored: !selected!.mirrored })"
              />
            </div>
            <div class="form-field">
              <label for="mk-eq">Équipement lié</label>
              <Select
                input-id="mk-eq"
                :model-value="selected.equipment_id"
                :options="equipmentOptions"
                option-label="label"
                option-value="id"
                filter
                @update:model-value="(v) => saveMarker(selected!, { equipment_id: v })"
              />
            </div>
            <div class="form-field">
              <label for="mk-layer">Calque (système)</label>
              <Select
                input-id="mk-layer"
                :model-value="selected.installed_system_id ?? selected.layer_id"
                :options="layerOptions"
                option-label="name"
                option-value="id"
                @update:model-value="(v) => saveMarker(selected!, { installed_system_id: v })"
              />
            </div>
            <div class="form-field">
              <label for="mk-label">Étiquette</label>
              <InputText id="mk-label" v-model="labelDraft" :placeholder="equipmentName(selected.equipment_id) ?? 'Nom du repère'" @blur="saveLabel" @keydown.enter="saveLabel" />
            </div>
            <label class="toggle between">Afficher l'étiquette <ToggleSwitch :model-value="selected.show_label" @update:model-value="(v) => saveMarker(selected!, { show_label: v })" /></label>
            <div class="props-actions">
              <Button label="Dupliquer" icon="pi pi-copy" severity="secondary" outlined size="small" @click="duplicate(selected!)" />
              <Button label="Supprimer" icon="pi pi-trash" severity="danger" outlined size="small" @click="removeMarker(selected!)" />
            </div>
            <p class="muted small hint">Glisser pour déplacer · poignées pour la taille et la rotation · clic droit pour plus d'options · Suppr, R, M (miroir), + et −, Ctrl+Z.</p>
          </template>
          <dl v-else class="facts">
            <dt>Taille</dt><dd>{{ sizePercent }} %</dd>
            <dt>Rotation</dt><dd>{{ selected.rotation }}°</dd>
            <dt>Calque</dt><dd>{{ layers.find((l) => l.key === layerKey(selected!))?.name }}</dd>
          </dl>
        </section>
        <section v-else-if="rightTab === 'props' && current" class="muted small props-empty">
          <i class="pi pi-map-marker" aria-hidden="true" />
          <p>Cliquez sur un repère pour voir et modifier ses propriétés.</p>
          <p v-if="canEdit">Pour poser un repère : choisissez un équipement ou une icône dans la palette, puis cliquez sur le plan (ou glissez-le).</p>
        </section>

        <template v-if="rightTab === 'layers' && current">
          <section>
            <h3>Calques (systèmes)</h3>
            <p v-if="!layers.length" class="muted small">Les repères se rangent par système.</p>
            <div v-for="l in layers" :key="l.key" class="layer">
              <Checkbox :model-value="!l.hidden" binary :input-id="`layer-${l.key}`" @update:model-value="toggleLayer(l.key)" />
              <label :for="`layer-${l.key}`" class="grow" :class="{ muted: l.hidden }">{{ l.name }}</label>
              <span class="muted small">{{ l.count }}</span>
              <Button icon="pi pi-eye" text rounded size="small" title="Afficher seulement ce calque" aria-label="Afficher seulement ce calque" @click="onlyLayer(l.key)" />
            </div>
            <Button v-if="hidden.length" label="Tout afficher" text size="small" @click="updateSettings({ hidden_layers: [] })" />
          </section>
          <section>
            <h3>Affichage</h3>
            <label class="toggle between">Légende <ToggleSwitch :model-value="current.settings.legend" :disabled="!canEdit" @update:model-value="(v) => updateSettings({ legend: v })" /></label>
            <template v-if="current.settings.legend">
              <div class="form-field">
                <label for="legend-pos">Place de la légende</label>
                <Select
                  input-id="legend-pos"
                  :model-value="current.settings.legend_position"
                  :options="[...LEGEND_POSITIONS]"
                  option-label="label"
                  option-value="value"
                  :disabled="!canEdit"
                  @update:model-value="(v) => updateSettings({ legend_position: v })"
                />
              </div>
              <div class="form-field">
                <label>Taille de la légende : {{ Math.round(current.settings.legend_scale * 100) }} %</label>
                <Slider
                  :model-value="current.settings.legend_scale * 100"
                  :min="50"
                  :max="250"
                  :step="10"
                  :disabled="!canEdit"
                  @update:model-value="(v) => (current!.settings.legend_scale = (Array.isArray(v) ? v[0]! : v) / 100)"
                  @slideend="updateSettings({ legend_scale: current!.settings.legend_scale })"
                />
              </div>
              <p v-if="current.settings.legend_position === 'overlay'" class="muted small">Glissez la légende sur le plan pour la placer.</p>
            </template>
            <label class="toggle between">Noms des repères <ToggleSwitch :model-value="current.settings.labels" :disabled="!canEdit" @update:model-value="(v) => updateSettings({ labels: v })" /></label>
            <p class="muted small">Ce qui est affiché ici (calques, légende, noms) est repris dans le PDF du plan et le DOE.</p>
          </section>
        </template>
      </aside>
    </div>

    <!-- Légende des repères visibles -->
    <footer v-if="current && legend.length" class="legend-bar" :class="{ closed: !legendBarOpen }">
      <strong>Légende <span class="muted">(repères visibles)</span></strong>
      <div v-if="legendBarOpen" class="legend-chips">
        <span v-for="g in legendGroups" :key="g.category" class="legend-chip" :title="g.entries.map((e) => `${e.name} : ${e.count}`).join('\n')">
          <span class="lc-icon"><PlanIconGlyph :icon="g.entries[0]?.icon ?? null" :color="g.entries[0]?.color ?? '#e11d48'" /></span>
          {{ g.category }}
          <b>{{ g.count }}</b>
        </span>
      </div>
      <span v-else class="muted small">{{ legend.reduce((n, e) => n + e.count, 0) }} repère(s)</span>
      <Button :icon="legendBarOpen ? 'pi pi-chevron-down' : 'pi pi-chevron-up'" text rounded size="small" :aria-label="legendBarOpen ? 'Réduire la légende' : 'Afficher la légende'" @click="legendBarOpen = !legendBarOpen" />
    </footer>

    <ContextMenu ref="menu" :model="menuItems" />

    <Dialog :visible="!!pickerFor" header="Choisir l'icône" modal :style="{ width: '640px' }" @update:visible="(v) => !v && (pickerFor = null)">
      <button type="button" class="pal-item" @click="pickIcon(null)">
        <span class="pal-icon"><PlanIconGlyph :icon="iconsStore.byId(equipmentById.get(pickerFor?.equipment_id ?? 0)?.article?.plan_icon_id)" color="#e11d48" /></span>
        <span class="grow">Icône de l'article (ou symbole par défaut)</span>
      </button>
      <template v-for="[category, list] in paletteIcons" :key="category">
        <h4>{{ category }}</h4>
        <div class="icon-grid">
          <button v-for="icon in list" :key="icon.id" type="button" class="icon-cell" :class="{ active: pickerFor?.plan_icon_id === icon.id }" :title="icon.name" @click="pickIcon(icon)">
            <span class="pal-icon big"><PlanIconGlyph :icon="icon" :color="icon.color ?? '#e11d48'" /></span>
            <span class="small">{{ icon.name }}</span>
          </button>
        </div>
      </template>
      <p v-if="!iconsStore.icons.length" class="muted">La bibliothèque est vide : ajoutez des icônes dans « Stock › Icônes des plans ».</p>
    </Dialog>
  </div>
</template>

<style scoped>
.editor {
  /* Éditeur en panneau TYTO : barre d'outils, palette à gauche, plan au centre, propriétés à droite */
  display: flex;
  flex-direction: column;
  height: calc(100vh - 64px - 3rem);
  min-height: 520px;
  border: 1px solid var(--p-content-border-color);
  border-radius: 18px;
  overflow: hidden;
  background: var(--p-content-background);
  box-shadow:
    0 1px 2px rgba(13, 40, 28, 0.05),
    0 6px 18px rgba(13, 40, 28, 0.05);
}
:root.app-dark .editor {
  box-shadow: none;
}
.editor.fullscreen {
  height: 100vh;
  border-radius: 0;
}
/* En-tête du plan */
.plan-head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.65rem 1rem;
  min-height: 4.25rem;
  border-bottom: 1px solid var(--p-content-border-color);
  background: linear-gradient(120deg, var(--p-content-background), color-mix(in srgb, var(--p-primary-color) 6%, var(--p-content-background)));
  flex-wrap: wrap;
}
.ph-title {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.ph-name {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}
.ph-name h1 {
  margin: 0;
  font-size: 1.3rem;
  font-weight: 800;
}
.plan-select {
  min-width: 14rem;
  font-weight: 800;
}
.ph-project {
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--p-primary-color);
  text-decoration: none;
}
.ph-project:hover {
  text-decoration: underline;
}
.ph-facts {
  display: flex;
  align-items: center;
  gap: 0;
  flex-wrap: wrap;
}
.ph-fact {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  padding: 0 1rem;
  border-left: 1px solid var(--p-content-border-color);
}
.ph-fact i {
  font-size: 1.25rem;
  color: var(--p-text-muted-color);
}
.ph-fact span {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
}
.ph-fact b {
  font-size: 0.85rem;
}
.ph-fact small {
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
}
.save-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.35rem 0.8rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--p-primary-color) 12%, transparent);
  color: var(--p-primary-color);
  font-size: 0.8rem;
  font-weight: 600;
}
.save-chip.error {
  background: color-mix(in srgb, var(--p-red-500) 14%, transparent);
  color: var(--p-red-600);
}
/* Barre d'outils */
.toolbar {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.4rem 0.75rem;
  border-bottom: 1px solid var(--p-content-border-color);
  flex-wrap: wrap;
}
.tgroup {
  display: flex;
  align-items: center;
  gap: 0.15rem;
  padding: 0.1rem 0.25rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 10px;
}
.zoom-select {
  width: 8.75rem;
}
.page-label {
  font-size: 0.85rem;
  font-weight: 600;
  padding: 0 0.4rem;
}
.canvas.panning,
.canvas.panning .plan-area,
.canvas.panning .marker {
  cursor: grab !important;
}
.canvas.panning:active,
.canvas.panning:active .plan-area {
  cursor: grabbing !important;
}
.body {
  flex: 1;
  display: grid;
  grid-template-columns: 290px 1fr 310px;
  min-height: 0;
}
.side {
  overflow-y: auto;
  padding: 0.5rem 0.75rem 1rem;
  border-right: 1px solid var(--p-content-border-color);
  background: var(--p-content-background);
}
.side.right {
  border-right: none;
  border-left: 1px solid var(--p-content-border-color);
}
.side h3 {
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--p-text-muted-color);
  margin: 1rem 0 0.4rem;
}
.side section + section {
  border-top: 1px solid var(--p-content-border-color);
}
.side h4 {
  font-size: 0.8rem;
  margin: 0.75rem 0 0.25rem;
  color: var(--p-text-muted-color);
}
.item,
.pal-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  border: none;
  background: none;
  color: inherit;
  text-align: left;
  padding: 0.45rem 0.6rem;
  border-radius: 10px;
  cursor: pointer;
}
.item:hover,
.pal-item:hover,
.icon-cell:hover {
  background: var(--p-content-hover-background);
}
.item.active,
.pal-item.active,
.icon-cell.active {
  background: var(--p-highlight-background);
  color: var(--p-highlight-color);
  font-weight: 600;
  box-shadow: inset 3px 0 0 var(--p-primary-color);
}
.item:focus-visible,
.pal-item:focus-visible,
.icon-cell:focus-visible {
  outline: 2px solid var(--p-primary-color);
  outline-offset: -2px;
}
.pal-item.placed {
  opacity: 0.7;
}
.pal-icon {
  width: 22px;
  height: 22px;
  flex: none;
}
.pal-icon.big {
  width: 32px;
  height: 32px;
}
.icon-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(76px, 1fr));
  gap: 0.25rem;
}
.icon-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  border: none;
  background: none;
  color: inherit;
  padding: 0.5rem 0.25rem;
  border-radius: 10px;
  cursor: pointer;
  text-align: center;
}
.layer,
.toggle {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.125rem 0;
}
.grow {
  flex: 1;
  min-width: 0;
}
.small {
  font-size: 0.8rem;
}
.canvas {
  /* fond quadrillé discret, comme une table à dessin */
  overflow: auto;
  position: relative;
  background-color: var(--p-surface-100, #f3f4f6);
  background-image: radial-gradient(circle, color-mix(in srgb, var(--p-text-muted-color) 28%, transparent) 1px, transparent 1.2px);
  background-size: 18px 18px;
}
:root.app-dark .canvas {
  background-color: var(--p-surface-950, #0d1311);
}
.center {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
}
.stage {
  margin: 1rem auto;
  touch-action: none;
  user-select: none;
  background: #fff;
  box-shadow: 0 4px 18px rgba(13, 40, 28, 0.12);
}
.stage.legend-right {
  display: grid;
  align-items: start;
}
.plan-area {
  position: relative;
}
.stage.placing .plan-area {
  cursor: crosshair;
}
.plan-area > img {
  display: block;
  width: 100%;
  height: auto;
  background: #fff;
}
.marker {
  position: absolute;
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  min-width: 10px;
}
.marker.editable {
  cursor: grab;
}
.marker.selected {
  outline: 2px dashed var(--p-primary-color);
  outline-offset: 3px;
  z-index: 2;
}
.glyph {
  width: 100%;
  height: 100%;
}
.label {
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  margin-top: 2px;
  font-size: 0.7rem;
  font-weight: 600;
  white-space: nowrap;
  color: #111827;
  text-shadow: 0 0 2px #fff, 0 0 2px #fff, 0 0 3px #fff;
  pointer-events: none;
}
.handle {
  position: absolute;
  width: 12px;
  height: 12px;
  background: #fff;
  border: 2px solid var(--p-primary-color);
  border-radius: 50%;
}
.handle.resize {
  right: -9px;
  bottom: -9px;
  cursor: nwse-resize;
}
.handle.rotate {
  left: 50%;
  top: -22px;
  transform: translateX(-50%);
  cursor: grab;
}
.legend-overlay {
  position: absolute;
  z-index: 3;
}
.legend-overlay.movable {
  cursor: move;
}
.legend-side {
  min-width: 0;
}
.props {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.props-head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.props-icon {
  width: 32px;
  height: 32px;
}
.props-actions {
  display: flex;
  justify-content: space-between;
}
.swatches {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}
.swatch {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  padding: 0;
}
.swatch.active {
  border-color: var(--p-text-color);
}
.swatch.auto {
  background: var(--p-content-hover-background);
  font-size: 0.7rem;
  color: var(--p-text-color);
}
.swatch.picker {
  background: none;
  border: 1px solid var(--p-content-border-color);
}
.rotation {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}
.tool-active {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  background: var(--p-highlight-background);
  color: var(--p-highlight-color);
  border-radius: 6px;
  padding: 0.375rem 0.5rem;
  margin: 0.5rem 0;
  font-size: 0.85rem;
}
.facts {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 0.25rem 0.75rem;
}
.facts dd {
  margin: 0;
}
.form-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
@media (max-width: 1100px) {
  .body {
    grid-template-columns: 200px 1fr 260px;
  }
}
/* Palette */
.pal-search {
  margin: 0.6rem 0 0.5rem;
}
.pal-search :deep(input) {
  width: 100%;
}
.sys-filter {
  width: 100%;
  margin-bottom: 0.5rem;
}
.empty-plans {
  padding: 1rem 0.25rem;
}
.pal-list {
  display: flex;
  flex-direction: column;
}
.pal-list .pal-item {
  border-bottom: 1px solid var(--p-content-border-color);
  border-radius: 0;
  padding: 0.5rem 0.25rem;
}
.pal-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  text-align: left;
}
.pal-name {
  font-weight: 600;
  font-size: 0.86rem;
}
.placed-chip {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--p-primary-color) 12%, transparent);
  color: var(--p-primary-color);
  font-size: 0.72rem;
  font-weight: 700;
}
.pal-item.placed {
  opacity: 1;
}
/* Propriétés */
.props-title {
  min-width: 0;
}
.prop-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0.7rem 0;
}
.prop-row.top {
  align-items: flex-start;
}
.prop-row > label {
  width: 4.5rem;
  flex-shrink: 0;
  font-size: 0.85rem;
  font-weight: 600;
}
.prop-value {
  width: 3.5rem;
  text-align: right;
  font-size: 0.85rem;
  font-weight: 700;
}
.rot-buttons {
  display: flex;
  gap: 0.35rem;
}
.toggle.between {
  justify-content: space-between;
  font-weight: 600;
}
.props-empty {
  text-align: center;
  padding: 2rem 0.5rem;
}
.props-empty i {
  font-size: 1.8rem;
  color: var(--p-primary-color);
}
.hint {
  margin-top: 0.75rem;
}
/* Légende en bas */
.legend-bar {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.45rem 1rem;
  border-top: 1px solid var(--p-content-border-color);
  background: var(--p-content-background);
}
.legend-bar > strong {
  flex-shrink: 0;
  font-size: 0.9rem;
}
.legend-chips {
  flex: 1;
  display: flex;
  gap: 0.5rem;
  overflow-x: auto;
}
.legend-bar.closed {
  justify-content: flex-start;
}
.legend-bar.closed > .muted {
  flex: 1;
}
.legend-chip {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.3rem 0.75rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 10px;
  font-size: 0.85rem;
}
.legend-chip b {
  margin-left: 0.4rem;
}
.lc-icon {
  display: inline-block;
  width: 1.4rem;
  height: 1.4rem;
}
@media (max-width: 1200px) {
  .body {
    grid-template-columns: 240px 1fr 270px;
  }
  .ph-facts {
    display: none;
  }
}
</style>
