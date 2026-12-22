<script setup lang="ts">
import FormDialog from '@/components/FormDialog.vue'
import { ref, watch } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import DatePicker from 'primevue/datepicker'
import AutoComplete, { type AutoCompleteCompleteEvent } from 'primevue/autocomplete'
import { useToast } from 'primevue/usetoast'
import { ApiError, type Intern, type InternActivity } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { fromApiDate, toApiDate } from '@/utils/projects'
import MarkdownEditor from '@/components/MarkdownEditor.vue'

/** Activité notée par le tuteur (mission, formation, travail réalisé), datée dans la période du stage. */
const props = defineProps<{ intern: Intern; activity: InternActivity | null }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ saved: [] }>()
const toast = useToast()

const date = ref<Date | null>(null)
const title = ref('')
const description = ref('')
const project = ref<{ id: number; name: string } | string | null>(null)
const projects = ref<Array<{ id: number; name: string }>>([])
const error = ref<string | null>(null)
const saving = ref(false)

watch(visible, (open) => {
  if (!open) return
  const a = props.activity
  const today = new Date()
  const inside = today >= (fromApiDate(props.intern.start_date) ?? today) && today <= (fromApiDate(props.intern.end_date) ?? today)
  date.value = fromApiDate(a?.date ?? null) ?? (inside ? today : fromApiDate(props.intern.start_date))
  title.value = a?.title ?? ''
  description.value = a?.description ?? ''
  project.value = a?.project ?? null
  error.value = null
})

async function searchProjects(event: AutoCompleteCompleteEvent): Promise<void> {
  try {
    projects.value = (await api.projects.list({ search: event.query, per_page: 10 })).data.map((p) => ({ id: p.id, name: p.name }))
  } catch {
    projects.value = []
  }
}

async function save(): Promise<void> {
  saving.value = true
  error.value = null
  const payload = {
    date: toApiDate(date.value) ?? '',
    title: title.value.trim(),
    description: description.value.trim() || null,
    project_id: project.value && typeof project.value === 'object' ? project.value.id : null,
  }
  try {
    if (props.activity) await api.interns.updateActivity(props.activity.id, payload)
    else await api.interns.addActivity(props.intern.id, payload)
    emit('saved')
    visible.value = false
  } catch (e) {
    error.value = e instanceof ApiError ? (Object.values(e.errors)[0]?.[0] ?? e.message) : apiErrorMessage(e)
    toast.add({ severity: 'error', summary: 'Activité non enregistrée', detail: error.value, life: 6000 })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FormDialog v-model:visible="visible" :header="activity ? 'Modifier l\'activité' : 'Nouvelle activité'" modal :style="{ width: '560px' }" :breakpoints="{ '600px': '96vw' }">
    <div class="form-grid">
      <div class="form-field">
        <label for="ia-date">Date</label>
        <DatePicker v-model="date" input-id="ia-date" date-format="dd/mm/yy" show-icon :min-date="fromApiDate(intern.start_date) ?? undefined" :max-date="fromApiDate(intern.end_date) ?? undefined" />
      </div>
      <div class="form-field">
        <label for="ia-project">Projet (facultatif)</label>
        <AutoComplete v-model="project" input-id="ia-project" :suggestions="projects" option-label="name" force-selection placeholder="Aucun" @complete="searchProjects" />
      </div>
      <div class="form-field form-field--full">
        <label for="ia-title">Activité</label>
        <InputText id="ia-title" v-model="title" placeholder="Formation sécurité, pose de caméras, mise en service…" />
      </div>
      <div class="form-field form-field--full">
        <label for="ia-desc">Détail (facultatif)</label>
        <MarkdownEditor id="ia-desc" v-model="description" rows="3" auto-resize />
      </div>
      <small v-if="error" class="field-error form-field--full">{{ error }}</small>
    </div>
    <template #footer>
      <Button label="Annuler" severity="secondary" text @click="visible = false" />
      <Button label="Enregistrer" icon="pi pi-check" :loading="saving" :disabled="!title.trim() || !date" @click="save" />
    </template>
  </FormDialog>
</template>
