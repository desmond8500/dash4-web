<script setup lang="ts">
import team from '@/assets/illustrations/team.webp'
import office from '@/assets/illustrations/office.webp'
import finance from '@/assets/illustrations/finance.webp'
import site from '@/assets/illustrations/site.webp'

/**
 * En-tête de page au style TYTO : pastille d'icône, titre, phrase d'explication, actions à droite,
 * chiffres clés en dessous (slot `stats`, des `StatTile`), illustration facultative.
 */
const ILLUSTRATIONS = { team, office, finance, site } as const

const props = defineProps<{
  title: string
  subtitle?: string
  icon?: string
  illustration?: keyof typeof ILLUSTRATIONS
}>()
</script>

<template>
  <header class="page-hero" :class="{ 'with-illus': props.illustration }">
    <div class="hero-main">
      <div class="hero-title">
        <span v-if="props.icon" class="hero-icon" aria-hidden="true"><i :class="props.icon" aria-hidden="true" /></span>
        <div>
          <h1>{{ props.title }}</h1>
          <p v-if="props.subtitle" class="hero-sub">{{ props.subtitle }}</p>
        </div>
      </div>
      <div v-if="$slots.actions" class="hero-actions"><slot name="actions" /></div>
    </div>
    <div v-if="$slots.stats" class="hero-stats"><slot name="stats" /></div>
    <img v-if="props.illustration" class="hero-illus" :src="ILLUSTRATIONS[props.illustration]" alt="" />
  </header>
</template>

<style scoped>
.page-hero {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.9rem 1.15rem;
  border-radius: 18px;
  overflow: hidden;
  background:
    radial-gradient(circle at 95% 0%, color-mix(in srgb, var(--tyto-gold) 12%, transparent), transparent 35%),
    linear-gradient(120deg, var(--p-content-background), color-mix(in srgb, var(--p-primary-color) 6%, var(--p-content-background)));
  border: 1px solid var(--p-content-border-color);
}

.page-hero.with-illus {
  padding-right: 11rem;
}

.hero-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.hero-title {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  min-width: 0;
}

.hero-icon {
  display: grid;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  flex-shrink: 0;
  border-radius: 12px;
  background: color-mix(in srgb, var(--p-primary-color) 14%, transparent);
  color: var(--p-primary-color);
  font-size: 1.15rem;
}

h1 {
  margin: 0;
  font-size: 1.45rem;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.hero-sub {
  margin: 0.1rem 0 0;
  font-size: 0.88rem;
  color: var(--p-text-muted-color);
}

.hero-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.hero-stats {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 0.6rem;
}

.hero-illus {
  position: absolute;
  right: 0.5rem;
  bottom: 0;
  width: 10rem;
  height: 100%;
  object-fit: cover;
  object-position: center 40%;
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 35%);
  mask-image: linear-gradient(90deg, transparent, #000 35%);
  pointer-events: none;
}

:root.app-dark .hero-illus {
  opacity: 0.8;
}

@media (max-width: 1100px) {
  .page-hero.with-illus {
    padding-right: 1.5rem;
  }

  .hero-illus {
    display: none;
  }
}

@media (max-width: 640px) {
  .page-hero {
    padding: 1rem;
  }

  h1 {
    font-size: 1.3rem;
  }

  .hero-title {
    gap: 0.7rem;
  }

  .hero-icon {
    width: 2.2rem;
    height: 2.2rem;
  }

  .hero-sub {
    display: none;
  }

  /* Chiffres clés sur une ligne qui défile : la liste reste visible dès l'ouverture */
  .hero-stats {
    display: flex;
    overflow-x: auto;
    scrollbar-width: none;
    margin-inline: -1rem;
    padding: 2px 1rem;
    gap: 0.5rem;
  }

  .hero-stats > :deep(*) {
    flex: 0 0 9.5rem;
    min-width: 0;
  }
}
</style>
