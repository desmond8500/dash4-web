<script setup lang="ts">
import { ref, watch } from 'vue'
import { imagePaddingStyle } from '@dash4/shared'

/**
 * Photo d'un article du stock (équipements, quantitatifs…) avec sa marge ; une boîte grise si l'article
 * n'a pas de photo ou si elle ne se charge pas. `size` : côté en rem.
 */
const props = withDefaults(defineProps<{ url?: string | null; padding?: number | null; size?: number; alt?: string }>(), {
  url: null,
  padding: 0,
  size: 2.5,
  alt: '',
})
const broken = ref(false)
watch(() => props.url, () => (broken.value = false))
</script>

<template>
  <span class="article-thumb" :style="{ width: `${props.size}rem`, height: `${props.size}rem` }">
    <img v-if="props.url && !broken" :src="props.url" :style="imagePaddingStyle(props.padding)" :alt="props.alt" loading="lazy" @error="broken = true" />
    <i v-else class="pi pi-box" aria-hidden="true" />
  </span>
</template>

<style scoped>
.article-thumb {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  background: var(--p-content-hover-background);
  overflow: hidden;
  color: var(--p-text-muted-color);
}

.article-thumb img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  background: #fff;
}
</style>
