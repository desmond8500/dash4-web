<script setup lang="ts">
import { computed } from 'vue'
import type { Journal, QuoteSendPayload } from '@dash4/shared'
import { api } from '@/services/api'
import DocumentEmailDialog from '@/components/DocumentEmailDialog.vue'
import { journalReportType, pdfName } from '@/utils/pdfNames'

/** Envoi du rapport d'intervention par e-mail, PDF joint (avec les photos). */
const props = defineProps<{ journal: Journal }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ sent: [journal: Journal] }>()

/** Même nom que le PDF joint par l'API : « Date - Type de rapport - Projet - Description.pdf ». */
const attachmentName = computed(() =>
  pdfName(props.journal.date, journalReportType(props.journal.type?.value), [props.journal.project?.name, props.journal.client?.name], props.journal.title))

async function submit(payload: QuoteSendPayload): Promise<void> {
  emit('sent', await api.journals.send(props.journal.id, payload))
}
</script>

<template>
  <DocumentEmailDialog
    v-model:visible="visible"
    header="Envoyer le rapport par e-mail"
    :attachments="[attachmentName]"
    :load="() => api.journals.emailDraft(props.journal.id)"
    :submit="submit"
    :documents="{ type: 'journals', id: props.journal.id, of: 'du rapport' }"
    :proposal="null"
  />
</template>
