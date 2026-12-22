<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

/**
 * Carte d'indicateur du tableau de bord, style TYTO : pastille d'icône colorée, titre, grand chiffre,
 * et à droite le détail en pastilles (rouge : en retard, orange : aujourd'hui / à surveiller, vert : à venir).
 * Toute la carte est un lien quand `to` est donné.
 */
export interface KpiDetail {
  value: number | string
  label: string
  tone?: 'danger' | 'warn' | 'ok' | 'muted'
  to?: RouteLocationRaw
}

const props = withDefaults(
  defineProps<{
    title: string
    icon: string
    value: number | string
    label?: string
    tone?: 'green' | 'gold' | 'red' | 'blue' | 'purple'
    to?: RouteLocationRaw
    details?: KpiDetail[]
    /** Petite pastille à côté du chiffre (évolution sur le mois). */
    trend?: number | null
  }>(),
  { label: '', tone: 'green', to: undefined, details: () => [], trend: null },
)
</script>

<template>
  <section class="kpi" :class="`kpi--${props.tone}`">
    <header class="kpi-head">
      <span class="kpi-icon" aria-hidden="true"><i :class="props.icon" aria-hidden="true" /></span>
      <h2 class="kpi-title">
        <RouterLink v-if="props.to" :to="props.to" class="kpi-link">{{ props.title }}</RouterLink>
        <template v-else>{{ props.title }}</template>
      </h2>
      <i v-if="props.to" class="pi pi-angle-right kpi-chevron" aria-hidden="true" />
    </header>
    <div class="kpi-body">
      <div class="kpi-main">
        <span class="kpi-value">{{ props.value }}</span>
        <span v-if="props.label" class="kpi-label">{{ props.label }}</span>
        <span v-if="props.trend !== null" class="kpi-trend" :class="props.trend >= 0 ? 'up' : 'down'">
          <i :class="props.trend >= 0 ? 'pi pi-arrow-up-right' : 'pi pi-arrow-down-right'" aria-hidden="true" />
          {{ props.trend > 0 ? '+' : '' }}{{ props.trend }} %
        </span>
      </div>
      <ul v-if="props.details.length" class="kpi-details">
        <li v-for="d in props.details" :key="d.label">
          <span class="dot" :class="`dot--${d.tone ?? 'muted'}`" aria-hidden="true" />
          <RouterLink v-if="d.to" :to="d.to" class="detail-link"><b>{{ d.value }}</b> {{ d.label }}</RouterLink>
          <span v-else><b>{{ d.value }}</b> {{ d.label }}</span>
        </li>
      </ul>
    </div>
    <div v-if="$slots.default" class="kpi-extra"><slot /></div>
  </section>
</template>

<style scoped>
.kpi {
  --kpi-accent: var(--p-primary-color);
  --kpi-soft: color-mix(in srgb, var(--kpi-accent) 14%, transparent);
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  padding: 1.125rem 1.25rem;
  border-radius: 16px;
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  box-shadow:
    0 1px 2px rgba(13, 40, 28, 0.05),
    0 6px 18px rgba(13, 40, 28, 0.05);
  transition:
    transform 0.15s ease,
    box-shadow 0.15s ease;
}

.kpi:has(.kpi-link):hover {
  transform: translateY(-2px);
  box-shadow:
    0 2px 4px rgba(13, 40, 28, 0.06),
    0 10px 24px rgba(13, 40, 28, 0.08);
}

@media (prefers-reduced-motion: reduce) {
  .kpi {
    transition: none;
  }

  .kpi:has(.kpi-link):hover {
    transform: none;
  }
}

:root.app-dark .kpi {
  box-shadow: none;
}

.kpi--gold {
  --kpi-accent: var(--tyto-gold-text);
}

.kpi--red {
  --kpi-accent: var(--p-red-600);
}

.kpi--blue {
  --kpi-accent: var(--p-sky-700);
}

.kpi--purple {
  --kpi-accent: var(--p-violet-600);
}

:root.app-dark .kpi--red {
  --kpi-accent: var(--p-red-400);
}

:root.app-dark .kpi--blue {
  --kpi-accent: var(--p-sky-400);
}

:root.app-dark .kpi--purple {
  --kpi-accent: var(--p-violet-400);
}

.kpi-head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.kpi-icon {
  display: grid;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  flex-shrink: 0;
  border-radius: 12px;
  background: var(--kpi-soft);
  color: var(--kpi-accent);
  font-size: 1.15rem;
}

.kpi-title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 700;
}

.kpi-link {
  color: inherit;
  text-decoration: none;
}

/* Toute la carte est cliquable, le lien garde le focus clavier */
.kpi-link::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 16px;
}

.kpi-link:focus-visible::after {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 2px;
}

.kpi-chevron {
  margin-left: auto;
  color: var(--p-text-muted-color);
}

.kpi-body {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.kpi-main {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0.25rem 0.5rem;
}

.kpi-value {
  font-size: 2.1rem;
  font-weight: 800;
  line-height: 1;
  letter-spacing: -0.02em;
}

.kpi-label {
  color: var(--p-text-muted-color);
  font-weight: 500;
}

.kpi-trend {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
  font-size: 0.8rem;
  font-weight: 700;
}

.kpi-trend.up {
  background: color-mix(in srgb, var(--p-green-600) 15%, transparent);
  color: var(--success-text);
}

.kpi-trend.down {
  background: color-mix(in srgb, var(--p-red-600) 14%, transparent);
  color: var(--danger-text);
}

:root.app-dark .kpi-trend.up {
  color: var(--success-text);
}

:root.app-dark .kpi-trend.down {
  color: var(--danger-text);
}

.kpi-details {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  font-size: 0.9rem;
}

.kpi-extra {
  position: relative;
  z-index: 1; /* liens et graphiques au-dessus du lien de la carte */
}

.kpi-details li {
  position: relative;
  z-index: 1; /* au-dessus du lien de la carte */
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.detail-link {
  color: inherit;
  text-decoration: none;
}

.detail-link:hover {
  text-decoration: underline;
}

.dot {
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 50%;
  flex-shrink: 0;
}

.dot--danger {
  background: var(--p-red-500);
}

.dot--warn {
  background: var(--p-orange-400);
}

.dot--ok {
  background: var(--p-green-500);
}

.dot--muted {
  background: var(--p-surface-400);
}
</style>
