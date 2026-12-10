<script setup lang="ts">
import { computed } from 'vue'
import type { Invoice, QuoteEmailPayload } from '@dash4/shared'
import { api } from '@/services/api'
import DocumentEmailDialog from '@/components/DocumentEmailDialog.vue'
import { pdfName } from '@/utils/pdfNames'

/** Relance de paiement : texte proposé selon le numéro de la relance, facture en PDF jointe. */
const props = defineProps<{ invoice: Invoice }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ sent: [invoice: Invoice] }>()

const attachmentName = computed(() => pdfName(props.invoice.issued_at, 'Facture', [props.invoice.project?.name, props.invoice.client?.name], props.invoice.title))

async function submit(payload: QuoteEmailPayload): Promise<void> {
  emit('sent', await api.invoices.remind(props.invoice.id, payload))
}
</script>

<template>
  <DocumentEmailDialog
    v-model:visible="visible"
    :header="`Relancer la facture ${props.invoice.number}`"
    :attachments="[attachmentName]"
    :load="() => api.invoices.reminderDraft(props.invoice.id)"
    :submit="submit"
    :proposal="null"
  />
</template>
