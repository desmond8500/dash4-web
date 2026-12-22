<script setup lang="ts">
import { ref, watch } from 'vue'
import AutoComplete, { type AutoCompleteCompleteEvent } from 'primevue/autocomplete'
import { api } from '@/services/api'

/**
 * Choix d'un projet ou d'un fournisseur par son nom, cherché sur le serveur : tous les éléments sont trouvables,
 * quel que soit leur nombre. `v-model` porte l'identifiant (ou null).
 */
const props = defineProps<{
  kind: 'projects' | 'providers'
  inputId?: string
  placeholder?: string
  disabled?: boolean
  loading?: boolean
}>()
const model = defineModel<number | null | undefined>({ default: null })

interface Option {
  id: number
  name: string
  detail?: string | null
}
const selected = ref<Option | null>(null)
const suggestions = ref<Option[]>([])
let asked = 0

const list = async (search: string): Promise<Option[]> =>
  props.kind === 'projects'
    ? (await api.projects.list({ search: search || undefined, per_page: 20 })).data.map((p) => ({ id: p.id, name: p.name, detail: p.client?.name }))
    : (await api.providers.list({ search: search || undefined, per_page: 20 })).data.map((p) => ({ id: p.id, name: p.name }))

async function search(event: AutoCompleteCompleteEvent): Promise<void> {
  const mine = ++asked
  const found = await list(event.query.trim()).catch(() => [])
  // Seule la dernière recherche compte, même si une plus ancienne répond après
  if (mine === asked) suggestions.value = found
}

// Identifiant donné par la page : on retrouve son nom
watch(
  model,
  async (id) => {
    if (!id) {
      selected.value = null
      return
    }
    if (selected.value?.id === id) return
    selected.value = { id, name: '…' }
    const record = await (props.kind === 'projects' ? api.projects.get(id) : api.providers.get(id)).catch(() => null)
    if (model.value === id) selected.value = { id, name: record?.name ?? `N° ${id}` }
  },
  { immediate: true },
)

function onSelect(value: Option | string | null): void {
  // Pendant la frappe, AutoComplete envoie le texte : on attend un vrai choix
  if (typeof value === 'string') return
  selected.value = value
  model.value = value?.id ?? null
}
</script>

<template>
  <AutoComplete
    :model-value="selected"
    :input-id="props.inputId"
    :suggestions="suggestions"
    option-label="name"
    :placeholder="props.placeholder ?? (props.kind === 'projects' ? 'Rechercher un projet' : 'Rechercher un fournisseur')"
    empty-search-message="Aucun résultat"
    force-selection
    dropdown
    show-clear
    fluid
    :delay="250"
    :disabled="props.disabled"
    :loading="props.loading"
    @update:model-value="onSelect"
    @complete="search"
  >
    <template #option="{ option }">
      <span>{{ option.name }}<small v-if="option.detail" class="muted"> · {{ option.detail }}</small></span>
    </template>
  </AutoComplete>
</template>
