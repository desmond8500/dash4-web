<script setup lang="ts">
import { computed } from 'vue'
import type { InvoiceStatement, QuoteSendPayload } from '@dash4/shared'
import { api } from '@/services/api'
import DocumentEmailDialog from '@/components/DocumentEmailDialog.vue'
import { pdfName } from '@/utils/pdfNames'

/** Envoi d'un relevé de factures par e-mail, PDF joint (liste et détail de chaque facture). */
const props = defineProps<{ statement: InvoiceStatement }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ sent: [statement: InvoiceStatement] }>()

const attachmentName = computed(() => pdfName(props.statement.issued_at, `Relevé ${props.statement.number}`, [props.statement.client?.name]))

async function submit(payload: QuoteSendPayload): Promise<void> {
  emit('sent', await api.invoiceStatements.send(props.statement.id, payload))
}
</script>

<template>
  <DocumentEmailDialog
    v-model:visible="visible"
    :header="`Envoyer le relevé ${props.statement.number}`"
    :attachments="[attachmentName]"
    :load="() => api.invoiceStatements.emailDraft(props.statement.id)"
    :submit="submit"
    :documents="{ type: 'invoice-statements', id: props.statement.id, of: 'du relevé' }"
    :proposal="null"
  />
</template>
