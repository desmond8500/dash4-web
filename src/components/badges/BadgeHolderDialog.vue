<script setup lang="ts">
import FormDialog from '@/components/FormDialog.vue'
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Textarea from 'primevue/textarea'
import SelectButton from 'primevue/selectbutton'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import { ApiError, BADGE_STATUSES, type BadgeHolder, type BadgeHolderPayload, type BadgeTemplate } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { apiErrorMessage } from '@/utils/errors'
import { formatDate } from '@/utils/projects'
import ClientPicker, { type ClientOption } from '@/components/ClientPicker.vue'
import AutoComplete, { type AutoCompleteCompleteEvent } from 'primevue/autocomplete'
import { useConfirm } from 'primevue/useconfirm'
import WebcamCapture from './WebcamCapture.vue'

/**
 * Fiche d'une personne qui porte un badge : identité, société (client de Dash4 ou nom libre), photo,
 * champs « Autre 1 » et « Autre 2 », statut ; en modification, ses badges et l'affectation à un modèle.
 * Avec `assignTemplateId`, une nouvelle personne reçoit aussitôt un badge de ce modèle.
 */
const props = defineProps<{ holderId: number | null; assignTemplateId?: number | null }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ saved: [holder: BadgeHolder] }>()
const auth = useAuthStore()
const toast = useToast()
const confirm = useConfirm()
const webcam = ref(false)

const empty = (): BadgeHolderPayload => ({
  firstname: '', lastname: '', job_title: '', department: '', division: '', company_name: '', employee_number: '',
  phone: '', email: '', blood_group: '', emergency_contact: '', extra_1: '', extra_2: '', notes: '', status: 'active',
})
const form = ref<BadgeHolderPayload>(empty())
const client = ref<ClientOption | null>(null)
const holder = ref<BadgeHolder | null>(null)
const photo = ref<File | null>(null)
const photoPreview = ref<string | null>(null)
const errors = ref<Record<string, string[]>>({})
const saving = ref(false)
const templates = ref<BadgeTemplate[]>([])
const assignTo = ref<number | null>(null)

watch(visible, async (open) => {
  if (!open) return
  errors.value = {}
  photo.value = null
  photoPreview.value = null
  holder.value = null
  form.value = empty()
  client.value = null
  if (props.holderId) {
    try {
      const h = await api.badgeHolders.get(props.holderId)
      holder.value = h
      form.value = {
        firstname: h.firstname ?? '', lastname: h.lastname, job_title: h.job_title ?? '', department: h.department ?? '', division: h.division ?? '',
        company_name: h.company_name ?? '', employee_number: h.employee_number ?? '', phone: h.phone ?? '', email: h.email ?? '',
        blood_group: h.blood_group ?? '', emergency_contact: h.emergency_contact ?? '', extra_1: h.extra_1 ?? '', extra_2: h.extra_2 ?? '',
        notes: h.notes ?? '', status: h.status.value,
      }
      client.value = h.client ?? null
    } catch (e) {
      toast.add({ severity: 'error', summary: 'Fiche introuvable', detail: apiErrorMessage(e), life: 5000 })
      visible.value = false
    }
    if (auth.can('badges.create') && !templates.value.length) {
      templates.value = await api.badges.searchTemplates().catch(() => [])
    }
  }
})

function onPhoto(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) setPhoto(file)
}

function setPhoto(file: File): void {
  photo.value = file
  if (photoPreview.value) URL.revokeObjectURL(photoPreview.value)
  photoPreview.value = URL.createObjectURL(file)
}

const clean = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null)

async function save(): Promise<void> {
  saving.value = true
  errors.value = {}
  const f = form.value
  const payload: BadgeHolderPayload = {
    firstname: clean(f.firstname), lastname: (f.lastname ?? '').trim(), job_title: clean(f.job_title), department: clean(f.department),
    division: clean(f.division), client_id: client.value && typeof client.value === 'object' ? client.value.id : null,
    company_name: clean(f.company_name), employee_number: clean(f.employee_number), phone: clean(f.phone), email: clean(f.email),
    blood_group: clean(f.blood_group), emergency_contact: clean(f.emergency_contact), extra_1: clean(f.extra_1), extra_2: clean(f.extra_2),
    notes: clean(f.notes), status: f.status,
  }
  try {
    let h = props.holderId
      ? await api.badgeHolders.update(props.holderId, payload)
      : await api.badgeHolders.create({ ...payload, lastname: payload.lastname ?? '' })
    if (photo.value) {
      try {
        h = await api.badgeHolders.uploadPhoto(h.id, photo.value, photo.value.name)
      } catch (e) {
        toast.add({ severity: 'warn', summary: 'Photo refusée', detail: apiErrorMessage(e), life: 6000 })
      }
    }
    if (!props.holderId && props.assignTemplateId) {
      const r = await api.badges.assign(props.assignTemplateId, { holder_ids: [h.id] })
      if (r.skipped.length) toast.add({ severity: 'warn', summary: 'Badge non créé', detail: `${r.skipped[0]!.name} ${r.skipped[0]!.reason}.`, life: 6000 })
    }
    toast.add({ severity: 'success', summary: props.holderId ? 'Fiche enregistrée' : 'Personne ajoutée', detail: h.full_name, life: 2500 })
    emit('saved', h)
    visible.value = false
  } catch (e) {
    if (e instanceof ApiError) errors.value = e.errors
    toast.add({ severity: 'error', summary: 'Fiche non enregistrée', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    saving.value = false
  }
}

async function assign(): Promise<void> {
  if (!holder.value || !assignTo.value) return
  try {
    const r = await api.badges.assign(assignTo.value, { holder_ids: [holder.value.id] })
    if (r.skipped.length) {
      toast.add({ severity: 'warn', summary: 'Badge non créé', detail: `${r.skipped[0]!.name} ${r.skipped[0]!.reason}.`, life: 6000 })
    } else {
      toast.add({ severity: 'success', summary: 'Badge créé', detail: r.data[0]?.number ?? undefined, life: 3000 })
    }
    holder.value = await api.badgeHolders.get(holder.value.id)
    assignTo.value = null
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Affectation impossible', detail: apiErrorMessage(e), life: 6000 })
  }
}

// --- Fusion d'un doublon ------------------------------------------------------------------
const duplicate = ref<BadgeHolder | string | null>(null)
const candidates = ref<BadgeHolder[]>([])
async function searchDuplicates(event: AutoCompleteCompleteEvent): Promise<void> {
  try {
    candidates.value = (await api.badgeHolders.list({ search: event.query, status: 'all', per_page: 10 })).data.filter((h) => h.id !== props.holderId)
  } catch {
    candidates.value = []
  }
}
function merge(): void {
  const from = duplicate.value
  if (!holder.value || !from || typeof from !== 'object') return
  confirm.require({
    header: 'Fusionner les fiches',
    message: `La fiche de ${from.full_name}${from.employee_number ? ` (${from.employee_number})` : ''} sera fondue dans celle-ci : ses badges y passent, les champs vides d'ici prennent ses valeurs, puis elle est supprimée.`,
    acceptProps: { label: 'Fusionner' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: async () => {
      try {
        const h = await api.badgeHolders.merge(holder.value!.id, from.id)
        toast.add({ severity: 'success', summary: 'Fiches fusionnées', detail: h.full_name, life: 3000 })
        duplicate.value = null
        holder.value = await api.badgeHolders.get(h.id)
        form.value = {
          ...form.value,
          ...Object.fromEntries(Object.entries({
            job_title: h.job_title, department: h.department, division: h.division, company_name: h.company_name, employee_number: h.employee_number,
            phone: h.phone, email: h.email, blood_group: h.blood_group, emergency_contact: h.emergency_contact, extra_1: h.extra_1, extra_2: h.extra_2, notes: h.notes,
          }).map(([k, v]) => [k, v ?? ''])),
        }
        emit('saved', h)
      } catch (e) {
        toast.add({ severity: 'error', summary: 'Fusion impossible', detail: apiErrorMessage(e), life: 8000 })
      }
    },
  })
}

const statusSeverity = (v: string) => BADGE_STATUSES.find((s) => s.value === v)?.severity ?? 'secondary'
const photoUrl = computed(() => photoPreview.value ?? holder.value?.photo_url ?? null)
const fieldError = (k: string) => errors.value[k]?.[0]
const canEdit = computed(() => (props.holderId ? auth.can('badges.update') : auth.can('badges.create')))
</script>

<template>
  <FormDialog v-model:visible="visible" :header="holderId ? 'Fiche de la personne' : 'Nouvelle personne'" modal :style="{ width: '760px' }" :breakpoints="{ '800px': '96vw' }">
    <div class="holder-form">
      <label class="photo" :class="{ disabled: !canEdit }" title="Photo d'identité (recadrée en 3:4)">
        <img v-if="photoUrl" :src="photoUrl" alt="" />
        <span v-else><i class="pi pi-camera" aria-hidden="true" /> Photo</span>
        <input v-if="canEdit" type="file" accept="image/png,image/jpeg,image/webp" hidden @change="onPhoto" />
      </label>
      <Button v-if="canEdit" label="Webcam" icon="pi pi-camera" size="small" severity="secondary" text class="webcam" @click="webcam = true" />
      <div class="form-grid">
        <div class="form-field"><label for="h-first">Prénom</label><InputText id="h-first" v-model="form.firstname" :disabled="!canEdit" /></div>
        <div class="form-field">
          <label for="h-last">Nom *</label><InputText id="h-last" v-model="form.lastname" :invalid="!!fieldError('lastname')" :disabled="!canEdit" />
          <small v-if="fieldError('lastname')" class="field-error">{{ fieldError('lastname') }}</small>
        </div>
        <div class="form-field"><label for="h-job">Fonction</label><InputText id="h-job" v-model="form.job_title" :disabled="!canEdit" /></div>
        <div class="form-field"><label for="h-num">Matricule</label><InputText id="h-num" v-model="form.employee_number" :disabled="!canEdit" /></div>
        <div class="form-field"><label for="h-dep">Service</label><InputText id="h-dep" v-model="form.department" :disabled="!canEdit" /></div>
        <div class="form-field"><label for="h-div">Direction</label><InputText id="h-div" v-model="form.division" :disabled="!canEdit" /></div>
        <div class="form-field"><label for="h-client">Société (client)</label><ClientPicker v-model="client" input-id="h-client" placeholder="Client de Dash4" :disabled="!canEdit" /></div>
        <div class="form-field"><label for="h-company">ou société (nom libre)</label><InputText id="h-company" v-model="form.company_name" placeholder="Sous-traitant…" :disabled="!canEdit || !!client" /></div>
        <div class="form-field"><label for="h-phone">Téléphone</label><InputText id="h-phone" v-model="form.phone" :disabled="!canEdit" /></div>
        <div class="form-field">
          <label for="h-mail">E-mail</label><InputText id="h-mail" v-model="form.email" type="email" :invalid="!!fieldError('email')" :disabled="!canEdit" />
          <small v-if="fieldError('email')" class="field-error">{{ fieldError('email') }}</small>
        </div>
        <div class="form-field"><label for="h-blood">Groupe sanguin</label><InputText id="h-blood" v-model="form.blood_group" :disabled="!canEdit" /></div>
        <div class="form-field"><label for="h-urg">Contact d'urgence</label><InputText id="h-urg" v-model="form.emergency_contact" :disabled="!canEdit" /></div>
        <div class="form-field"><label for="h-x1">Autre 1</label><InputText id="h-x1" v-model="form.extra_1" :disabled="!canEdit" /></div>
        <div class="form-field"><label for="h-x2">Autre 2</label><InputText id="h-x2" v-model="form.extra_2" :disabled="!canEdit" /></div>
        <div class="form-field form-field--full"><label for="h-notes">Notes</label><Textarea id="h-notes" v-model="form.notes" rows="2" auto-resize :disabled="!canEdit" /></div>
        <div v-if="holderId" class="form-field form-field--full">
          <label>Statut</label>
          <SelectButton v-model="form.status" :options="[{ value: 'active', label: 'Active' }, { value: 'left', label: 'Partie' }]" option-label="label" option-value="value" :allow-empty="false" :disabled="!canEdit" />
          <small v-if="form.status === 'left'" class="muted">Une personne partie garde son historique ; pensez à récupérer ses badges en cours.</small>
        </div>
      </div>
    </div>

    <div v-if="holder" class="badges">
      <h3>Badges</h3>
      <p v-if="!holder.badges?.length" class="muted small">Aucun badge pour le moment.</p>
      <ul v-else>
        <li v-for="b in holder.badges" :key="b.id">
          <RouterLink v-if="b.template" :to="{ name: 'badge-template', params: { id: b.template.id } }" @click="visible = false">{{ b.template.name }}</RouterLink>
          <span v-else class="muted">Sans modèle</span>
          <span>{{ b.number ?? '—' }}</span>
          <span class="muted">{{ b.valid_until ? `jusqu'au ${formatDate(b.valid_until)}` : '' }}</span>
          <span v-if="b.project" class="muted">{{ b.project.name }}</span>
          <Tag :value="b.status.label" :severity="statusSeverity(b.status.value)" />
        </li>
      </ul>
      <div v-if="auth.can('badges.create') && holder.status.value === 'active'" class="assign">
        <Select v-model="assignTo" :options="templates" option-label="name" option-value="id" placeholder="Affecter à un modèle…" filter class="grow" />
        <Button label="Créer le badge" icon="pi pi-id-card" size="small" :disabled="!assignTo" @click="assign" />
      </div>
    </div>

    <div v-if="holder && auth.can('badges.update')" class="merge">
      <h3>Doublon</h3>
      <p class="muted small">La même personne a deux fiches ? Choisissez l'autre : elle sera fondue dans celle-ci.</p>
      <div class="assign">
        <AutoComplete v-model="duplicate" :suggestions="candidates" option-label="full_name" force-selection placeholder="Rechercher l'autre fiche" class="grow" @complete="searchDuplicates">
          <template #option="{ option }">
            <span>{{ option.full_name }} <small class="muted">{{ [option.employee_number, option.company, option.job_title].filter(Boolean).join(' · ') }}</small></span>
          </template>
        </AutoComplete>
        <Button label="Fusionner" icon="pi pi-link" size="small" severity="secondary" :disabled="!duplicate || typeof duplicate !== 'object'" @click="merge" />
      </div>
    </div>

    <WebcamCapture v-model:visible="webcam" @captured="setPhoto" />

    <template #footer>
      <Button label="Fermer" severity="secondary" text @click="visible = false" />
      <Button v-if="canEdit" label="Enregistrer" icon="pi pi-check" :loading="saving" :disabled="!form.lastname?.trim()" @click="save" />
    </template>
  </FormDialog>
</template>

<style scoped>
.holder-form {
  display: grid;
  grid-template-columns: 120px 1fr;
  grid-template-rows: auto 1fr;
  gap: 1rem;
  align-items: start;
}

@media (max-width: 600px) {
  .holder-form {
    grid-template-columns: minmax(0, 1fr);
  }
}

.photo {
  width: 120px;
  height: 160px;
  border: 1px dashed var(--p-content-border-color);
  border-radius: 0.5rem;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  cursor: pointer;
  color: var(--p-text-muted-color);
  background: var(--p-content-hover-background);
}

.webcam {
  grid-column: 1;
  grid-row: 2;
  align-self: start;
  justify-self: center;
}

.holder-form > .form-grid {
  grid-column: 2;
  grid-row: 1 / span 2;
}

@media (max-width: 600px) {
  .webcam,
  .holder-form > .form-grid {
    grid-column: auto;
    grid-row: auto;
  }
}

.merge {
  margin-top: 1rem;
  border-top: 1px solid var(--p-content-border-color);
  padding-top: 0.5rem;
}

.merge h3 {
  margin: 0 0 0.25rem;
  font-size: 1rem;
}

.photo.disabled {
  cursor: default;
}

.photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.badges {
  margin-top: 1rem;
  border-top: 1px solid var(--p-content-border-color);
  padding-top: 0.5rem;
}

.badges h3 {
  margin: 0 0 0.5rem;
  font-size: 1rem;
}

.badges ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

.badges li {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.25rem 0;
  flex-wrap: wrap;
}

.assign {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

.grow {
  flex: 1;
}
</style>
