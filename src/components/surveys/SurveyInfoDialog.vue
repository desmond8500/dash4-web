<script setup lang="ts">
import FormDialog from '@/components/FormDialog.vue'
import { ref, watch } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Textarea from 'primevue/textarea'
import DatePicker from 'primevue/datepicker'
import AutoComplete, { type AutoCompleteCompleteEvent } from 'primevue/autocomplete'
import type { SiteSurvey } from '@dash4/shared'
import { api } from '@/services/api'
import { fromApiDate, toApiDate } from '@/utils/projects'
import ClientPicker, { type ClientOption } from '@/components/ClientPicker.vue'

/**
 * Informations de la visite : titre, date, adresse du chantier, client existant ou prospect (nom, contact,
 * téléphone, e-mail : sa fiche client sera créée avec le devis), projet, notes.
 */
const props = defineProps<{ survey: SiteSurvey; online: boolean }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ apply: [fields: Partial<SiteSurvey>] }>()

const title = ref('')
const date = ref<Date | null>(null)
const address = ref('')
const client = ref<ClientOption | null>(null)
const prospectName = ref('')
const contactName = ref('')
const phone = ref('')
const email = ref('')
const project = ref<{ id: number; name: string } | string | null>(null)
const projects = ref<{ id: number; name: string }[]>([])
const notes = ref('')

watch(visible, (open) => {
  if (!open) return
  const s = props.survey
  title.value = s.title
  date.value = fromApiDate(s.visited_at)
  address.value = s.address ?? ''
  client.value = s.client ?? (s.client_id ? { id: s.client_id, name: `Client n° ${s.client_id}` } : null)
  prospectName.value = s.prospect.name ?? ''
  contactName.value = s.prospect.contact_name ?? ''
  phone.value = s.prospect.phone ?? ''
  email.value = s.prospect.email ?? ''
  project.value = s.project ?? null
  notes.value = s.notes ?? ''
})

async function searchProjects(event: AutoCompleteCompleteEvent): Promise<void> {
  try {
    projects.value = (await api.projects.list({ search: event.query, per_page: 10 })).data.map((p) => ({ id: p.id, name: p.name }))
  } catch {
    projects.value = []
  }
}

function apply(): void {
  const p = project.value && typeof project.value === 'object' ? project.value : null
  emit('apply', {
    title: title.value.trim() || 'Visite sans titre',
    visited_at: toApiDate(date.value),
    address: address.value.trim() || null,
    client_id: client.value?.id ?? null,
    client: client.value,
    prospect: {
      name: prospectName.value.trim() || null,
      contact_name: contactName.value.trim() || null,
      phone: phone.value.trim() || null,
      email: email.value.trim() || null,
    },
    project_id: p?.id ?? null,
    project: p,
    notes: notes.value.trim() || null,
  })
  visible.value = false
}
</script>

<template>
  <FormDialog v-model:visible="visible" header="Informations de la visite" modal :style="{ width: '640px' }" :breakpoints="{ '680px': '96vw' }">
    <div class="form-grid">
      <div class="form-field form-field--full">
        <label for="si-title">Titre</label>
        <InputText id="si-title" v-model="title" placeholder="Ex. Immeuble Selany — sécurité incendie" />
      </div>
      <div class="form-field">
        <label for="si-date">Date de la visite</label>
        <DatePicker v-model="date" input-id="si-date" date-format="dd/mm/yy" show-icon />
      </div>
      <div class="form-field">
        <label for="si-address">Adresse du chantier</label>
        <InputText id="si-address" v-model="address" />
      </div>

      <div class="form-field form-field--full">
        <label for="si-client">Client</label>
        <ClientPicker v-if="online" v-model="client" input-id="si-client" placeholder="Client déjà enregistré (facultatif)" />
        <small v-else class="muted">{{ client ? client.name : 'Hors ligne : saisissez le prospect ci-dessous, le client se choisira plus tard.' }}</small>
      </div>
      <template v-if="!client">
        <p class="form-field--full muted hint">Nouveau client : sa fiche sera créée avec le devis.</p>
        <div class="form-field">
          <label for="si-prospect">Société ou nom du client</label>
          <InputText id="si-prospect" v-model="prospectName" />
        </div>
        <div class="form-field">
          <label for="si-contact">Interlocuteur</label>
          <InputText id="si-contact" v-model="contactName" placeholder="Prénom Nom" />
        </div>
        <div class="form-field">
          <label for="si-phone">Téléphone</label>
          <InputText id="si-phone" v-model="phone" inputmode="tel" />
        </div>
        <div class="form-field">
          <label for="si-email">E-mail</label>
          <InputText id="si-email" v-model="email" inputmode="email" />
        </div>
      </template>

      <div v-if="online" class="form-field form-field--full">
        <label for="si-project">Projet (facultatif)</label>
        <AutoComplete v-model="project" input-id="si-project" :suggestions="projects" option-label="name" force-selection fluid @complete="searchProjects" />
      </div>
      <div class="form-field form-field--full">
        <label for="si-notes">Notes générales</label>
        <Textarea id="si-notes" v-model="notes" rows="3" auto-resize placeholder="Contexte, délais, budget évoqué…" />
      </div>
    </div>
    <template #footer>
      <Button label="Annuler" severity="secondary" text @click="visible = false" />
      <Button label="Valider" icon="pi pi-check" @click="apply" />
    </template>
  </FormDialog>
</template>

<style scoped>
.hint {
  margin: 0;
}
</style>
