<script setup lang="ts">
import { ref } from 'vue'
import Button from 'primevue/button'
import { useToast } from 'primevue/usetoast'
import type { PortalFile } from '@dash4/shared'
import { apiErrorMessage } from '@/utils/errors'
import { openPortalFile } from './portal'

const props = withDefaults(defineProps<{ kind: PortalFile; id: number; name: string; label?: string }>(), { label: 'PDF' })
const toast = useToast()
const busy = ref(false)

async function open(): Promise<void> {
  busy.value = true
  try {
    await openPortalFile(props.kind, props.id, props.name)
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Fichier indisponible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Button :label="props.label" :icon="props.kind === 'documents' ? 'pi pi-download' : 'pi pi-file-pdf'" :aria-label="`${props.label} : ${props.name}`" size="small" severity="secondary" outlined :loading="busy" @click="open" />
</template>
