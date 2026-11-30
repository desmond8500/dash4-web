<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import Button from 'primevue/button'
import SplitButton from 'primevue/splitbutton'
import Menu from 'primevue/menu'
import Dialog from 'primevue/dialog'
import Select from 'primevue/select'
import InputNumber from 'primevue/inputnumber'
import { useToast } from 'primevue/usetoast'
import { downloadedFileName } from '@dash4/shared'
import { api } from '@/services/api'
import { usePrintersStore } from '@/stores/printers'
import { apiErrorMessage } from '@/utils/errors'
import { printBlob } from '@/utils/printing'

/**
 * Bouton « Imprimer » : clic = fenêtre d'impression du navigateur (imprimantes installées sur le poste) ;
 * menu = envoi à une imprimante réseau par e-mail (`printing.print`), avec le nombre d'exemplaires.
 * `load` fournit le fichier (PDF généré…) ; avec `documentId`, l'imprimante reçoit le document de la fiche.
 */
const props = withDefaults(
  defineProps<{
    load: () => Promise<Blob>
    fileName?: string
    documentId?: number
    label?: string
    /** Bouton icône seule (listes de documents). */
    iconOnly?: boolean
    disabled?: boolean
  }>(),
  { fileName: 'document.pdf', documentId: undefined, label: 'Imprimer', iconOnly: false, disabled: false },
)

const toast = useToast()
const store = usePrintersStore()
onMounted(() => void store.load())

const menu = ref<InstanceType<typeof Menu> | null>(null)
const busy = ref(false)
const dialog = ref(false)
const printerId = ref<number | null>(null)
const copies = ref(1)

async function printHere(): Promise<void> {
  busy.value = true
  try {
    const blob = await props.load()
    if (!printBlob(blob, props.fileName)) {
      toast.add({ severity: 'info', summary: 'Fichier ouvert', detail: "Ce format s'imprime depuis son application (Word, Excel…).", life: 5000 })
    }
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Impression impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    busy.value = false
  }
}

function openDialog(id: number): void {
  printerId.value = id
  copies.value = 1
  dialog.value = true
}

async function sendToPrinter(): Promise<void> {
  const printer = store.byEmail.find((p) => p.id === printerId.value)
  if (!printer) return
  busy.value = true
  try {
    const job = props.documentId
      ? await api.printers.print(printer.id, { documentId: props.documentId }, { copies: copies.value })
      : await (async () => {
          const blob = await props.load()
          return api.printers.print(printer.id, { file: blob, filename: downloadedFileName(blob, props.fileName) }, { copies: copies.value })
        })()
    dialog.value = false
    toast.add({ severity: 'success', summary: `Envoyé à ${printer.name}`, detail: `${job.name} — ${job.copies} exemplaire(s).`, life: 4000 })
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Impression non envoyée', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    busy.value = false
  }
}

const items = computed(() => [
  { label: 'Sur ce poste…', icon: 'pi pi-desktop', command: () => void printHere() },
  ...store.byEmail.map((p) => ({
    label: `${p.name}${p.location ? ` (${p.location})` : ''}`,
    icon: 'pi pi-print',
    command: () => openDialog(p.id),
  })),
])
</script>

<template>
  <SplitButton
    v-if="store.byEmail.length && !iconOnly"
    :label="label"
    icon="pi pi-print"
    severity="secondary"
    :model="items"
    :disabled="disabled || busy"
    @click="printHere"
  />
  <template v-else-if="store.byEmail.length">
    <Button
      title="Imprimer"
      icon="pi pi-print"
      text
      rounded
      size="small"
      severity="secondary"
      aria-label="Imprimer"
      :loading="busy"
      :disabled="disabled"
      @click="(e: Event) => menu?.toggle(e)"
    />
    <Menu ref="menu" :model="items" popup />
  </template>
  <Button
    v-else
    :title="iconOnly ? 'Imprimer' : undefined"
    :label="iconOnly ? undefined : label"
    icon="pi pi-print"
    :text="iconOnly"
    :rounded="iconOnly"
    :size="iconOnly ? 'small' : undefined"
    severity="secondary"
    aria-label="Imprimer"
    :loading="busy"
    :disabled="disabled"
    @click="printHere"
  />

  <Dialog v-model:visible="dialog" header="Imprimer sur une imprimante réseau" modal :style="{ width: '420px' }" :breakpoints="{ '480px': '95vw' }">
    <div class="form-grid">
      <div class="form-field form-field--full">
        <label for="print-printer">Imprimante</label>
        <Select v-model="printerId" input-id="print-printer" :options="store.byEmail" option-label="name" option-value="id" />
      </div>
      <div class="form-field form-field--full">
        <label for="print-copies">Exemplaires</label>
        <InputNumber v-model="copies" input-id="print-copies" :min="1" :max="10" show-buttons />
      </div>
      <p class="form-field--full muted small">
        Envoyé par e-mail au service d'impression de l'imprimante : l'impression sort en général en moins d'une minute.
      </p>
    </div>
    <template #footer>
      <Button label="Annuler" severity="secondary" text @click="dialog = false" />
      <Button label="Imprimer" icon="pi pi-print" :loading="busy" :disabled="!printerId" @click="sendToPrinter" />
    </template>
  </Dialog>
</template>
