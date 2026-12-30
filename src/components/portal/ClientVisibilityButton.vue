<script setup lang="ts">
import { ref } from 'vue'
import Button from 'primevue/button'
import { useToast } from 'primevue/usetoast'
import type { ClientVisibleType } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'

/** Montrer ou cacher une fiche dans l'espace client. `visible` absent : l'API ne connaît pas encore l'espace client. */
const props = defineProps<{ type: ClientVisibleType; id: number; visible?: boolean; iconOnly?: boolean }>()
const emit = defineEmits<{ changed: [visible: boolean] }>()
const toast = useToast()
const busy = ref(false)

async function toggle(): Promise<void> {
  busy.value = true
  try {
    const visible = await api.clientPortal.setVisible(props.type, props.id, !props.visible)
    emit('changed', visible)
    toast.add({ severity: 'success', summary: visible ? "Visible dans l'espace client" : "Caché de l'espace client", life: 3000 })
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Modification impossible', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Button
    v-if="props.visible !== undefined"
    :label="props.iconOnly ? undefined : props.visible ? 'Visible par le client' : 'Montrer au client'"
    :icon="props.visible ? 'pi pi-eye' : 'pi pi-eye-slash'"
    :severity="props.visible ? 'success' : 'secondary'"
    :text="props.iconOnly"
    :outlined="!props.iconOnly"
    :rounded="props.iconOnly"
    size="small"
    :loading="busy"
    :aria-pressed="props.visible"
    :aria-label="props.visible ? 'Visible par le client : cacher' : 'Caché du client : montrer'"
    :title="props.visible ? 'Visible par le client : cliquer pour cacher' : 'Caché du client : cliquer pour montrer'"
    @click="toggle"
  />
</template>
