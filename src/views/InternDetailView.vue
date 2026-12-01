<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import ProgressBar from 'primevue/progressbar'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import type { Intern, InternActivities, InternActivity } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { apiErrorMessage } from '@/utils/errors'
import { openFile } from '@/utils/files'
import { formatDate } from '@/utils/projects'
import { internProgress, internSeverity } from '@/utils/interns'
import MarkdownView from '@/components/MarkdownView.vue'
import PrintButton from '@/components/printing/PrintButton.vue'
import InternFormDialog from '@/components/interns/InternFormDialog.vue'
import InternActivityDialog from '@/components/interns/InternActivityDialog.vue'
import InternEvaluationDialog from '@/components/interns/InternEvaluationDialog.vue'

/**
 * Fiche d'un stagiaire : période et durée, activités du stage (notées par le tuteur, journaux d'intervention où
 * il figure, tâches de son compte), projets ; rapport de stage et attestation en PDF.
 */
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const toast = useToast()
const confirm = useConfirm()

const intern = ref<Intern | null>(null)
const activities = ref<InternActivities | null>(null)
const formOpen = ref(false)
const activityOpen = ref(false)
const editing = ref<InternActivity | null>(null)
const evaluationOpen = ref(false)
const busy = ref<'report' | 'certificate' | 'evaluation' | null>(null)

async function load(): Promise<void> {
  const id = Number(route.params.id)
  try {
    const [i, a] = await Promise.all([api.interns.get(id), api.interns.activities(id)])
    intern.value = i
    activities.value = a
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Stagiaire introuvable', detail: apiErrorMessage(e), life: 5000 })
    void router.replace({ name: 'interns' })
  }
}
async function reloadActivities(): Promise<void> {
  if (!intern.value) return
  try {
    activities.value = await api.interns.activities(intern.value.id)
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Activités non chargées', detail: apiErrorMessage(e), life: 5000 })
  }
}
onMounted(load)
watch(() => route.params.id, (id) => id && load())

const progress = computed(() => (intern.value ? internProgress(intern.value.start_date, intern.value.end_date) : 0))
const canEdit = computed(() => auth.can('interns.update'))

const PDF_TITLES = { report: 'Rapport de stage', certificate: 'Attestation de stage', evaluation: "Fiche d'évaluation de stage" } as const
const evaluationDone = computed(() => {
  const e = intern.value?.evaluation
  return !!e && (e.grade !== null || Object.keys(e.grid).length > 0)
})

async function pdf(type: 'report' | 'certificate' | 'evaluation'): Promise<void> {
  if (!intern.value) return
  busy.value = type
  try {
    openFile(await api.interns.pdf(intern.value.id, type), `${PDF_TITLES[type]} — ${intern.value.full_name}.pdf`)
  } catch (e) {
    toast.add({ severity: 'error', summary: 'PDF impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    busy.value = null
  }
}

function editActivity(a: InternActivity | null): void {
  editing.value = a
  activityOpen.value = true
}
function removeActivity(a: InternActivity): void {
  confirm.require({
    header: "Supprimer l'activité",
    message: `Supprimer « ${a.title} » ?`,
    icon: 'pi pi-exclamation-triangle',
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: async () => {
      try {
        await api.interns.removeActivity(a.id)
        void reloadActivities()
      } catch (e) {
        toast.add({ severity: 'error', summary: 'Suppression impossible', detail: apiErrorMessage(e), life: 5000 })
      }
    },
  })
}
function remove(): void {
  if (!intern.value) return
  confirm.require({
    header: 'Supprimer le stagiaire',
    message: `Supprimer la fiche de ${intern.value.full_name} et ses activités notées ?`,
    icon: 'pi pi-exclamation-triangle',
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: async () => {
      try {
        await api.interns.remove(intern.value!.id)
        void router.replace({ name: 'interns' })
      } catch (e) {
        toast.add({ severity: 'error', summary: 'Suppression impossible', detail: apiErrorMessage(e), life: 5000 })
      }
    },
  })
}
</script>

<template>
  <div v-if="intern" class="page">
    <RouterLink :to="{ name: 'interns' }" class="back"><i class="pi pi-arrow-left" /> Stagiaires</RouterLink>
    <div class="page-header">
      <h1>{{ intern.full_name }} <Tag :value="intern.status.label" :severity="internSeverity(intern.status.value)" /></h1>
      <div class="actions">
        <Button label="Rapport de stage" icon="pi pi-file-pdf" severity="secondary" :loading="busy === 'report'" @click="pdf('report')" />
        <PrintButton :load="() => api.interns.pdf(intern!.id, 'report')" :file-name="`Rapport de stage — ${intern.full_name}.pdf`" icon-only />
        <Button label="Attestation" icon="pi pi-verified" severity="secondary" :loading="busy === 'certificate'" @click="pdf('certificate')" />
        <PrintButton :load="() => api.interns.pdf(intern!.id, 'certificate')" :file-name="`Attestation de stage — ${intern.full_name}.pdf`" icon-only />
        <Button label="Fiche d'évaluation" icon="pi pi-check-square" severity="secondary" :loading="busy === 'evaluation'" title="Fiche d'évaluation (modèle ESP)" @click="pdf('evaluation')" />
        <PrintButton :load="() => api.interns.pdf(intern!.id, 'evaluation')" :file-name="`Fiche d'évaluation de stage — ${intern.full_name}.pdf`" icon-only />
        <Button v-if="canEdit" icon="pi pi-pencil" text rounded severity="secondary" aria-label="Modifier" title="Modifier" @click="formOpen = true" />
        <Button v-if="auth.can('interns.delete')" icon="pi pi-trash" text rounded severity="danger" aria-label="Supprimer" title="Supprimer" @click="remove" />
      </div>
    </div>

    <div class="card summary">
      <dl>
        <dt>Année</dt><dd>{{ intern.year }}</dd>
        <dt>Période</dt><dd>du {{ formatDate(intern.start_date) }} au {{ formatDate(intern.end_date) }}</dd>
        <dt>Durée</dt><dd>{{ intern.duration }}</dd>
        <dt>Thème</dt><dd>{{ intern.topic ?? '—' }}</dd>
        <dt>Établissement</dt><dd>{{ [intern.school, intern.department].filter(Boolean).join(' — ') || '—' }}</dd>
        <dt>Tuteur d'entreprise</dt><dd>{{ intern.company_tutor ?? '—' }}</dd>
        <dt>Professeur suiveur</dt><dd>{{ intern.academic_supervisor ?? '—' }}</dd>
        <dt>Compte Dash4</dt><dd>{{ intern.user?.full_name ?? '—' }}</dd>
      </dl>
      <div class="progress">
        <ProgressBar :value="progress" :show-value="false" />
        <small class="muted">{{ intern.status.value === 'current' ? `${progress} % du stage effectué` : intern.status.label }}</small>
      </div>
      <MarkdownView v-if="intern.notes" :text="intern.notes" class="notes" />
    </div>

    <section class="section">
      <div class="section-head">
        <h2>Évaluation</h2>
        <Button v-if="canEdit" :label="evaluationDone ? 'Modifier l\'évaluation' : 'Remplir l\'évaluation'" icon="pi pi-check-square" size="small" @click="evaluationOpen = true" />
      </div>
      <div v-if="evaluationDone && intern.evaluation" class="card summary">
        <dl>
          <dt>Note</dt><dd>{{ intern.evaluation.grade !== null ? `${intern.evaluation.grade} / 20` : '—' }}</dd>
          <dt>Appréciation</dt><dd>{{ intern.evaluation.general ?? '—' }}</dd>
          <dt>Points forts</dt><dd>{{ intern.evaluation.strengths ?? '—' }}</dd>
          <dt>Points faibles</dt><dd>{{ intern.evaluation.weaknesses ?? '—' }}</dd>
          <dt>Grille</dt><dd>{{ Object.keys(intern.evaluation.grid).length }} / 15 critères renseignés</dd>
          <dt>Date</dt><dd>{{ intern.evaluation.date ? formatDate(intern.evaluation.date) : '—' }}</dd>
        </dl>
      </div>
      <p v-else class="muted">Pas encore d'évaluation. Remplissez-la en fin de stage : la fiche d'évaluation de l'ESP est alors prête à imprimer et signer.</p>
    </section>

    <section v-if="activities" class="section">
      <div class="section-head">
        <h2>Activités</h2>
        <Button v-if="canEdit" label="Ajouter une activité" icon="pi pi-plus" size="small" @click="editActivity(null)" />
      </div>
      <ul v-if="activities.manual.length" class="list">
        <li v-for="a in activities.manual" :key="a.id">
          <span class="date">{{ formatDate(a.date) }}</span>
          <div class="grow">
            <strong>{{ a.title }}</strong> <Tag v-if="a.project" :value="a.project.name" severity="secondary" />
            <MarkdownView v-if="a.description" :text="a.description" />
          </div>
          <template v-if="canEdit">
            <Button icon="pi pi-pencil" text rounded size="small" severity="secondary" aria-label="Modifier" @click="editActivity(a)" />
            <Button icon="pi pi-trash" text rounded size="small" severity="danger" aria-label="Supprimer" @click="removeActivity(a)" />
          </template>
        </li>
      </ul>
      <p v-else class="muted">Aucune activité notée. Ajoutez les missions, formations et travaux réalisés : ils forment le rapport de stage.</p>
    </section>

    <section v-if="activities" class="section">
      <h2>Interventions</h2>
      <ul v-if="activities.journals.length" class="list">
        <li v-for="j in activities.journals" :key="j.id">
          <span class="date">{{ formatDate(j.date) }}</span>
          <RouterLink :to="{ name: 'journal', params: { id: j.id } }" class="grow">{{ j.title }}</RouterLink>
          <Tag v-if="j.project" :value="j.project.name" severity="secondary" />
        </li>
      </ul>
      <p v-else class="muted">
        Aucun rapport d'intervention sur la période. Pour qu'une intervention compte, ajoutez « {{ intern.full_name }} » parmi ses intervenants{{ intern.user ? ', ou son compte' : '' }}.
      </p>
    </section>

    <section v-if="activities && (intern.user_id || activities.tasks.length)" class="section">
      <h2>Tâches</h2>
      <ul v-if="activities.tasks.length" class="list">
        <li v-for="t in activities.tasks" :key="t.id">
          <span class="date">{{ t.date ? formatDate(t.date) : '—' }}</span>
          <RouterLink :to="{ name: 'task', params: { id: t.id } }" class="grow">{{ t.title }}</RouterLink>
          <Tag :value="t.status.label" severity="secondary" />
          <Tag v-if="t.project" :value="t.project.name" severity="secondary" />
        </li>
      </ul>
      <p v-else class="muted">Aucune tâche affectée à son compte sur la période.</p>
    </section>

    <section v-if="activities?.projects.length" class="section">
      <h2>Projets</h2>
      <div class="projects">
        <RouterLink v-for="p in activities.projects" :key="p.id" :to="{ name: 'project', params: { id: p.id } }"><Tag :value="p.name" /></RouterLink>
      </div>
    </section>

    <InternFormDialog v-model:visible="formOpen" :intern="intern" @saved="(i) => { intern = i; reloadActivities() }" />
    <InternEvaluationDialog v-model:visible="evaluationOpen" :intern="intern" @saved="(i) => (intern = i)" />
    <InternActivityDialog v-model:visible="activityOpen" :intern="intern" :activity="editing" @saved="reloadActivities" />
  </div>
</template>

<style scoped>
.back {
  color: var(--p-text-muted-color);
  text-decoration: none;
  font-size: 0.9rem;
}

.page-header h1 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  align-items: center;
}

.summary {
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  padding: 1rem;
  background: var(--p-content-background);
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

dl {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 0.25rem 1rem;
  margin: 0;
}

dt {
  color: var(--p-text-muted-color);
}

dd {
  margin: 0;
}

.progress {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  max-width: 420px;
}

.progress :deep(.p-progressbar) {
  height: 0.5rem;
}

.section {
  margin-top: 1.25rem;
}

.section h2 {
  font-size: 1.1rem;
  margin: 0 0 0.5rem;
}

.section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}

.list {
  list-style: none;
  margin: 0;
  padding: 0;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  background: var(--p-content-background);
}

.list li {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem;
  border-bottom: 1px solid var(--p-content-border-color);
}

.list li:last-child {
  border-bottom: 0;
}

.date {
  width: 6rem;
  flex-shrink: 0;
  color: var(--p-text-muted-color);
}

.grow {
  flex: 1;
  min-width: 0;
}

.projects {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}
</style>
