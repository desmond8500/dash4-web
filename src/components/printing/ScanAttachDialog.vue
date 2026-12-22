<script setup lang="ts">
import FormDialog from '@/components/FormDialog.vue'
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import SelectButton from 'primevue/selectbutton'
import InputText from 'primevue/inputtext'
import AutoComplete, { type AutoCompleteCompleteEvent } from 'primevue/autocomplete'
import { useToast } from 'primevue/usetoast'
import { baseName, SCAN_TARGETS, type AttachableType, type Scan } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { apiErrorMessage } from '@/utils/errors'
import { searchTargets, type TargetOption } from '@/utils/scans'

/**
 * Classer un ou plusieurs scans : choisir la fiche (projet, rapport d'intervention, devis…) où ils deviennent
 * des documents. Avec un seul scan, on peut aussi le renommer.
 */
const props = defineProps<{ scans: Scan[] }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ attached: [scans: Scan[]] }>()

const auth = useAuthStore()
const toast = useToast()
const targets = computed(() => SCAN_TARGETS.filter((t) => auth.canAny(t.permission)))
const type = ref<AttachableType>('projects')
const target = ref<TargetOption | string | null>(null)
const suggestions = ref<TargetOption[]>([])
const name = ref('')
const busy = ref(false)

watch(visible, (open) => {
  if (!open) return
  type.value = targets.value[0]?.type ?? 'projects'
  target.value = null
  name.value = props.scans.length === 1 ? baseName(props.scans[0]!.name) : ''
})
watch(type, () => (target.value = null))

async function search(event: AutoCompleteCompleteEvent): Promise<void> {
  try {
    suggestions.value = await searchTargets(type.value, event.query)
  } catch {
    suggestions.value = []
  }
}

const chosen = computed(() => (target.value && typeof target.value === 'object' ? target.value : null))

async function attach(): Promise<void> {
  const picked = chosen.value
  if (!picked) return
  busy.value = true
  const done: Scan[] = []
  try {
    for (const scan of props.scans) {
      const rename = props.scans.length === 1 && name.value.trim() && name.value.trim() !== baseName(scan.name) ? name.value.trim() : null
      const result = await api.scans.attach(scan.id, { type: type.value, id: picked.id, name: rename })
      done.push(result.scan)
    }
    toast.add({ severity: 'success', summary: `${done.length} scan(s) rattaché(s)`, detail: picked.label, life: 4000 })
    visible.value = false
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Rattachement impossible', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    busy.value = false
    if (done.length) emit('attached', done)
  }
}
</script>

<template>
  <FormDialog v-model:visible="visible" :header="scans.length > 1 ? `Classer ${scans.length} scans` : 'Classer le scan'" modal :style="{ width: '560px' }" :breakpoints="{ '600px': '95vw' }">
    <div class="form-grid">
      <div class="form-field form-field--full">
        <label>Rattacher à</label>
        <SelectButton v-model="type" :options="targets" option-label="label" option-value="type" :allow-empty="false" class="targets" />
      </div>
      <div class="form-field form-field--full">
        <label for="scan-target">{{ targets.find((t) => t.type === type)?.label ?? 'Fiche' }}</label>
        <AutoComplete
          v-model="target"
          input-id="scan-target"
          :suggestions="suggestions"
          option-label="label"
          placeholder="Rechercher (numéro, nom, client…)"
          force-selection
          dropdown
          :delay="250"
          @complete="search"
        >
          <template #option="{ option }">
            <div class="option">
              <span>{{ option.label }}</span>
              <small v-if="option.detail" class="muted">{{ option.detail }}</small>
            </div>
          </template>
        </AutoComplete>
      </div>
      <div v-if="scans.length === 1" class="form-field form-field--full">
        <label for="scan-name">Nom du document</label>
        <InputText id="scan-name" v-model="name" placeholder="PV de réception signé, bon de livraison…" />
      </div>
      <p class="form-field--full muted small">Le scan devient un document de la fiche (onglet Documents). Il faut pouvoir modifier la fiche.</p>
    </div>
    <template #footer>
      <Button label="Annuler" severity="secondary" text @click="visible = false" />
      <Button label="Rattacher" icon="pi pi-link" :loading="busy" :disabled="!chosen" @click="attach" />
    </template>
  </FormDialog>
</template>

<style scoped>
.targets {
  flex-wrap: wrap;
}

.option {
  display: flex;
  flex-direction: column;
}
</style>
