<script setup lang="ts">
/**
 * Chiffre clé d'un en-tête de page ou de fiche (style TYTO) : pastille d'icône, chiffre, libellé.
 * Devient un bouton quand on l'écoute (`@click`), par exemple pour filtrer la liste.
 */
const props = withDefaults(
  defineProps<{
    value: number | string
    label: string
    icon?: string
    tone?: 'green' | 'gold' | 'red' | 'blue' | 'purple' | 'orange'
    hint?: string
    clickable?: boolean
    active?: boolean
  }>(),
  { icon: '', tone: 'green', hint: '', clickable: false, active: false },
)
const emit = defineEmits<{ click: [] }>()
</script>

<template>
  <component
    :is="props.clickable ? 'button' : 'div'"
    :type="props.clickable ? 'button' : undefined"
    class="stat"
    :class="[`stat--${props.tone}`, { clickable: props.clickable, active: props.active }]"
    :aria-pressed="props.clickable ? props.active : undefined"
    @click="props.clickable && emit('click')"
  >
    <span v-if="props.icon" class="stat-icon" aria-hidden="true"><i :class="props.icon" aria-hidden="true" /></span>
    <span class="stat-text">
      <span class="stat-value" :class="{ long: String(props.value).length > 8 }">{{ props.value }}</span>
      <span class="stat-label">{{ props.label }}</span>
      <span v-if="props.hint" class="stat-hint">{{ props.hint }}</span>
    </span>
  </component>
</template>

<style scoped>
.stat {
  --accent: var(--p-primary-color);
  container-type: inline-size;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-width: 0;
  padding: 0.5rem 0.75rem;
  border-radius: 12px;
  border: 1px solid var(--p-content-border-color);
  background: var(--p-content-background);
  color: var(--p-text-color);
  font: inherit;
  text-align: left;
}

.stat--gold {
  --accent: var(--tyto-gold-text);
}

.stat--red {
  --accent: var(--p-red-600);
}

.stat--blue {
  --accent: var(--p-sky-700);
}

.stat--purple {
  --accent: var(--p-violet-600);
}

.stat--orange {
  --accent: var(--p-orange-600);
}

:root.app-dark .stat--red {
  --accent: var(--p-red-400);
}

:root.app-dark .stat--blue {
  --accent: var(--p-sky-400);
}

:root.app-dark .stat--purple {
  --accent: var(--p-violet-400);
}

:root.app-dark .stat--orange {
  --accent: var(--p-orange-400);
}

.stat.clickable {
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    transform 0.15s ease;
}

.stat.clickable:hover {
  border-color: var(--accent);
  transform: translateY(-1px);
}

.stat.clickable:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.stat.active {
  border-color: var(--accent);
  box-shadow: inset 0 0 0 1px var(--accent);
}

@media (prefers-reduced-motion: reduce) {
  .stat.clickable {
    transition: none;
  }

  .stat.clickable:hover {
    transform: none;
  }
}

.stat-icon {
  display: grid;
  place-items: center;
  width: 2.1rem;
  height: 2.1rem;
  flex-shrink: 0;
  border-radius: 10px;
  background: color-mix(in srgb, var(--accent) 14%, transparent);
  color: var(--accent);
  font-size: 1rem;
}

.stat-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.stat-value {
  font-size: 1.25rem;
  font-weight: 800;
  line-height: 1.15;
  white-space: nowrap;
}

/* Montants longs : rétrécissent avec la carte au lieu de déborder */
.stat-value.long {
  font-size: min(1.1rem, 7cqi);
}

.stat-label {
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--p-text-muted-color);
}

.stat-hint {
  margin-top: 0.15rem;
  font-size: 0.8rem;
  font-weight: 700;
  color: var(--accent);
}
</style>
