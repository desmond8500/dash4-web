<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Dialog from 'primevue/dialog'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import SelectButton from 'primevue/selectbutton'
import { MAX_ROOMS_PER_LEVEL, roomNames, type RoomGeneration, type Site } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'

/**
 * Génère d'un coup des locaux sur un ou plusieurs niveaux d'un bâtiment (Bureau 1, 2… ou 101, 102 au R+1).
 * `levelId` : ouvre la fenêtre sur ce seul niveau (les autres restent cochables).
 */
type Building = Site['buildings'][number]
const props = defineProps<{ building: Building | null; levelId?: number | null }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ saved: [site: Site] }>()

const form = ref<RoomGeneration>({ prefix: 'Bureau', count: 5, start: 1, numbering: 'level' })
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
      return { id: l.id, name: l.name, rooms: roomNames(l.name, form.value).map((name) => ({ name, exists: existing.has(name.toLowerCase()) })) }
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
    emit('saved', await api.sites.generateRooms(props.building.id, { ...form.value, prefix: form.value.prefix.trim(), level_ids: levelIds.value }))
    visible.value = false
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog v-model:visible="visible" :header="`Générer des locaux — ${building?.name ?? ''}`" modal :style="{ width: '680px' }" :breakpoints="{ '720px': '96vw' }">
    <form id="rooms-form" class="rooms" @submit.prevent="save">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <div class="form-grid">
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
            <span v-for="r in l.rooms" :key="r.name" class="room" :class="{ exists: r.exists }" :title="r.exists ? 'Existe déjà : gardé' : ''">{{ r.name }}<i v-if="r.exists" class="pi pi-check" /></span>
          </div>
        </div>
        <span v-if="!preview.length" class="muted">Cochez au moins un niveau.</span>
      </div>
      <p class="muted small">{{ toCreate }} local(aux) à créer. Les locaux du même nom déjà présents sur un niveau sont gardés ; on peut ensuite renommer chaque pièce.</p>
    </form>
    <template #footer>
      <Button label="Annuler" text severity="secondary" @click="visible = false" />
      <Button type="submit" form="rooms-form" :label="toCreate > 1 ? `Créer ${toCreate} locaux` : 'Créer le local'" icon="pi pi-check" :loading="saving" :disabled="!toCreate" />
    </template>
  </Dialog>
</template>

<style scoped>
.rooms {
  display: flex;
  flex-direction: column;
  gap: 1rem;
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
