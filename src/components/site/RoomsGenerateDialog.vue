<script setup lang="ts">
import FormDialog from '@/components/FormDialog.vue'
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import SelectButton from 'primevue/selectbutton'
import ToggleSwitch from 'primevue/toggleswitch'
import { MAX_ROOM_NAMES, MAX_ROOMS_PER_LEVEL, ROOM_PRESETS, cleanRoomNames, roomNames, type RoomGeneration, type Site } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'

/**
 * Génère d'un coup des locaux sur un ou plusieurs niveaux d'un bâtiment : locaux non numérotés choisis dans une liste
 * (Hall, Local technique…) ou saisis, et/ou locaux numérotés (Bureau 1, 2… ou 101, 102 au R+1).
 * `levelId` : ouvre la fenêtre sur ce seul niveau (les autres restent cochables).
 */
type Building = Site['buildings'][number]
const props = defineProps<{ building: Building | null; levelId?: number | null }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ saved: [site: Site] }>()

const form = ref<RoomGeneration>({ prefix: 'Bureau', count: 5, start: 1, numbering: 'level' })
/** Locaux non numérotés choisis (liste prédéfinie ou saisis). */
const names = ref<string[]>([])
const customName = ref('')
const numbered = ref(true)
const selected = computed(() => new Set(names.value.map((n) => n.toLowerCase())))
/** Prédéfinis d'abord, puis les noms saisis à la main. */
const nameChoices = computed(() => [...ROOM_PRESETS, ...names.value.filter((n) => !ROOM_PRESETS.some((p) => p.toLowerCase() === n.toLowerCase()))])

function toggleName(name: string): void {
  names.value = selected.value.has(name.toLowerCase()) ? names.value.filter((n) => n.toLowerCase() !== name.toLowerCase()) : cleanRoomNames([...names.value, name])
}
function addCustomName(): void {
  if (customName.value.trim()) names.value = cleanRoomNames([...names.value, customName.value])
  customName.value = ''
}
/** Ce qui part à l'API et sert à l'aperçu. */
const generation = computed<RoomGeneration>(() => ({ ...form.value, prefix: form.value.prefix.trim(), names: names.value, count: numbered.value ? form.value.count : 0 }))
const levelIds = ref<number[]>([])
const saving = ref(false)
const error = ref<string | null>(null)
const numberings = [
  { value: 'level', label: 'Par niveau : 001, 101, S101' },
  { value: 'simple', label: 'Simple : 1, 2, 3' },
]

watch(visible, (open) => {
  if (!open) return
  error.value = null
  levelIds.value = props.levelId ? [props.levelId] : (props.building?.levels ?? []).map((l) => l.id)
})

/** Aperçu par niveau, du plus haut au plus bas (comme le bâtiment) ; les locaux qui existent déjà sont gardés. */
const preview = computed(() =>
  (props.building?.levels ?? [])
    .filter((l) => levelIds.value.includes(l.id))
    .map((l) => {
      const existing = new Set(l.rooms.map((r) => r.name.trim().toLowerCase()))
      return { id: l.id, name: l.name, rooms: roomNames(l.name, generation.value).map((name) => ({ name, exists: existing.has(name.toLowerCase()) })) }
    })
    .reverse(),
)
const toCreate = computed(() => preview.value.reduce((n, l) => n + l.rooms.filter((r) => !r.exists).length, 0))
const allChecked = computed(() => !!props.building?.levels.length && levelIds.value.length === props.building.levels.length)

function toggleAll(): void {
  levelIds.value = allChecked.value ? [] : (props.building?.levels ?? []).map((l) => l.id)
}

async function save(): Promise<void> {
  if (!props.building || !toCreate.value) return
  saving.value = true
  error.value = null
  try {
    emit('saved', await api.sites.generateRooms(props.building.id, { ...generation.value, level_ids: levelIds.value }))
    visible.value = false
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FormDialog v-model:visible="visible" :header="`Ajouter des locaux — ${building?.name ?? ''}`" modal :style="{ width: '680px' }" :breakpoints="{ '720px': '96vw' }">
    <form id="rooms-form" class="rooms" @submit.prevent="save">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <fieldset class="names">
        <legend>Locaux non numérotés <span class="muted small">({{ names.length }} choisi(s), {{ MAX_ROOM_NAMES }} au plus)</span></legend>
        <div class="chips" role="group" aria-label="Locaux prédéfinis">
          <button
            v-for="n in nameChoices"
            :key="n"
            type="button"
            class="name-chip"
            :class="{ on: selected.has(n.toLowerCase()) }"
            :aria-pressed="selected.has(n.toLowerCase())"
            @click="toggleName(n)"
          >
            <i :class="selected.has(n.toLowerCase()) ? 'pi pi-check' : 'pi pi-plus'" aria-hidden="true" />{{ n }}
          </button>
        </div>
        <div class="custom">
          <InputText v-model="customName" placeholder="Autre local (ex. Salle de prière)" maxlength="100" aria-label="Autre local" @keydown.enter.prevent="addCustomName" />
          <Button label="Ajouter" icon="pi pi-plus" size="small" outlined :disabled="!customName.trim()" @click="addCustomName" />
          <Button v-if="names.length" label="Vider" text size="small" severity="secondary" @click="names = []" />
        </div>
      </fieldset>

      <label class="switch"><ToggleSwitch v-model="numbered" /> Locaux numérotés</label>
      <div v-if="numbered" class="form-grid">
        <div class="form-field">
          <label for="rm-prefix">Nom des locaux</label>
          <InputText id="rm-prefix" v-model="form.prefix" placeholder="Bureau, Chambre… (vide : numéro seul)" maxlength="100" />
        </div>
        <div class="form-field">
          <label for="rm-count">Nombre par niveau</label>
          <InputNumber v-model="form.count" input-id="rm-count" :min="1" :max="MAX_ROOMS_PER_LEVEL" show-buttons />
        </div>
        <div class="form-field">
          <label for="rm-start">Premier numéro</label>
          <InputNumber v-model="form.start" input-id="rm-start" :min="0" :max="9999" show-buttons />
        </div>
        <div class="form-field form-field--full">
          <label>Numérotation</label>
          <SelectButton v-model="form.numbering" :options="numberings" option-label="label" option-value="value" :allow-empty="false" />
        </div>
      </div>
      <div class="form-grid">
        <fieldset class="form-field form-field--full levels">
          <legend>
            Niveaux
            <Button :label="allChecked ? 'Aucun' : 'Tous'" text size="small" @click="toggleAll" />
          </legend>
          <label v-for="l in building?.levels ?? []" :key="l.id" class="level-check">
            <Checkbox v-model="levelIds" :value="l.id" /> {{ l.name }} <span class="muted small">({{ l.rooms.length }})</span>
          </label>
          <span v-if="!building?.levels.length" class="muted small">Ce bâtiment n'a pas de niveau : générez d'abord les niveaux.</span>
        </fieldset>
      </div>
      <div class="preview" aria-label="Aperçu des locaux">
        <div v-for="l in preview" :key="l.id" class="preview-level">
          <strong class="small">{{ l.name }}</strong>
          <div class="chips">
            <span v-for="r in l.rooms" :key="r.name" class="room" :class="{ exists: r.exists }" :title="r.exists ? 'Existe déjà : gardé' : ''">{{ r.name }}<i v-if="r.exists" class="pi pi-check" aria-hidden="true" /></span>
          </div>
        </div>
        <span v-if="!preview.length" class="muted">Cochez au moins un niveau.</span>
      </div>
      <p class="muted small">{{ toCreate }} local(aux) à créer. Les locaux non numérotés sont créés sur chaque niveau coché. Les locaux du même nom déjà présents sur un niveau sont gardés ; on peut ensuite renommer chaque pièce.</p>
    </form>
    <template #footer>
      <Button label="Annuler" text severity="secondary" @click="visible = false" />
      <Button type="submit" form="rooms-form" :label="toCreate > 1 ? `Créer ${toCreate} locaux` : 'Créer le local'" icon="pi pi-check" :loading="saving" :disabled="!toCreate" />
    </template>
  </FormDialog>
</template>

<style scoped>
.rooms {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.names {
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  padding: 0.5rem 0.75rem 0.75rem;
}

.names .chips {
  max-height: 9rem;
  overflow: auto;
}

.name-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  border: 1px solid var(--p-content-border-color);
  background: var(--p-content-background);
  color: inherit;
  font: inherit;
  font-size: 0.85rem;
  cursor: pointer;
}

.name-chip .pi {
  font-size: 0.75rem;
}

.name-chip.on {
  border-color: var(--p-primary-color);
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
}

.name-chip:focus-visible {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 2px;
}

.custom {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

.custom :deep(input) {
  flex: 1;
  min-width: 12rem;
}

.switch {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.levels {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  padding: 0.5rem 0.75rem;
}

.levels legend {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0 0.25rem;
}

.level-check {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.preview {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  max-height: 16rem;
  overflow: auto;
  padding: 0.5rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  background: var(--p-content-hover-background);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  margin-top: 0.25rem;
}

.room {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.15rem 0.5rem;
  border-radius: 0.375rem;
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  font-size: 0.85rem;
  font-weight: 600;
}

.room.exists {
  opacity: 0.55;
  font-weight: 400;
}
</style>
