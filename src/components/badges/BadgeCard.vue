<script setup lang="ts">
import { computed } from 'vue'
import { badgeFieldLabel, badgeFieldValue, ptToMm, type BadgeElement, type BadgeFieldSource } from '@dash4/shared'

/**
 * Une face de badge à l'échelle (`scale` px par mm), comme sur le PDF : éléments placés en mm, dans l'ordre.
 * En édition (`editable`), un champ vide montre son nom en gris et l'élément choisi a une poignée de taille.
 */
const props = withDefaults(
  defineProps<{
    elements: BadgeElement[]
    widthMm: number
    heightMm: number
    scale: number
    source: BadgeFieldSource
    backgroundUrl?: string | null
    logoUrl?: string | null
    photoUrl?: string | null
    editable?: boolean
    selectedId?: string | null
  }>(),
  { backgroundUrl: null, logoUrl: null, photoUrl: null, editable: false, selectedId: null },
)
const emit = defineEmits<{ grab: [event: PointerEvent, id: string, mode: 'move' | 'resize']; pick: [id: string | null] }>()

const px = (mm: number) => `${(mm * props.scale).toFixed(2)}px`
const cardStyle = computed(() => ({ width: px(props.widthMm), height: px(props.heightMm) }))

function boxStyle(e: BadgeElement): Record<string, string> {
  const size = e.font_size ?? 7
  return {
    left: px(e.x), top: px(e.y), width: px(e.w), height: px(e.h),
    ...(e.background ? { backgroundColor: e.background } : {}),
    ...(e.border_color ? { border: `${Math.max(1, 0.25 * props.scale).toFixed(1)}px solid ${e.border_color}` } : {}),
    ...(e.radius ? { borderRadius: px(e.radius) } : {}),
    ...(e.type === 'text' || e.type === 'field'
      ? {
          fontSize: px(ptToMm(size)), lineHeight: '1.15', color: e.color ?? '#111827', textAlign: e.align ?? 'left',
          fontWeight: e.bold ? '700' : '400', fontStyle: e.italic ? 'italic' : 'normal', textTransform: e.uppercase ? 'uppercase' : 'none',
        }
      : {}),
  }
}

const valueOf = (e: BadgeElement) => (e.type === 'text' ? (e.text ?? '') : e.type === 'field' ? badgeFieldValue(e.field, props.source) : '')
</script>

<template>
  <div class="badge-card" :class="{ editable }" :style="cardStyle" @pointerdown.self="emit('pick', null)">
    <img v-if="backgroundUrl" class="bg" :src="backgroundUrl" alt="" draggable="false" @pointerdown="emit('pick', null)" />
    <div
      v-for="e in elements"
      :key="e.id"
      class="el"
      :class="[`el-${e.type}`, { selected: editable && selectedId === e.id }]"
      :style="boxStyle(e)"
      @pointerdown.stop="editable && emit('grab', $event, e.id, 'move')"
    >
      <template v-if="e.type === 'photo'">
        <img v-if="photoUrl" :src="photoUrl" alt="" draggable="false" />
        <i v-else class="pi pi-user placeholder-icon" aria-hidden="true" />
      </template>
      <template v-else-if="e.type === 'logo'">
        <img v-if="logoUrl" class="logo" :src="logoUrl" alt="" draggable="false" />
        <span v-else-if="editable" class="placeholder">Logo</span>
      </template>
      <template v-else-if="e.type !== 'shape'">
        <template v-if="valueOf(e)">
          <div v-if="e.type === 'field' && e.label" class="label" :style="{ fontSize: px(ptToMm((e.font_size ?? 7) * 0.72)) }">{{ e.label }}</div>
          <div class="value">{{ valueOf(e) }}</div>
        </template>
        <span v-else-if="editable" class="placeholder">{{ e.type === 'field' ? badgeFieldLabel(e.field) : 'Texte' }}</span>
      </template>
      <span v-if="editable && selectedId === e.id" class="handle" title="Redimensionner" @pointerdown.stop="emit('grab', $event, e.id, 'resize')" />
    </div>
  </div>
</template>

<style scoped>
.badge-card {
  position: relative;
  overflow: hidden;
  background: #fff;
  border-radius: 3px;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.12);
  font-family: 'DejaVu Sans', 'Verdana', sans-serif;
  color: #111827;
  user-select: none;
}

.bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.el {
  position: absolute;
  overflow: hidden;
  box-sizing: border-box;
}

.editable .el {
  cursor: move;
  outline: 1px dashed transparent;
}

.editable .el:hover {
  outline-color: rgba(59, 130, 246, 0.6);
}

.editable .el.selected {
  outline: 2px solid #3b82f6;
  overflow: visible;
}

.el-photo {
  background: #f3f4f6;
}

.el-photo img {
  display: block;
  width: 100%;
  height: 100%;
}

.logo {
  display: block;
  max-width: 100%;
  max-height: 100%;
}

.value,
.label {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.label {
  font-weight: 400;
  text-transform: uppercase;
  opacity: 0.75;
}

.placeholder {
  color: #9ca3af;
  font-style: italic;
  font-weight: 400;
  font-size: 11px;
}

.placeholder-icon {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #9ca3af;
}

.handle {
  position: absolute;
  right: -6px;
  bottom: -6px;
  width: 12px;
  height: 12px;
  border-radius: 2px;
  background: #3b82f6;
  border: 2px solid #fff;
  cursor: nwse-resize;
}
</style>
