<script setup lang="ts">
import { computed, ref, useId, watchEffect } from 'vue'
import { codeFontSize, isTintableIcon, planSymbol, type PlanIcon } from '@dash4/shared'
import { tintedImageUrl } from '@/utils/iconTint'
import { usePlanIconsStore } from '@/stores/planIcons'

/**
 * Icône d'un repère : symbole intégré colorié (avec son code — DOF, NC2… — et sa seconde couleur en bas),
 * ou image de la bibliothèque. Remplit son parent.
 */
const props = defineProps<{ icon: PlanIcon | null; color: string; symbol?: string | null; mirrored?: boolean }>()
const store = usePlanIconsStore()
const clip = `glyph-${useId()}`
const original = computed(() => (props.icon?.file_path ? store.urls[props.icon.id] : undefined))
// Image à couleur modifiable : recolorée dans la couleur du repère (nuances gardées)
const tinted = ref<string>()
watchEffect(() => {
  const src = original.value
  const color = props.color
  tinted.value = undefined
  if (!src || !isTintableIcon(props.icon)) return
  void tintedImageUrl(src, color).then((u) => {
    if (original.value === src && props.color === color) tinted.value = u
  }).catch(() => undefined)
})
const url = computed(() => (isTintableIcon(props.icon) ? (tinted.value ?? original.value) : original.value))
const symbolKey = computed(() => props.symbol ?? props.icon?.symbol)
const path = computed(() => planSymbol(symbolKey.value).path)
const code = computed(() => props.icon?.code?.trim() || null)
const fontSize = computed(() => codeFontSize(code.value, symbolKey.value))
</script>

<template>
  <img v-if="url" :src="url" alt="" class="glyph" :class="{ mirrored: props.mirrored }" draggable="false" loading="lazy" />
  <svg v-else class="glyph" viewBox="-1 -1 26 26" aria-hidden="true">
    <!-- Miroir : seule la forme est retournée (autour de x = 12), le code reste lisible -->
    <g :transform="props.mirrored ? 'matrix(-1 0 0 1 24 0)' : undefined">
    <path :d="path" fill-rule="evenodd" :fill="props.color" stroke="#fff" stroke-width="1.4" paint-order="stroke" stroke-linejoin="round" />
    <template v-if="props.icon?.secondary_color">
      <clipPath :id="clip"><rect x="-1" y="12" width="26" height="13" /></clipPath>
      <path :d="path" fill-rule="evenodd" :fill="props.icon.secondary_color" :clip-path="`url(#${clip})`" />
    </template>
    </g>
    <text
      v-if="code"
      x="12"
      :y="12 + fontSize * 0.36"
      text-anchor="middle"
      font-family="Arial, Helvetica, sans-serif"
      font-weight="700"
      :font-size="fontSize"
      :fill="props.icon?.text_color ?? '#ffffff'"
    >{{ code }}</text>
  </svg>
</template>

<style scoped>
.glyph {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
  user-select: none;
}

.glyph.mirrored {
  transform: scaleX(-1);
}
</style>
