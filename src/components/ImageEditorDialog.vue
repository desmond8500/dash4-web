<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import Slider from 'primevue/slider'
import ToggleSwitch from 'primevue/toggleswitch'
import {
  BORDER_COLORS,
  FULL_CROP,
  adjustmentFilter,
  clampBorder,
  clampCrop,
  cropPixels,
  drawBorder,
  fitSize,
  rectFromPoints,
  rotatedSize,
  squareCrop,
  trimBounds,
  type CropRect,
} from '@/utils/imageEdit'

/**
 * Éditeur d'image : recadrer (à la souris, carré, ou automatiquement autour du produit), pivoter,
 * retourner, régler luminosité et contraste, mettre un fond blanc, ajouter un contour (épaisseur en px de
 * l'image finale, tracé à l'intérieur des bords). Une autre image peut être choisie,
 * collée (Ctrl+V) ou déposée. « Enregistrer » renvoie le résultat en WebP (JPEG si le navigateur ne
 * sait pas écrire le WebP), 1600 px au plus et moins de 4 Mo.
 */
const props = withDefaults(defineProps<{ source: Blob | null; title?: string; saving?: boolean }>(), {
  title: "Modifier l'image",
  saving: false,
})
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ save: [image: Blob] }>()

const MAX_SIDE = 1600
const MAX_BYTES = 4 * 1024 * 1024
const PREVIEW_SIDE = 900

const image = ref<HTMLImageElement | null>(null)
const imageError = ref('')
const turns = ref(0)
const flipX = ref(false)
const flipY = ref(false)
const brightness = ref(100)
const contrast = ref(100)
const whiteBackground = ref(false)
const crop = ref<CropRect>({ ...FULL_CROP })
const borderWidth = ref(0)
const borderColor = ref<string>(BORDER_COLORS[0])
const stageWidth = ref(0)
const canvas = ref<HTMLCanvasElement | null>(null)
const stage = ref<HTMLDivElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const exporting = ref(false)
let objectUrl = ''

const size = computed(() => (image.value ? rotatedSize(image.value.naturalWidth, image.value.naturalHeight, turns.value) : { width: 0, height: 0 }))
const isCropped = computed(() => crop.value.x > 0.001 || crop.value.y > 0.001 || crop.value.w < 0.999 || crop.value.h < 0.999)
const outputSize = computed(() => {
  if (!image.value) return { width: 0, height: 0 }
  const px = cropPixels(crop.value, size.value.width, size.value.height)
  return fitSize(px.sw, px.sh, MAX_SIDE)
})
const outputLabel = computed(() => (image.value ? `${outputSize.value.width} × ${outputSize.value.height} px` : ''))
/** Aperçu du contour : même place que le cadre, épaisseur ramenée à l'échelle de l'affichage. */
const borderStyle = computed(() => {
  const out = outputSize.value
  const t = clampBorder(borderWidth.value, out.width, out.height)
  if (!t || !out.width) return null
  const ratio = (crop.value.w * stageWidth.value) / out.width
  return { ...cropStyle.value, borderWidth: `${Math.max(1, t * ratio)}px`, borderColor: borderColor.value }
})
const changed = computed(
  () => turns.value % 4 !== 0 || flipX.value || flipY.value || brightness.value !== 100 || contrast.value !== 100 || whiteBackground.value || isCropped.value || borderWidth.value > 0,
)

// --- Chargement --------------------------------------------------------------------------------
function resetAdjustments(): void {
  turns.value = 0
  flipX.value = false
  flipY.value = false
  brightness.value = 100
  contrast.value = 100
  whiteBackground.value = false
  crop.value = { ...FULL_CROP }
  borderWidth.value = 0
}

function load(blob: Blob | null): void {
  imageError.value = ''
  if (objectUrl) URL.revokeObjectURL(objectUrl)
  objectUrl = ''
  image.value = null
  if (!blob) return
  if (!blob.type.startsWith('image/')) {
    imageError.value = 'Ce fichier n’est pas une image.'
    return
  }
  objectUrl = URL.createObjectURL(blob)
  const img = new Image()
  img.onload = () => {
    image.value = img
    resetAdjustments()
    void nextTick(draw)
  }
  img.onerror = () => {
    imageError.value = 'Image illisible (format non pris en charge par le navigateur).'
  }
  img.src = objectUrl
}

watch(
  () => [visible.value, props.source] as const,
  ([open, source]) => {
    if (open) load(source)
  },
  { immediate: true },
)
watch(visible, (open) => {
  if (open) window.addEventListener('paste', onPaste)
  else window.removeEventListener('paste', onPaste)
}, { immediate: true })
// Largeur affichée de l'image, pour mettre l'aperçu du contour à l'échelle
const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver((entries) => {
  stageWidth.value = entries[0]?.contentRect.width ?? 0
})
watch(stage, (el, old) => {
  if (old) resizeObserver?.unobserve(old)
  if (el) {
    stageWidth.value = el.getBoundingClientRect().width
    resizeObserver?.observe(el)
  }
})
onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('paste', onPaste)
  if (objectUrl) URL.revokeObjectURL(objectUrl)
})

function pickOther(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) load(file)
}
function onPaste(event: ClipboardEvent): void {
  const file = Array.from(event.clipboardData?.files ?? []).find((f) => f.type.startsWith('image/'))
  if (file) {
    event.preventDefault()
    load(file)
  }
}
function onDropFile(event: DragEvent): void {
  const file = Array.from(event.dataTransfer?.files ?? []).find((f) => f.type.startsWith('image/'))
  if (file) load(file)
}

// --- Rendu -------------------------------------------------------------------------------------
/** Dessine l'image pivotée / retournée / réglée sur `target`, à l'échelle `scale`. */
function render(target: HTMLCanvasElement, scale: number): void {
  const img = image.value
  if (!img) return
  const { width, height } = size.value
  target.width = Math.max(1, Math.round(width * scale))
  target.height = Math.max(1, Math.round(height * scale))
  const ctx = target.getContext('2d')
  if (!ctx) return
  ctx.save()
  if (whiteBackground.value) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, target.width, target.height)
  } else {
    ctx.clearRect(0, 0, target.width, target.height)
  }
  ctx.translate(target.width / 2, target.height / 2)
  ctx.rotate((turns.value * Math.PI) / 2)
  ctx.scale(flipX.value ? -1 : 1, flipY.value ? -1 : 1)
  ctx.filter = adjustmentFilter(brightness.value, contrast.value)
  const w = img.naturalWidth * scale
  const h = img.naturalHeight * scale
  ctx.drawImage(img, -w / 2, -h / 2, w, h)
  ctx.restore()
}

function draw(): void {
  if (!canvas.value || !image.value) return
  const { width, height } = size.value
  render(canvas.value, Math.min(1, PREVIEW_SIDE / Math.max(width, height)))
}
watch([turns, flipX, flipY, brightness, contrast, whiteBackground], () => void nextTick(draw))

// --- Outils ------------------------------------------------------------------------------------
function rotate(step: number): void {
  turns.value = (((turns.value + step) % 4) + 4) % 4
  crop.value = { ...FULL_CROP }
}
function flip(axis: 'x' | 'y'): void {
  if (axis === 'x') flipX.value = !flipX.value
  else flipY.value = !flipY.value
  crop.value = { ...FULL_CROP }
}
function cropSquare(): void {
  crop.value = squareCrop(size.value.width, size.value.height, isCropped.value ? crop.value : FULL_CROP)
}
/** Recadre autour du produit en retirant le fond uni (blanc, gris…) des bords. */
function cropAuto(): void {
  if (!image.value) return
  const probe = document.createElement('canvas')
  const { width, height } = size.value
  render(probe, Math.min(1, 400 / Math.max(width, height)))
  const ctx = probe.getContext('2d')
  if (!ctx) return
  const data = ctx.getImageData(0, 0, probe.width, probe.height).data
  crop.value = trimBounds(data, probe.width, probe.height)
}

// Recadrage à la souris : tracer un cadre, ou déplacer celui qui existe
const drag = ref<{ mode: 'draw' | 'move'; startX: number; startY: number; origin: CropRect } | null>(null)
function pointFraction(event: PointerEvent): { x: number; y: number } {
  const box = stage.value?.getBoundingClientRect()
  if (!box || !box.width || !box.height) return { x: 0, y: 0 }
  return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height }
}
function onPointerDown(event: PointerEvent): void {
  if (!image.value || event.button !== 0) return
  const p = pointFraction(event)
  const c = crop.value
  const inside = isCropped.value && p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h
  drag.value = { mode: inside ? 'move' : 'draw', startX: p.x, startY: p.y, origin: { ...c } }
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}
function onPointerMove(event: PointerEvent): void {
  const d = drag.value
  if (!d) return
  const p = pointFraction(event)
  if (d.mode === 'move') {
    crop.value = clampCrop({ ...d.origin, x: d.origin.x + p.x - d.startX, y: d.origin.y + p.y - d.startY })
  } else {
    crop.value = rectFromPoints(d.startX, d.startY, p.x, p.y)
  }
}
function onPointerUp(): void {
  const d = drag.value
  drag.value = null
  // Simple clic sans tracé : on garde l'image entière
  if (d?.mode === 'draw' && (crop.value.w < 0.02 || crop.value.h < 0.02)) crop.value = { ...FULL_CROP }
  else if (d) crop.value = clampCrop(crop.value)
}

const cropStyle = computed(() => ({
  left: `${crop.value.x * 100}%`,
  top: `${crop.value.y * 100}%`,
  width: `${crop.value.w * 100}%`,
  height: `${crop.value.h * 100}%`,
}))

/** Choisir une couleur met un contour fin s'il n'y en avait pas encore. */
function pickBorderColor(color: string): void {
  borderColor.value = color
  if (!borderWidth.value) borderWidth.value = 4
}

// --- Enregistrement ----------------------------------------------------------------------------
function toBlob(c: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => c.toBlob((b) => resolve(b), type, quality))
}

async function save(): Promise<void> {
  if (!image.value) return
  exporting.value = true
  try {
    // Image entière à pleine résolution (limitée), puis découpe du cadre choisi
    const full = document.createElement('canvas')
    const { width, height } = size.value
    const fullScale = Math.min(1, 4000 / Math.max(width, height))
    render(full, fullScale)
    const px = cropPixels(crop.value, full.width, full.height)
    const out = fitSize(px.sw, px.sh, MAX_SIDE)
    const result = document.createElement('canvas')
    result.width = out.width
    result.height = out.height
    const ctx = result.getContext('2d')
    if (!ctx) return
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(full, px.sx, px.sy, px.sw, px.sh, 0, 0, out.width, out.height)
    drawBorder(ctx, out.width, out.height, borderWidth.value, borderColor.value)

    let blob: Blob | null = null
    for (const quality of [0.9, 0.8, 0.65]) {
      blob = await toBlob(result, 'image/webp', quality)
      // Navigateur sans WebP en écriture : il renvoie du PNG ; on passe en JPEG (fond blanc)
      if (blob && blob.type !== 'image/webp') {
        const flat = document.createElement('canvas')
        flat.width = result.width
        flat.height = result.height
        const fctx = flat.getContext('2d')
        if (fctx) {
          fctx.fillStyle = '#ffffff'
          fctx.fillRect(0, 0, flat.width, flat.height)
          fctx.drawImage(result, 0, 0)
        }
        blob = await toBlob(flat, 'image/jpeg', quality)
      }
      if (blob && blob.size <= MAX_BYTES) break
    }
    if (!blob || blob.size > MAX_BYTES) {
      imageError.value = 'L’image reste trop lourde (plus de 4 Mo) : recadrez-la davantage.'
      return
    }
    emit('save', blob)
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <Dialog v-model:visible="visible" :header="props.title" modal :style="{ width: '960px' }" :breakpoints="{ '1000px': '96vw' }">
    <div class="editor" @dragover.prevent @drop.prevent="onDropFile">
      <div class="workspace">
        <div v-if="image" ref="stage" class="stage" :class="{ cropping: !!drag }" @pointerdown="onPointerDown" @pointermove="onPointerMove" @pointerup="onPointerUp" @pointercancel="onPointerUp">
          <canvas ref="canvas" class="checker" />
          <div v-if="borderStyle" class="border-preview" :style="borderStyle" />
          <div v-if="isCropped" class="crop" :style="cropStyle"><span class="crop-size">{{ outputLabel }}</span></div>
        </div>
        <div v-else class="empty">
          <i class="pi pi-image" aria-hidden="true" />
          <p v-if="imageError" class="error">{{ imageError }}</p>
          <p v-else>Choisissez, collez (Ctrl+V) ou déposez une image.</p>
          <Button label="Choisir une image" icon="pi pi-upload" @click="fileInput?.click()" />
        </div>
        <p v-if="image" class="hint muted">Tracez un cadre sur l’image pour la recadrer ; faites-le glisser pour le déplacer.</p>
      </div>

      <aside class="tools">
        <section>
          <h4>Recadrer</h4>
          <div class="buttons">
            <Button label="Auto" icon="pi pi-bolt" size="small" outlined :disabled="!image" title="Recadrer autour du produit (retire le fond uni)" @click="cropAuto" />
            <Button label="Carré" icon="pi pi-stop" size="small" outlined :disabled="!image" @click="cropSquare" />
            <Button label="Tout" icon="pi pi-expand" size="small" text :disabled="!image || !isCropped" @click="crop = { ...FULL_CROP }" />
          </div>
        </section>
        <section>
          <h4>Orientation</h4>
          <div class="buttons">
            <Button icon="pi pi-replay" size="small" outlined aria-label="Pivoter à gauche" title="Pivoter à gauche" :disabled="!image" @click="rotate(-1)" />
            <Button icon="pi pi-refresh" size="small" outlined aria-label="Pivoter à droite" title="Pivoter à droite" :disabled="!image" @click="rotate(1)" />
            <Button icon="pi pi-arrows-h" size="small" :outlined="!flipX" aria-label="Miroir horizontal" title="Miroir horizontal" :disabled="!image" @click="flip('x')" />
            <Button icon="pi pi-arrows-v" size="small" :outlined="!flipY" aria-label="Miroir vertical" title="Miroir vertical" :disabled="!image" @click="flip('y')" />
          </div>
        </section>
        <section>
          <h4>Réglages</h4>
          <label class="slider">
            <span>Luminosité <b>{{ brightness }} %</b></span>
            <Slider :model-value="brightness" :min="50" :max="150" :disabled="!image" @update:model-value="(v) => (brightness = Array.isArray(v) ? v[0]! : v)" />
          </label>
          <label class="slider">
            <span>Contraste <b>{{ contrast }} %</b></span>
            <Slider :model-value="contrast" :min="50" :max="150" :disabled="!image" @update:model-value="(v) => (contrast = Array.isArray(v) ? v[0]! : v)" />
          </label>
          <label class="switch"><ToggleSwitch v-model="whiteBackground" :disabled="!image" /> Fond blanc (images transparentes)</label>
        </section>
        <section>
          <h4>Contour</h4>
          <label class="slider">
            <span>Épaisseur <b>{{ borderWidth ? `${borderWidth} px` : 'aucun' }}</b></span>
            <Slider :model-value="borderWidth" :min="0" :max="40" :disabled="!image" @update:model-value="(v) => (borderWidth = Array.isArray(v) ? v[0]! : v)" />
          </label>
          <div class="colors" role="radiogroup" aria-label="Couleur du contour">
            <button
              v-for="c in BORDER_COLORS"
              :key="c"
              type="button"
              role="radio"
              class="swatch"
              :class="{ active: borderColor === c }"
              :style="{ background: c }"
              :aria-checked="borderColor === c"
              :aria-label="`Couleur ${c}`"
              :title="c"
              :disabled="!image"
              @click="pickBorderColor(c)"
            />
            <label class="swatch custom" :class="{ active: !(BORDER_COLORS as readonly string[]).includes(borderColor) }" title="Autre couleur">
              <i class="pi pi-palette" aria-hidden="true" />
              <input type="color" :value="borderColor" :disabled="!image" aria-label="Autre couleur de contour" @input="pickBorderColor(($event.target as HTMLInputElement).value)" />
            </label>
          </div>
        </section>
        <section class="other">
          <Button label="Autre image…" icon="pi pi-upload" size="small" text @click="fileInput?.click()" />
          <Button label="Tout annuler" icon="pi pi-undo" size="small" text severity="secondary" :disabled="!image || !changed" @click="resetAdjustments(); draw()" />
          <input ref="fileInput" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/bmp" hidden @change="pickOther" />
        </section>
        <p v-if="image" class="muted small">Enregistrée en {{ outputLabel }} (WebP).</p>
        <p v-if="image && imageError" class="error small">{{ imageError }}</p>
      </aside>
    </div>

    <template #footer>
      <Button label="Annuler" severity="secondary" text @click="visible = false" />
      <Button label="Enregistrer" icon="pi pi-check" :loading="exporting || props.saving" :disabled="!image" @click="save" />
    </template>
  </Dialog>
</template>

<style scoped>
.editor {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 250px;
  gap: 1.25rem;
}

@media (max-width: 760px) {
  .editor {
    grid-template-columns: minmax(0, 1fr);
  }
}

.workspace {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 340px;
  padding: 0.75rem;
  border-radius: 0.75rem;
  background: var(--p-content-hover-background);
}

.stage {
  position: relative;
  display: inline-block;
  max-width: 100%;
  line-height: 0;
  cursor: crosshair;
  touch-action: none;
  user-select: none;
}

.stage canvas {
  display: block;
  max-width: 100%;
  max-height: 60vh;
  width: auto;
  height: auto;
  box-shadow: 0 1px 6px rgb(0 0 0 / 15%);
}

/* Damier sous les zones transparentes */
.checker {
  background-color: #fff;
  background-image:
    linear-gradient(45deg, #e5e5e5 25%, transparent 25%),
    linear-gradient(-45deg, #e5e5e5 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #e5e5e5 75%),
    linear-gradient(-45deg, transparent 75%, #e5e5e5 75%);
  background-size: 16px 16px;
  background-position: 0 0, 0 8px, 8px -8px, -8px 0;
}

/* Aperçu du contour, tracé à l'intérieur de la zone gardée */
.border-preview {
  position: absolute;
  box-sizing: border-box;
  border-style: solid;
  pointer-events: none;
}

.colors {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.swatch {
  position: relative;
  width: 1.9rem;
  height: 1.9rem;
  padding: 0;
  border: 1px solid var(--p-content-border-color);
  border-radius: 50%;
  cursor: pointer;
}

.swatch.active {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 2px;
}

.swatch:focus-visible {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 2px;
}

.swatch:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.swatch.custom {
  display: grid;
  place-items: center;
  overflow: hidden;
  background: var(--p-content-background);
  color: var(--p-text-muted-color);
}

.swatch.custom input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}

/* Cadre de recadrage : l'extérieur est assombri */
.crop {
  position: absolute;
  border: 2px solid #fff;
  outline: 1px solid rgb(0 0 0 / 45%);
  box-shadow: 0 0 0 9999px rgb(0 0 0 / 45%);
  cursor: move;
  pointer-events: none;
}

.crop-size {
  position: absolute;
  right: 0.25rem;
  bottom: 0.25rem;
  padding: 0.1rem 0.35rem;
  border-radius: 0.25rem;
  font-size: 0.75rem;
  line-height: 1.3;
  background: rgb(0 0 0 / 60%);
  color: #fff;
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  text-align: center;
  color: var(--p-text-muted-color);
}

.empty .pi-image {
  font-size: 3rem;
}

.hint {
  margin: 0.6rem 0 0;
  font-size: 0.8rem;
  line-height: 1.3;
}

.tools {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.tools h4 {
  margin: 0 0 0.4rem;
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--p-text-muted-color);
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.slider {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  margin-bottom: 0.9rem;
  font-size: 0.85rem;
}

.slider span {
  display: flex;
  justify-content: space-between;
}

.switch {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.85rem;
}

.other {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}

.small {
  margin: 0;
  font-size: 0.8rem;
}

.error {
  color: var(--danger-text);
}
</style>
