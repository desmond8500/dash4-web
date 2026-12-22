<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { visibleMenu } from '@/menu'
import { useAuthStore } from '@/stores/auth'
import { globalSearch, type SearchGroup, type SearchHit } from '@/utils/globalSearch'

/**
 * Barre de recherche du haut : pages du menu, clients, contacts, projets, devis, factures, tâches et articles
 * (selon les droits). Ctrl + K (ou ⌘ K) l'ouvre de partout ; flèches et Entrée pour choisir, Échap pour fermer.
 */
const auth = useAuthStore()
const router = useRouter()
const input = ref<HTMLInputElement | null>(null)
const query = ref('')
const open = ref(false)
const loading = ref(false)
const groups = ref<SearchGroup[]>([])
const active = ref(0)
const flat = computed<SearchHit[]>(() => groups.value.flatMap((g) => g.hits))
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

let timer: ReturnType<typeof setTimeout> | undefined
let ticket = 0
watch(query, (q) => {
  clearTimeout(timer)
  active.value = 0
  if (q.trim().length < 2) {
    groups.value = []
    loading.value = false
    return
  }
  loading.value = true
  timer = setTimeout(async () => {
    const mine = ++ticket
    const result = await globalSearch(q.trim(), visibleMenu(auth.canAny, auth.isAdmin), auth.canAny)
    if (mine !== ticket) return // une frappe plus récente a pris le relais
    groups.value = result
    loading.value = false
  }, 250)
})

function go(hit: SearchHit | undefined): void {
  if (!hit) return
  open.value = false
  query.value = ''
  input.value?.blur()
  void router.push(hit.to)
}

function onKey(e: KeyboardEvent): void {
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    active.value = Math.min(active.value + 1, flat.value.length - 1)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    active.value = Math.max(active.value - 1, 0)
  } else if (e.key === 'Enter') {
    e.preventDefault()
    go(flat.value[active.value])
  } else if (e.key === 'Escape') {
    open.value = false
    input.value?.blur()
  }
}

function onGlobalKey(e: KeyboardEvent): void {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    input.value?.focus()
    open.value = true
  }
}
onMounted(() => document.addEventListener('keydown', onGlobalKey))
onUnmounted(() => document.removeEventListener('keydown', onGlobalKey))

const indexOf = (hit: SearchHit) => flat.value.indexOf(hit)
// Laisse le temps au clic sur un résultat avant de fermer le panneau
function onBlur(): void {
  setTimeout(() => (open.value = false), 150)
}
</script>

<template>
  <div class="gsearch" :class="{ open: open && query.trim().length >= 2 }">
    <i class="pi pi-search gsearch-icon" aria-hidden="true" />
    <input
      ref="input"
      v-model="query"
      type="search"
      class="gsearch-input"
      placeholder="Rechercher un client, un projet, un devis, une tâche…"
      aria-label="Rechercher dans Dash4"
      role="combobox"
      aria-autocomplete="list"
      :aria-expanded="open && flat.length > 0"
      aria-controls="gsearch-results"
      :aria-activedescendant="flat[active] ? `gs-${flat[active]!.key}` : undefined"
      autocomplete="off"
      @focus="open = true"
      @blur="onBlur"
      @keydown="onKey"
    />
    <kbd class="gsearch-kbd" aria-hidden="true">{{ isMac ? '⌘' : 'Ctrl' }} K</kbd>

    <div v-if="open && query.trim().length >= 2" id="gsearch-results" class="gsearch-panel" role="listbox" aria-label="Résultats">
      <p v-if="loading && !groups.length" class="gsearch-state"><i class="pi pi-spin pi-spinner" aria-hidden="true" /> Recherche…</p>
      <p v-else-if="!groups.length" class="gsearch-state">Rien trouvé pour « {{ query.trim() }} ».</p>
      <section v-for="g in groups" :key="g.key" class="gsearch-group">
        <h3>{{ g.label }}</h3>
        <button
          v-for="h in g.hits"
          :id="`gs-${h.key}`"
          :key="h.key"
          type="button"
          role="option"
          class="gsearch-hit"
          :class="{ active: indexOf(h) === active }"
          :aria-selected="indexOf(h) === active"
          @mousedown.prevent="go(h)"
          @mousemove="active = indexOf(h)"
        >
          <span class="hit-icon" aria-hidden="true"><i :class="h.icon" aria-hidden="true" /></span>
          <span class="hit-text">
            <span class="hit-title">{{ h.title }}</span>
            <span v-if="h.subtitle" class="hit-sub">{{ h.subtitle }}</span>
          </span>
          <i class="pi pi-arrow-right hit-go" aria-hidden="true" />
        </button>
      </section>
      <p v-if="loading && groups.length" class="gsearch-state small"><i class="pi pi-spin pi-spinner" aria-hidden="true" /> Mise à jour…</p>
    </div>
  </div>
</template>

<style scoped>
.gsearch {
  position: relative;
  flex: 1;
  max-width: 560px;
  min-width: 0;
}

.gsearch-icon {
  position: absolute;
  left: 0.9rem;
  top: 50%;
  transform: translateY(-50%);
  color: var(--p-text-muted-color);
  pointer-events: none;
}

.gsearch-input {
  width: 100%;
  height: 42px;
  padding: 0 4.25rem 0 2.5rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 999px;
  background: var(--p-surface-50);
  color: var(--p-text-color);
  font: inherit;
  font-size: 0.92rem;
}

:root.app-dark .gsearch-input {
  background: var(--p-surface-950);
}

.gsearch-input::placeholder {
  color: var(--p-text-muted-color);
}

.gsearch-input:focus {
  outline: none;
  border-color: var(--p-primary-color);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--p-primary-color) 20%, transparent);
  background: var(--p-content-background);
}

.gsearch-input::-webkit-search-cancel-button {
  display: none;
}

.gsearch-kbd {
  position: absolute;
  right: 0.75rem;
  top: 50%;
  transform: translateY(-50%);
  padding: 0.1rem 0.45rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 6px;
  background: var(--p-content-background);
  color: var(--p-text-muted-color);
  font: inherit;
  font-size: 0.75rem;
  font-weight: 700;
  pointer-events: none;
}

.gsearch-panel {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  z-index: 50;
  max-height: min(70vh, 560px);
  overflow-y: auto;
  padding: 0.5rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 16px;
  background: var(--p-content-background);
  box-shadow: 0 16px 40px rgba(13, 40, 28, 0.18);
}

.gsearch-group h3 {
  margin: 0.6rem 0.5rem 0.25rem;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--p-text-muted-color);
}

.gsearch-hit {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  width: 100%;
  padding: 0.5rem 0.6rem;
  border: none;
  border-radius: 10px;
  background: none;
  color: var(--p-text-color);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.gsearch-hit.active {
  background: var(--p-highlight-background);
}

.hit-icon {
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  flex-shrink: 0;
  border-radius: 9px;
  background: color-mix(in srgb, var(--p-primary-color) 12%, transparent);
  color: var(--p-primary-color);
}

.hit-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.hit-title {
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hit-sub {
  font-size: 0.8rem;
  color: var(--p-text-muted-color);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hit-go {
  font-size: 0.8rem;
  color: var(--p-text-muted-color);
  opacity: 0;
}

.gsearch-hit.active .hit-go {
  opacity: 1;
}

.gsearch-state {
  margin: 0.75rem;
  color: var(--p-text-muted-color);
  font-size: 0.9rem;
}

.gsearch-state.small {
  font-size: 0.8rem;
}

@media (max-width: 900px) {
  .gsearch-kbd {
    display: none;
  }

  .gsearch-input {
    padding-right: 1rem;
  }
}
</style>
