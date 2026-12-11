<script setup lang="ts">
import fullDark from '@/assets/logo/tyto-full-dark.png'
import fullLight from '@/assets/logo/tyto-full-light.png'
import emblemSrc from '@/assets/logo/tyto-emblem.png'
import wordDark from '@/assets/logo/tyto-word-dark.png'
import wordLight from '@/assets/logo/tyto-word-light.png'

/**
 * Logo officiel TYTO Services, tiré du fichier de la marque (fond rendu transparent).
 * - `emblem` : cercle et chouette dorés seuls (menu réduit) ;
 * - `wordmark` : symbole + « TYTO » (menu latéral), avec un sous-titre facultatif ;
 * - `full` : le logo complet (écran de connexion).
 * `on` : fond sur lequel il est posé. `menu` suit le menu latéral : lettres blanches sur le vert (Mineral)
 * et le sombre, noires sur le beige (Paper).
 */
const props = withDefaults(
  defineProps<{ variant?: 'emblem' | 'wordmark' | 'full'; subtitle?: string; on?: 'menu' | 'dark' | 'light' }>(),
  { variant: 'wordmark', subtitle: '', on: 'menu' },
)
</script>

<template>
  <span class="tyto-logo" :class="[`tyto-logo--${props.variant}`, `on-${props.on}`]" role="img" aria-label="TYTO Services">
    <template v-if="props.variant === 'full'">
      <img class="full for-dark" :src="fullLight" alt="" />
      <img class="full for-light" :src="fullDark" alt="" />
    </template>
    <template v-else>
      <img class="emblem" :src="emblemSrc" alt="" />
      <span v-if="props.variant === 'wordmark'" class="words">
        <img class="name for-dark" :src="wordLight" alt="" />
        <img class="name for-light" :src="wordDark" alt="" />
        <span v-if="props.subtitle" class="subtitle">{{ props.subtitle }}</span>
      </span>
    </template>
  </span>
</template>

<style scoped>
.tyto-logo {
  display: inline-flex;
  align-items: center;
  gap: 0.65rem;
  color: inherit;
  line-height: 1;
}

.emblem {
  width: 2.4rem;
  height: 2.4rem;
  flex-shrink: 0;
}

.words {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.name {
  height: 1.3rem;
  width: auto;
  align-self: flex-start;
}

.subtitle {
  font-size: 0.72rem;
  font-weight: 500;
  opacity: 0.8;
}

.full {
  width: 11rem;
  height: 11rem;
}

/* Version des lettres selon le fond */
.on-dark .for-light,
.on-light .for-dark,
.on-menu .for-light {
  display: none;
}

:root.theme-paper:not(.app-dark) .on-menu .for-light {
  display: block;
}

:root.theme-paper:not(.app-dark) .on-menu .for-dark {
  display: none;
}
</style>
