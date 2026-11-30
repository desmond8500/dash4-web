<script setup lang="ts">
import { ref, watch } from 'vue'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import { useToast } from 'primevue/usetoast'
import type { AttachableType, Document, Scan } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { formatDateTime } from '@/utils/clientRequests'
import { fileSizeLabel } from '@/utils/scans'
import { openFile } from '@/utils/files'

/** Depuis l'onglet Documents d'une fiche : choisir des scans à classer et les y rattacher. */
const props = defineProps<{ type: AttachableType; id: number }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ attached: [documents: Document[]] }>()

const toast = useToast()
const scans = ref<Scan[]>([])
const selected = ref<number[]>([])
const loading = ref(false)
const busy = ref(false)

watch(visible, async (open) => {
  if (!open) return
  selected.value = []
  loading.value = true
  try {
    scans.value = (await api.scans.list({ status: 'new', per_page: 50 })).data
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Chargement impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    loading.value = false
  }
})

async function preview(scan: Scan): Promise<void> {
  try {
    openFile(await api.scans.file(scan), scan.name)
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Aperçu impossible', detail: apiErrorMessage(e), life: 5000 })
  }
}

async function attach(): Promise<void> {
  busy.value = true
  const documents: Document[] = []
  try {
    for (const id of selected.value) {
      documents.push((await api.scans.attach(id, { type: props.type, id: props.id })).document)
    }
    visible.value = false
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Rattachement impossible', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    busy.value = false
    if (documents.length) emit('attached', documents)
  }
}
</script>

<template>
  <Dialog v-model:visible="visible" header="Ajouter des scans" modal :style="{ width: '620px' }" :breakpoints="{ '680px': '95vw' }">
    <p v-if="loading" class="muted">Chargement…</p>
    <p v-else-if="!scans.length" class="muted">
      Aucun scan à classer. Scannez depuis l'imprimante (vers l'adresse ou le dossier des scans), ou envoyez le fichier depuis la page
      <RouterLink :to="{ name: 'scans' }" @click="visible = false">Scans</RouterLink>.
    </p>
    <ul v-else class="scan-list">
      <li v-for="s in scans" :key="s.id">
        <Checkbox v-model="selected" :input-id="`pick-${s.id}`" :value="s.id" />
        <label :for="`pick-${s.id}`" class="scan-label">
          <strong>{{ s.name }}</strong>
          <small class="muted">
            {{ formatDateTime(s.received_at) }} · {{ s.printer?.name ?? s.source.label }} · {{ fileSizeLabel(s.size) }}
          </small>
        </label>
        <Button icon="pi pi-eye" text rounded size="small" severity="secondary" aria-label="Aperçu" title="Aperçu" @click="preview(s)" />
      </li>
    </ul>
    <template #footer>
      <Button label="Annuler" severity="secondary" text @click="visible = false" />
      <Button :label="selected.length > 1 ? `Ajouter ${selected.length} scans` : 'Ajouter'" icon="pi pi-link" :loading="busy" :disabled="!selected.length" @click="attach" />
    </template>
  </Dialog>
</template>

<style scoped>
.scan-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  max-height: 60vh;
  overflow-y: auto;
}

.scan-list li {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0;
  border-bottom: 1px solid var(--p-content-border-color);
}

.scan-label {
  flex: 1;
  display: flex;
  flex-direction: column;
  cursor: pointer;
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
