<script setup lang="ts">
import FormDialog from '@/components/FormDialog.vue'
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import InputNumber from 'primevue/inputnumber'
import Message from 'primevue/message'
import SelectButton from 'primevue/selectbutton'
import ToggleSwitch from 'primevue/toggleswitch'
import { MAX_BASEMENTS, MAX_FLOORS, levelNames, type LevelGeneration, type Site } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'

/** Génère d'un coup les niveaux d'un bâtiment : sous-sols, rez-de-chaussée, étages, toiture. */
const props = defineProps<{ building: { id: number; name: string; levels: Array<{ name: string }> } | null }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ saved: [site: Site] }>()

const form = ref<LevelGeneration>({ basements: 0, ground: true, floors: 2, roof: false, style: 'short' })
const saving = ref(false)
const error = ref<string | null>(null)
const styles = [
  { value: 'short', label: 'Court : SS1, RDC, R+1' },
  { value: 'long', label: 'Long : Sous-sol 1, 1er étage' },
]

watch(visible, (open) => {
  if (open) error.value = null
})

const existing = computed(() => new Set((props.building?.levels ?? []).map((l) => l.name.trim().toLowerCase())))
/** Aperçu, du plus haut au plus bas (comme un bâtiment) ; ceux qui existent déjà sont gardés. */
const preview = computed(() =>
  levelNames(form.value)
    .map((name) => ({ name, exists: existing.value.has(name.toLowerCase()) }))
    .reverse(),
)
const toCreate = computed(() => preview.value.filter((l) => !l.exists).length)

async function save(): Promise<void> {
  if (!props.building || !toCreate.value) return
  saving.value = true
  error.value = null
  try {
    emit('saved', await api.sites.generateLevels(props.building.id, { ...form.value }))
    visible.value = false
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FormDialog v-model:visible="visible" :header="`Générer les niveaux — ${building?.name ?? ''}`" modal :style="{ width: '600px' }" :breakpoints="{ '640px': '96vw' }">
    <form id="levels-form" class="levels" @submit.prevent="save">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <div class="form-grid">
        <div class="form-field">
          <label for="lv-basements">Sous-sols</label>
          <InputNumber v-model="form.basements" input-id="lv-basements" :min="0" :max="MAX_BASEMENTS" show-buttons />
        </div>
        <div class="form-field">
          <label for="lv-floors">Étages au-dessus du RDC</label>
          <InputNumber v-model="form.floors" input-id="lv-floors" :min="0" :max="MAX_FLOORS" show-buttons />
        </div>
        <label class="switch"><ToggleSwitch v-model="form.ground" /> Rez-de-chaussée</label>
        <label class="switch"><ToggleSwitch v-model="form.roof" /> Toiture-terrasse</label>
        <div class="form-field form-field--full">
          <label>Noms</label>
          <SelectButton v-model="form.style" :options="styles" option-label="label" option-value="value" :allow-empty="false" />
        </div>
      </div>
      <div class="preview" aria-label="Aperçu des niveaux">
        <span v-for="l in preview" :key="l.name" class="level" :class="{ exists: l.exists }" :title="l.exists ? 'Existe déjà : gardé' : ''">
          {{ l.name }}<i v-if="l.exists" class="pi pi-check" aria-hidden="true" />
        </span>
        <span v-if="!preview.length" class="muted">Aucun niveau.</span>
      </div>
      <p class="muted small">
        {{ toCreate }} niveau(x) à créer<template v-if="preview.length > toCreate"> · {{ preview.length - toCreate }} déjà présent(s), gardé(s)</template>.
        Les niveaux reconnus (SS1, RDC, R+2…) sont remis dans l'ordre du bâtiment ; on ajoute ensuite les pièces niveau par niveau.
      </p>
    </form>
    <template #footer>
      <Button label="Annuler" text severity="secondary" @click="visible = false" />
      <Button type="submit" form="levels-form" :label="toCreate > 1 ? `Créer ${toCreate} niveaux` : 'Créer le niveau'" icon="pi pi-check" :loading="saving" :disabled="!toCreate" />
    </template>
  </FormDialog>
</template>

<style scoped>
.levels {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.switch {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.preview {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  max-height: 16rem;
  overflow: auto;
  padding: 0.5rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  background: var(--p-content-hover-background);
}

.level {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.3rem 0.6rem;
  border-radius: 0.375rem;
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  font-weight: 600;
}

.level.exists {
  opacity: 0.55;
  font-weight: 400;
}
</style>
