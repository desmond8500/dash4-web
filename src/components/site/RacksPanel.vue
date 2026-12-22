<script setup lang="ts">
import FormDialog from '@/components/FormDialog.vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import Button from 'primevue/button'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import Textarea from 'primevue/textarea'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import {
  RACK_HEIGHTS,
  RACK_ITEM_TYPES,
  placeLabel,
  rackConflict,
  rackFirstFreeSlot,
  rackFreeUnits,
  rackItemColor,
  rackItemName,
  rackItemTop,
  rackItemType,
  rackTextColor,
  type Rack,
  type RackFace,
  type RackItem,
  type RackItemType,
  type Site,
} from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { openFile } from '@/utils/files'

/**
 * Baies (racks) du chantier : schéma par unités (U, comptées du bas), face avant ou arrière.
 * Ajouter un élément : un clic sur un type (première place libre en haut) ou sur une unité vide ;
 * le déplacer : le faire glisser ; le modifier : un clic.
 */
const props = defineProps<{ site: Site; can: { manage: boolean; create: boolean; delete: boolean } }>()
const emit = defineEmits<{ updated: [site: Site] }>()
const toast = useToast()
const confirm = useConfirm()

const racks = computed(() => props.site.racks ?? [])
const selectedId = ref<number | null>(racks.value[0]?.id ?? null)
const rack = computed(() => racks.value.find((r) => r.id === selectedId.value) ?? null)
watch(racks, (list) => {
  if (!list.some((r) => r.id === selectedId.value)) selectedId.value = list[0]?.id ?? null
})
const face = ref<RackFace>('front')
const faces = [
  { value: 'front', label: 'Face avant' },
  { value: 'rear', label: 'Face arrière' },
]
const faceItems = computed(() => (rack.value?.items ?? []).filter((i) => i.face === face.value))
const units = computed(() => (rack.value ? Array.from({ length: rack.value.height_u }, (_, i) => rack.value!.height_u - i) : []))
const placeOf = (r: Rack) => placeLabel(props.site, r.level_id, r.room_id)

/** Hauteur d'une unité à l'écran (px). */
const U_PX = 24

async function run(action: () => Promise<Site>, failure = 'Action impossible'): Promise<boolean> {
  try {
    emit('updated', await action())
    return true
  } catch (e) {
    toast.add({ severity: 'error', summary: failure, detail: apiErrorMessage(e), life: 5000 })
    return false
  }
}

// --- Baie : création et modification -------------------------------------------------------------
const places = computed(() => {
  const out: Array<{ key: string; label: string; level_id: number | null; room_id: number | null }> = [{ key: '', label: 'Non précisé', level_id: null, room_id: null }]
  for (const b of props.site.buildings) {
    for (const l of b.levels) {
      out.push({ key: `l${l.id}`, label: `${b.name} › ${l.name}`, level_id: l.id, room_id: null })
      for (const r of l.rooms) out.push({ key: `r${r.id}`, label: `${b.name} › ${l.name} › ${r.name}`, level_id: l.id, room_id: r.id })
    }
  }
  return out
})
const rackForm = ref({ open: false, id: null as number | null, name: '', height_u: 42, depth_mm: null as number | null, place: '', description: '' })
function newRack(): void {
  rackForm.value = { open: true, id: null, name: `Baie ${racks.value.length + 1}`, height_u: 42, depth_mm: null, place: '', description: '' }
}
function editRack(r: Rack): void {
  rackForm.value = {
    open: true, id: r.id, name: r.name, height_u: r.height_u, depth_mm: r.depth_mm,
    place: r.room_id ? `r${r.room_id}` : r.level_id ? `l${r.level_id}` : '', description: r.description ?? '',
  }
}
async function saveRack(): Promise<void> {
  const f = rackForm.value
  const p = places.value.find((x) => x.key === f.place) ?? places.value[0]!
  const payload = { name: f.name.trim(), height_u: f.height_u, depth_mm: f.depth_mm, level_id: p.level_id, room_id: p.room_id, description: f.description.trim() || null }
  const before = new Set(racks.value.map((r) => r.id))
  const ok = await run(() => (f.id ? api.sites.updateRack(f.id, payload) : api.sites.addRack(props.site.project.id, payload)))
  if (!ok) return
  rackForm.value.open = false
  if (!f.id) selectedId.value = racks.value.find((r) => !before.has(r.id))?.id ?? selectedId.value
}
function removeRack(r: Rack): void {
  confirm.require({
    header: 'Supprimer la baie',
    message: `Supprimer « ${r.name} » et son schéma (${r.items.length} élément(s)) ? Les équipements du chantier ne sont pas touchés.`,
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', text: true, severity: 'secondary' },
    accept: () => void run(() => api.sites.removeRack(r.id), 'Suppression impossible'),
  })
}
const pdfLoading = ref(false)
async function openPdf(): Promise<void> {
  if (!rack.value) return
  pdfLoading.value = true
  try {
    openFile(await api.sites.rackPdf(rack.value.id))
  } catch (e) {
    toast.add({ severity: 'error', summary: 'PDF impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    pdfLoading.value = false
  }
}

// --- Éléments ------------------------------------------------------------------------------------
const equipmentOptions = computed(() => [
  { id: null, label: 'Aucun' },
  ...props.site.systems.flatMap((s) =>
    (s.equipment ?? []).filter((e) => e.id > 0).map((e) => ({ id: e.id, label: `${e.name}${e.model ? ` (${e.model})` : ''} · ${s.name}` })),
  ),
])
const itemForm = ref({
  open: false, id: null as number | null, type: 'server' as RackItemType, label: '', position_u: 1, height_u: 2, face: 'front' as RackFace,
  color: null as string | null, notes: '', equipment_id: null as number | null,
})
const itemConflict = computed(() => {
  if (!rack.value || !itemForm.value.open) return null
  const f = itemForm.value
  const c = rackConflict(rack.value, f.position_u, f.height_u, f.face, f.id)
  if (c === null) return null
  if (c === 'top') return `Dépasse le haut de la baie (${rack.value.height_u} U).`
  if (c === 'bottom') return 'La position commence à U1.'
  return `Place prise par « ${rackItemName(c)} » (U${c.position_u}${c.height_u > 1 ? `–U${rackItemTop(c)}` : ''}).`
})

function addAt(type: RackItemType, position: number | null = null): void {
  if (!rack.value) return
  const height = rackItemType(type).height
  const bottom = position !== null ? Math.max(1, Math.min(position, rack.value.height_u - height + 1)) : rackFirstFreeSlot(rack.value, height, face.value)
  if (bottom === null) {
    toast.add({ severity: 'warn', summary: 'Plus de place', detail: `Aucune place libre de ${height} U sur cette face.`, life: 4000 })
    return
  }
  itemForm.value = { open: true, id: null, type, label: '', position_u: bottom, height_u: height, face: face.value, color: null, notes: '', equipment_id: null }
}
function editItem(i: RackItem): void {
  itemForm.value = {
    open: true, id: i.id, type: i.type, label: i.label ?? '', position_u: i.position_u, height_u: i.height_u, face: i.face,
    color: i.color, notes: i.notes ?? '', equipment_id: i.equipment_id,
  }
}
function onTypeChange(type: RackItemType): void {
  if (!itemForm.value.id) itemForm.value.height_u = rackItemType(type).height
}
async function saveItem(): Promise<void> {
  if (!rack.value || itemConflict.value) return
  const f = itemForm.value
  const payload = {
    type: f.type, label: f.label.trim() || null, position_u: f.position_u, height_u: f.height_u, face: f.face,
    color: f.color, notes: f.notes.trim() || null, equipment_id: f.equipment_id,
  }
  const id = rack.value.id
  if (await run(() => (f.id ? api.sites.updateRackItem(f.id, payload) : api.sites.addRackItem(id, payload)))) {
    itemForm.value.open = false
    face.value = f.face
  }
}
async function removeItem(): Promise<void> {
  const id = itemForm.value.id
  if (id && (await run(() => api.sites.removeRackItem(id), 'Suppression impossible'))) itemForm.value.open = false
}

// --- Glisser pour déplacer -------------------------------------------------------------------------
const drag = ref<{ item: RackItem; startY: number; startU: number; u: number; moved: boolean } | null>(null)
const dragConflict = computed(() => (drag.value && rack.value ? rackConflict(rack.value, drag.value.u, drag.value.item.height_u, face.value, drag.value.item.id) : null))

function onPointerDown(event: PointerEvent, item: RackItem): void {
  if (!props.can.manage || event.button !== 0) return
  drag.value = { item, startY: event.clientY, startU: item.position_u, u: item.position_u, moved: false }
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp, { once: true })
}
function onPointerMove(event: PointerEvent): void {
  const d = drag.value
  if (!d || !rack.value) return
  const delta = Math.round((d.startY - event.clientY) / U_PX)
  if (Math.abs(d.startY - event.clientY) > 4) d.moved = true
  d.u = Math.max(1, Math.min(rack.value.height_u - d.item.height_u + 1, d.startU + delta))
}
async function onPointerUp(): Promise<void> {
  window.removeEventListener('pointermove', onPointerMove)
  const d = drag.value
  drag.value = null
  if (!d) return
  if (!d.moved) return editItem(d.item)
  if (d.u === d.item.position_u) return
  const conflict = rack.value ? rackConflict(rack.value, d.u, d.item.height_u, face.value, d.item.id) : null
  if (conflict) {
    toast.add({ severity: 'warn', summary: 'Place prise', detail: conflict === 'top' || conflict === 'bottom' ? 'Hors de la baie.' : `« ${rackItemName(conflict)} » est déjà là.`, life: 3000 })
    return
  }
  await run(() => api.sites.updateRackItem(d.item.id, { position_u: d.u }), 'Déplacement impossible')
}
onBeforeUnmount(() => window.removeEventListener('pointermove', onPointerMove))

const shownPosition = (i: RackItem) => (drag.value?.item.id === i.id ? drag.value.u : i.position_u)
const freeUnits = computed(() => (rack.value ? rackFreeUnits(rack.value, face.value) : 0))
const occupied = computed(() => {
  const set = new Set<number>()
  for (const i of faceItems.value) for (let u = i.position_u; u <= rackItemTop(i); u++) set.add(u)
  return set
})
</script>

<template>
  <div class="racks">
    <aside class="list">
      <div class="list-head">
        <strong>Baies</strong>
        <Button v-if="can.create" icon="pi pi-plus" label="Nouvelle baie" size="small" text @click="newRack" />
      </div>
      <button
        v-for="r in racks"
        :key="r.id"
        type="button"
        class="rack-card"
        :class="{ active: r.id === selectedId }"
        @click="selectedId = r.id"
      >
        <span class="rname"><i class="pi pi-server" aria-hidden="true" /> {{ r.name }}</span>
        <small class="muted">{{ r.height_u }} U · {{ r.items.length }} élément(s) · {{ rackFreeUnits(r) }} U libres</small>
        <small v-if="placeOf(r)" class="muted">{{ placeOf(r) }}</small>
      </button>
      <p v-if="!racks.length" class="muted small">
        Aucune baie. Créez-en une (42 U, 24 U…), puis rangez-y panneaux de brassage, switchs, serveurs, enregistreurs, onduleurs…
      </p>
    </aside>

    <section v-if="rack" class="editor">
      <div class="toolbar">
        <h3>{{ rack.name }}</h3>
        <span class="muted small">{{ rack.height_u }} U<template v-if="rack.depth_mm"> · {{ rack.depth_mm }} mm</template><template v-if="placeOf(rack)"> · {{ placeOf(rack) }}</template></span>
        <span class="grow" />
        <SelectButton v-model="face" :options="faces" option-label="label" option-value="value" :allow-empty="false" size="small" />
        <Button label="PDF" icon="pi pi-file-pdf" size="small" text :loading="pdfLoading" @click="openPdf" />
        <Button v-if="can.manage" icon="pi pi-pencil" size="small" text rounded aria-label="Modifier la baie" @click="editRack(rack)" />
        <Button v-if="can.delete" icon="pi pi-trash" size="small" text rounded severity="danger" aria-label="Supprimer la baie" @click="removeRack(rack)" />
      </div>

      <div class="workspace">
        <div v-if="can.manage" class="palette">
          <small class="muted">Ajouter (première place libre en haut)</small>
          <button v-for="t in RACK_ITEM_TYPES" :key="t.value" type="button" class="type" @click="addAt(t.value)">
            <span class="sw" :style="{ background: t.color }" />
            <span class="grow">{{ t.label }}</span>
            <small class="muted">{{ t.height }} U</small>
          </button>
        </div>

        <div class="drawing">
          <div class="frame" :style="{ height: `${rack.height_u * U_PX}px` }">
            <div class="nums left">
              <span v-for="n in units" :key="n" :style="{ height: `${U_PX}px` }">{{ n }}</span>
            </div>
            <div class="bay">
              <button
                v-for="n in units"
                :key="n"
                type="button"
                class="slot"
                :class="{ busy: occupied.has(n) }"
                :style="{ bottom: `${(n - 1) * U_PX}px`, height: `${U_PX}px` }"
                :disabled="!can.manage || occupied.has(n)"
                :aria-label="`Unité ${n} libre : ajouter un élément`"
                @click="addAt('server', n)"
              />
              <div
                v-for="i in faceItems"
                :key="i.id"
                class="item"
                :class="{ dragging: drag?.item.id === i.id, invalid: drag?.item.id === i.id && dragConflict }"
                :style="{
                  bottom: `${(shownPosition(i) - 1) * U_PX}px`,
                  height: `${i.height_u * U_PX - 2}px`,
                  background: rackItemColor(i),
                  color: rackTextColor(rackItemColor(i)),
                }"
                :title="`${rackItemName(i)} — U${i.position_u}${i.height_u > 1 ? `–U${rackItemTop(i)}` : ''}${i.notes ? `\n${i.notes}` : ''}`"
                @pointerdown.prevent="onPointerDown($event, i)"
              >
                <span class="ears" />
                <strong>{{ rackItemName(i) }}</strong>
                <small v-if="i.label && i.height_u > 1">{{ rackItemType(i.type).label }}</small>
                <i v-if="i.equipment_id" class="pi pi-link link" title="Lié à un équipement du chantier" />
                <span class="ears" />
              </div>
            </div>
            <div class="nums right">
              <span v-for="n in units" :key="n" :style="{ height: `${U_PX}px` }">{{ n }}</span>
            </div>
          </div>
          <p class="muted small">
            {{ faceItems.length }} élément(s) · {{ freeUnits }} U libre(s) sur {{ rack.height_u }}.
            <template v-if="can.manage">Glisser un élément pour le déplacer, cliquer pour le modifier, cliquer une unité vide pour ajouter.</template>
          </p>
        </div>
      </div>
    </section>
    <section v-else-if="racks.length" class="editor muted">Choisissez une baie.</section>

    <FormDialog v-model:visible="rackForm.open" :header="rackForm.id ? 'Modifier la baie' : 'Nouvelle baie'" modal :style="{ width: '520px' }">
      <form id="rack-form" class="form-grid" @submit.prevent="saveRack">
        <div class="form-field form-field--full"><label for="rk-name">Nom</label><InputText id="rk-name" v-model="rackForm.name" /></div>
        <div class="form-field">
          <label for="rk-height">Hauteur (U)</label>
          <InputNumber fluid v-model="rackForm.height_u" input-id="rk-height" :min="4" :max="60" show-buttons suffix=" U" />
          <small class="muted">Courant : {{ RACK_HEIGHTS.join(', ') }} U</small>
        </div>
        <div class="form-field"><label for="rk-depth">Profondeur (mm)</label><InputNumber fluid v-model="rackForm.depth_mm" input-id="rk-depth" :min="100" :max="2000" placeholder="600, 800…" /></div>
        <div class="form-field form-field--full">
          <label for="rk-place">Emplacement</label>
          <Select v-model="rackForm.place" input-id="rk-place" :options="places" option-label="label" option-value="key" filter />
        </div>
        <div class="form-field form-field--full"><label for="rk-desc">Description</label><Textarea id="rk-desc" v-model="rackForm.description" rows="2" auto-resize /></div>
      </form>
      <template #footer>
        <Button label="Annuler" text severity="secondary" @click="rackForm.open = false" />
        <Button type="submit" form="rack-form" label="Enregistrer" icon="pi pi-check" :disabled="!rackForm.name.trim()" />
      </template>
    </FormDialog>

    <FormDialog v-model:visible="itemForm.open" :header="itemForm.id ? 'Élément de la baie' : 'Ajouter à la baie'" modal :style="{ width: '560px' }">
      <form id="rack-item-form" class="form-grid" @submit.prevent="saveItem">
        <div class="form-field">
          <label for="ri-type">Type</label>
          <Select v-model="itemForm.type" input-id="ri-type" :options="RACK_ITEM_TYPES" option-label="label" option-value="value" @change="onTypeChange(itemForm.type)">
            <template #option="{ option }"><span class="sw" :style="{ background: option.color }" /> {{ option.label }} <small class="muted">· {{ option.height }} U</small></template>
          </Select>
        </div>
        <div class="form-field"><label for="ri-label">Nom</label><InputText id="ri-label" v-model="itemForm.label" :placeholder="rackItemType(itemForm.type).label" /></div>
        <div class="form-field">
          <label for="ri-pos">Position (U du bas)</label>
          <InputNumber fluid v-model="itemForm.position_u" input-id="ri-pos" :min="1" :max="rack?.height_u ?? 60" show-buttons />
        </div>
        <div class="form-field">
          <label for="ri-height">Hauteur</label>
          <InputNumber fluid v-model="itemForm.height_u" input-id="ri-height" :min="1" :max="rack?.height_u ?? 60" show-buttons suffix=" U" />
        </div>
        <div class="form-field">
          <label>Face</label>
          <SelectButton v-model="itemForm.face" :options="faces" option-label="label" option-value="value" :allow-empty="false" />
        </div>
        <div class="form-field">
          <label for="ri-color">Couleur</label>
          <div class="color-row">
            <input id="ri-color" type="color" :value="itemForm.color ?? rackItemType(itemForm.type).color" @input="itemForm.color = ($event.target as HTMLInputElement).value" />
            <Button v-if="itemForm.color" label="Couleur du type" text size="small" @click="itemForm.color = null" />
          </div>
        </div>
        <div class="form-field form-field--full">
          <label for="ri-eq">Équipement du chantier</label>
          <Select v-model="itemForm.equipment_id" input-id="ri-eq" :options="equipmentOptions" option-label="label" option-value="id" filter placeholder="Aucun" />
        </div>
        <div class="form-field form-field--full"><label for="ri-notes">Notes</label><Textarea id="ri-notes" v-model="itemForm.notes" rows="2" auto-resize placeholder="Adresse IP, ports, alimentation…" /></div>
        <p v-if="itemConflict" class="conflict form-field--full"><i class="pi pi-exclamation-triangle" aria-hidden="true" /> {{ itemConflict }}</p>
        <p v-else class="muted small form-field--full">
          Occupe U{{ itemForm.position_u }}<template v-if="itemForm.height_u > 1">–U{{ itemForm.position_u + itemForm.height_u - 1 }}</template>.
        </p>
      </form>
      <template #footer>
        <Button v-if="itemForm.id && can.manage" label="Retirer" icon="pi pi-trash" text severity="danger" class="left" @click="removeItem" />
        <Button label="Annuler" text severity="secondary" @click="itemForm.open = false" />
        <Button v-if="can.manage" type="submit" form="rack-item-form" label="Enregistrer" icon="pi pi-check" :disabled="!!itemConflict" />
      </template>
    </FormDialog>
  </div>
</template>

<style scoped>
.racks {
  display: grid;
  grid-template-columns: 16rem minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
}

@media (max-width: 900px) {
  .racks {
    grid-template-columns: minmax(0, 1fr);
  }
}

.list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.rack-card {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  padding: 0.6rem 0.75rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  background: var(--p-content-background);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.rack-card.active {
  border-color: var(--p-primary-color);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--p-primary-color) 25%, transparent);
}

.rname {
  font-weight: 600;
}

.editor {
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.6rem;
  background: var(--p-content-background);
  padding: 1rem;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-bottom: 1rem;
}

.toolbar h3 {
  margin: 0;
}

.workspace {
  display: flex;
  gap: 1.25rem;
  align-items: flex-start;
  flex-wrap: wrap;
}

.palette {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  width: 16rem;
}

.type small {
  white-space: nowrap;
}

.type {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.35rem 0.5rem;
  border: 1px solid transparent;
  border-radius: 0.4rem;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 0.88rem;
  text-align: left;
  cursor: pointer;
}

.type:hover {
  border-color: var(--p-content-border-color);
  background: var(--p-content-hover-background);
}

.sw {
  display: inline-block;
  width: 0.85rem;
  height: 0.85rem;
  border-radius: 0.2rem;
  vertical-align: middle;
}

.drawing {
  flex: 1 1 22rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.frame {
  display: flex;
  box-sizing: content-box;
  border: 10px solid #111827;
  border-radius: 6px;
  background: #111827;
  user-select: none;
}

.nums {
  display: flex;
  flex-direction: column;
  width: 1.75rem;
}

.nums span {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  color: #9ca3af;
  border-bottom: 1px solid #1f2937;
  box-sizing: border-box;
}

.bay {
  position: relative;
  width: 19rem;
  background: #e5e7eb;
}

.slot {
  position: absolute;
  left: 0;
  right: 0;
  border: none;
  border-bottom: 1px dashed #cbd5e1;
  background: transparent;
  cursor: copy;
  padding: 0;
}

.slot:disabled {
  cursor: default;
}

.slot:not(:disabled):hover {
  background: color-mix(in srgb, var(--p-primary-color) 18%, transparent);
}

.item {
  position: absolute;
  left: 2px;
  right: 2px;
  margin-bottom: 1px;
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0 0.4rem;
  border-radius: 3px;
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 35%);
  font-size: 0.78rem;
  cursor: grab;
  overflow: hidden;
  touch-action: none;
}

.item strong {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.item small {
  opacity: 0.8;
  white-space: nowrap;
}

.item .ears {
  width: 0.45rem;
  align-self: stretch;
  background: rgb(0 0 0 / 22%);
  margin: 2px 0;
  border-radius: 2px;
}

.item .ears:last-child {
  margin-left: auto;
}

.item .link {
  font-size: 0.75rem;
}

.item.dragging {
  cursor: grabbing;
  opacity: 0.9;
  z-index: 2;
  outline: 2px solid var(--p-primary-color);
}

.item.invalid {
  outline-color: #dc2626;
}

.color-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.color-row input[type='color'] {
  width: 3rem;
  height: 2.2rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.4rem;
  background: none;
  padding: 2px;
}

.conflict {
  margin: 0;
  color: #b91c1c;
}

.left {
  margin-right: auto;
}
</style>
