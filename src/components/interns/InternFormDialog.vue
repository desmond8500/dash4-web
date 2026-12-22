<script setup lang="ts">
import FormDialog from '@/components/FormDialog.vue'
import { ref, watch } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import DatePicker from 'primevue/datepicker'
import AutoComplete, { type AutoCompleteCompleteEvent } from 'primevue/autocomplete'
import { useToast } from 'primevue/usetoast'
import { ApiError, type Intern, type User } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { apiErrorMessage } from '@/utils/errors'
import { fromApiDate, toApiDate } from '@/utils/projects'
import MarkdownEditor from '@/components/MarkdownEditor.vue'

/** Fiche d'un stagiaire : prénom, nom, période (l'année suit le début), compte Dash4 facultatif, présentation. */
const props = defineProps<{ intern: Intern | null }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ saved: [intern: Intern] }>()
const auth = useAuthStore()
const toast = useToast()

const firstname = ref('')
const lastname = ref('')
const start = ref<Date | null>(null)
const end = ref<Date | null>(null)
const year = ref<number | null>(null)
const yearTouched = ref(false)
const user = ref<{ id: number; full_name: string } | string | null>(null)
const users = ref<User[]>([])
const notes = ref('')
const school = ref('')
const department = ref('')
const topic = ref('')
const tutor = ref('')
const supervisor = ref('')
const errors = ref<Record<string, string[]>>({})
const saving = ref(false)

watch(visible, (open) => {
  if (!open) return
  const i = props.intern
  firstname.value = i?.firstname ?? ''
  lastname.value = i?.lastname ?? ''
  start.value = fromApiDate(i?.start_date ?? null)
  end.value = fromApiDate(i?.end_date ?? null)
  year.value = i?.year ?? null
  yearTouched.value = !!i
  user.value = i?.user ? { id: i.user.id, full_name: i.user.full_name } : null
  notes.value = i?.notes ?? ''
  school.value = i?.school ?? ''
  department.value = i?.department ?? ''
  topic.value = i?.topic ?? ''
  tutor.value = i?.company_tutor ?? ''
  supervisor.value = i?.academic_supervisor ?? ''
  errors.value = {}
})
// L'année suit le début du stage, tant qu'on ne l'a pas choisie
watch(start, (d) => {
  if (d && !yearTouched.value) year.value = d.getFullYear()
})

async function searchUsers(event: AutoCompleteCompleteEvent): Promise<void> {
  try {
    users.value = (await api.users.list({ search: event.query, per_page: 10 })).data
  } catch {
    users.value = []
  }
}

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  const payload = {
    firstname: firstname.value.trim(),
    lastname: lastname.value.trim(),
    start_date: toApiDate(start.value) ?? '',
    end_date: toApiDate(end.value) ?? '',
    year: year.value,
    notes: notes.value.trim() || null,
    school: school.value.trim() || null,
    department: department.value.trim() || null,
    topic: topic.value.trim() || null,
    company_tutor: tutor.value.trim() || null,
    academic_supervisor: supervisor.value.trim() || null,
    ...(auth.can('users.view') ? { user_id: user.value && typeof user.value === 'object' ? user.value.id : null } : {}),
  }
  try {
    const saved = props.intern ? await api.interns.update(props.intern.id, payload) : await api.interns.create(payload)
    toast.add({ severity: 'success', summary: props.intern ? 'Fiche enregistrée' : 'Stagiaire ajouté', detail: saved.full_name, life: 2500 })
    emit('saved', saved)
    visible.value = false
  } catch (e) {
    if (e instanceof ApiError) errors.value = e.errors
    toast.add({ severity: 'error', summary: 'Fiche non enregistrée', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    saving.value = false
  }
}
const fieldError = (k: string) => errors.value[k]?.[0]
</script>

<template>
  <FormDialog v-model:visible="visible" :header="intern ? 'Modifier le stagiaire' : 'Nouveau stagiaire'" modal :style="{ width: '620px' }" :breakpoints="{ '660px': '96vw' }">
    <div class="form-grid">
      <div class="form-field">
        <label for="in-first">Prénom</label>
        <InputText id="in-first" v-model="firstname" :invalid="!!fieldError('firstname')" autofocus />
        <small v-if="fieldError('firstname')" class="field-error">{{ fieldError('firstname') }}</small>
      </div>
      <div class="form-field">
        <label for="in-last">Nom</label>
        <InputText id="in-last" v-model="lastname" :invalid="!!fieldError('lastname')" />
        <small v-if="fieldError('lastname')" class="field-error">{{ fieldError('lastname') }}</small>
      </div>
      <div class="form-field">
        <label for="in-start">Début du stage</label>
        <DatePicker v-model="start" input-id="in-start" date-format="dd/mm/yy" show-icon :invalid="!!fieldError('start_date')" />
        <small v-if="fieldError('start_date')" class="field-error">{{ fieldError('start_date') }}</small>
      </div>
      <div class="form-field">
        <label for="in-end">Fin du stage</label>
        <DatePicker v-model="end" input-id="in-end" date-format="dd/mm/yy" show-icon :min-date="start ?? undefined" :invalid="!!fieldError('end_date')" />
        <small v-if="fieldError('end_date')" class="field-error">{{ fieldError('end_date') }}</small>
      </div>
      <div class="form-field">
        <label for="in-year">Année du stage</label>
        <InputNumber v-model="year" input-id="in-year" :use-grouping="false" :min="2000" :max="2100" @input="yearTouched = true" />
      </div>
      <div v-if="auth.can('users.view')" class="form-field">
        <label for="in-user">Compte Dash4 (facultatif)</label>
        <AutoComplete v-model="user" input-id="in-user" :suggestions="users" option-label="full_name" force-selection placeholder="S'il en a un" @complete="searchUsers" />
        <small class="muted">Ses tâches et journaux entrent dans le rapport.</small>
      </div>
      <div class="form-field form-field--full">
        <label for="in-topic">Thème du stage</label>
        <InputText id="in-topic" v-model="topic" :invalid="!!fieldError('topic')" />
        <small v-if="fieldError('topic')" class="field-error">{{ fieldError('topic') }}</small>
      </div>
      <div class="form-field">
        <label for="in-school">Établissement</label>
        <InputText id="in-school" v-model="school" placeholder="ESP – UCAD" />
      </div>
      <div class="form-field">
        <label for="in-dept">Département</label>
        <InputText id="in-dept" v-model="department" placeholder="Génie électrique" />
      </div>
      <div class="form-field">
        <label for="in-tutor">Tuteur d'entreprise</label>
        <InputText id="in-tutor" v-model="tutor" />
      </div>
      <div class="form-field">
        <label for="in-supervisor">Professeur suiveur</label>
        <InputText id="in-supervisor" v-model="supervisor" />
      </div>
      <div class="form-field form-field--full">
        <label for="in-notes">Présentation (facultatif)</label>
        <MarkdownEditor id="in-notes" v-model="notes" rows="3" auto-resize placeholder="Formation, missions confiées… (reprise en tête du rapport de stage)" />
      </div>
    </div>
    <template #footer>
      <Button label="Annuler" severity="secondary" text @click="visible = false" />
      <Button label="Enregistrer" icon="pi pi-check" :loading="saving" :disabled="!firstname.trim() || !lastname.trim() || !start || !end" @click="save" />
    </template>
  </FormDialog>
</template>
