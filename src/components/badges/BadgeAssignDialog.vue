<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Checkbox from 'primevue/checkbox'
import DatePicker from 'primevue/datepicker'
import AutoComplete, { type AutoCompleteCompleteEvent } from 'primevue/autocomplete'
import { useToast } from 'primevue/usetoast'
import type { BadgeHolder, BadgeTemplate } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { fromApiDate, toApiDate } from '@/utils/projects'
import { inMonths } from '@/utils/badges'

/**
 * Affecter le modèle à des personnes de l'annuaire (celles qui n'ont pas déjà un badge en cours de ce modèle) :
 * cases à cocher, recherche, validité (proposée par le modèle) et projet facultatif.
 */
const props = defineProps<{ template: BadgeTemplate }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ assigned: [count: number] }>()
const toast = useToast()

const search = ref('')
const people = ref<BadgeHolder[]>([])
const total = ref(0)
const selected = ref<number[]>([])
const validUntil = ref<Date | null>(null)
const project = ref<{ id: number; name: string } | null>(null)
const projects = ref<Array<{ id: number; name: string }>>([])
const loading = ref(false)
const saving = ref(false)

async function load(): Promise<void> {
  loading.value = true
  try {
    const r = await api.badgeHolders.list({ without_template_id: props.template.id, search: search.value || undefined, client_id: props.template.client_id ?? undefined, per_page: 200 })
    people.value = r.data
    total.value = r.meta.total
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Chargement impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    loading.value = false
  }
}
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  clearTimeout(timer)
  timer = setTimeout(load, 300)
})
watch(visible, (open) => {
  if (!open) return
  selected.value = []
  search.value = ''
  validUntil.value = props.template.default_validity_months ? fromApiDate(inMonths(props.template.default_validity_months)) : null
  project.value = props.template.project ?? null
  void load()
})

const allShown = computed({
  get: () => people.value.length > 0 && people.value.every((p) => selected.value.includes(p.id)),
  set: (v: boolean) => {
    const shown = people.value.map((p) => p.id)
    selected.value = v ? [...new Set([...selected.value, ...shown])] : selected.value.filter((id) => !shown.includes(id))
  },
})

async function searchProjects(event: AutoCompleteCompleteEvent): Promise<void> {
  try {
    projects.value = (await api.projects.list({ search: event.query, per_page: 10 })).data.map((p) => ({ id: p.id, name: p.name }))
  } catch {
    projects.value = []
  }
}

async function assign(): Promise<void> {
  saving.value = true
  try {
    const r = await api.badges.assign(props.template.id, {
      holder_ids: selected.value,
      valid_until: toApiDate(validUntil.value),
      project_id: project.value && typeof project.value === 'object' ? project.value.id : null,
    })
    toast.add({ severity: 'success', summary: r.message, life: 3000 })
    if (r.skipped.length) {
      toast.add({ severity: 'warn', summary: `${r.skipped.length} personne(s) laissée(s) de côté`, detail: r.skipped.map((s) => `${s.name} ${s.reason}`).join(' ; '), life: 8000 })
    }
    emit('assigned', r.data.length)
    visible.value = false
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Affectation impossible', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog v-model:visible="visible" :header="`Affecter « ${template.name} »`" modal :style="{ width: '640px' }" :breakpoints="{ '700px': '96vw' }">
    <div class="assign">
      <div class="row">
        <InputText v-model="search" placeholder="Rechercher (nom, matricule, société)" class="grow" />
        <label class="all"><Checkbox v-model="allShown" binary :disabled="!people.length" /> Tout cocher</label>
      </div>
      <p v-if="template.client" class="muted small">Personnes de {{ template.client.name }} sans badge en cours de ce modèle ({{ total }}).</p>
      <p v-else class="muted small">Personnes sans badge en cours de ce modèle ({{ total }}).</p>
      <ul class="people">
        <li v-for="p in people" :key="p.id">
          <Checkbox v-model="selected" :input-id="`as-${p.id}`" :value="p.id" />
          <label :for="`as-${p.id}`">
            <span class="avatar"><img v-if="p.photo_url" :src="p.photo_url" alt="" /><i v-else class="pi pi-user" aria-hidden="true" /></span>
            <span><strong>{{ p.full_name }}</strong><br /><small class="muted">{{ [p.job_title, p.company, p.employee_number].filter(Boolean).join(' · ') }}</small></span>
          </label>
        </li>
        <li v-if="!people.length && !loading" class="muted">Personne à affecter. Ajoutez des personnes dans l'onglet Personnes, ou importez une liste.</li>
      </ul>
      <div class="form-grid">
        <div class="form-field">
          <label for="as-valid">Valable jusqu'au</label>
          <DatePicker v-model="validUntil" input-id="as-valid" date-format="dd/mm/yy" show-icon show-button-bar placeholder="Sans limite" />
        </div>
        <div class="form-field">
          <label for="as-project">Projet (facultatif)</label>
          <AutoComplete v-model="project" input-id="as-project" :suggestions="projects" option-label="name" force-selection placeholder="Aucun" @complete="searchProjects" />
        </div>
      </div>
    </div>
    <template #footer>
      <Button label="Annuler" severity="secondary" text @click="visible = false" />
      <Button :label="selected.length ? `Créer ${selected.length} badge(s)` : 'Créer les badges'" icon="pi pi-id-card" :loading="saving" :disabled="!selected.length" @click="assign" />
    </template>
  </Dialog>
</template>

<style scoped>
.assign {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.row {
  display: flex;
  gap: 0.75rem;
  align-items: center;
}

.grow {
  flex: 1;
}

.all {
  display: inline-flex;
  gap: 0.375rem;
  align-items: center;
  white-space: nowrap;
}

.people {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 45vh;
  overflow-y: auto;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
}

.people li {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.375rem 0.75rem;
  border-bottom: 1px solid var(--p-content-border-color);
}

.people label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  flex: 1;
}

.avatar {
  width: 2rem;
  height: 2.6rem;
  border-radius: 0.25rem;
  overflow: hidden;
  background: var(--p-content-hover-background);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--p-text-muted-color);
  flex-shrink: 0;
}

.avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
