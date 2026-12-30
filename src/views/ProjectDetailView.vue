<script setup lang="ts">
import ClientVisibilityButton from '@/components/portal/ClientVisibilityButton.vue'
import ProgressRing from '@/components/ProgressRing.vue'
import ProjectOverview from '@/components/projects/ProjectOverview.vue'
import siteIllustration from '@/assets/illustrations/site.webp'
import { openFile } from '@/utils/files'
import MarkdownView from '@/components/MarkdownView.vue'
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import Tabs from 'primevue/tabs'
import TabList from 'primevue/tablist'
import Tab from 'primevue/tab'
import TabPanels from 'primevue/tabpanels'
import TabPanel from 'primevue/tabpanel'
import Badge from 'primevue/badge'
import Menu from 'primevue/menu'
import type { MenuItem } from 'primevue/menuitem'
import InputText from 'primevue/inputtext'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import { searchOnly } from '@/utils/listSearch'
import ProgressSpinner from 'primevue/progressspinner'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import { apiErrorMessage } from '@/utils/errors'
import { ApiError, newSiteSurveyDraft } from '@dash4/shared'
import { useSiteSurveysStore } from '@/stores/siteSurveys'
import type { Journal, Project, Quote, Site, Task } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import ClientLogo from '@/components/ClientLogo.vue'
import RecordPhoto from '@/components/RecordPhoto.vue'
import ProjectFormDialog from '@/components/ProjectFormDialog.vue'
import AttachmentsPanel from '@/components/AttachmentsPanel.vue'
import CommentsPanel from '@/components/CommentsPanel.vue'
import RecordContactsPanel from '@/components/RecordContactsPanel.vue'
import SitePanel from '@/components/site/SitePanel.vue'
import ProjectTechniciansBlock from '@/components/site/ProjectTechniciansBlock.vue'
import BadgesPanel from '@/components/badges/BadgesPanel.vue'
import ReceptionReportsPanel from '@/components/site/ReceptionReportsPanel.vue'
import TaskTable from '@/components/tasks/TaskTable.vue'
import JournalTable from '@/components/journals/JournalTable.vue'
import JournalCreateDialog from '@/components/journals/JournalCreateDialog.vue'
import TaskDialog from '@/components/tasks/TaskDialog.vue'
import QuoteTable from '@/components/quotes/QuoteTable.vue'
import QuoteCreateDialog from '@/components/quotes/QuoteCreateDialog.vue'
import { useSettingsStore } from '@/stores/settings'
import { logoError, LOGO_TYPES } from '@/utils/clients'
import { mapsUrl, periodLabel, projectStatusSeverity } from '@/utils/projects'

const props = defineProps<{ id: string }>()
const auth = useAuthStore()
const toast = useToast()
const confirm = useConfirm()
const router = useRouter()

/** Résumé du projet en PDF (montants seulement pour qui voit les prix). */
async function openSummary(): Promise<void> {
  if (!project.value) return
  openFile(await api.projects.summaryPdf(project.value.id))
}

const project = ref<Project | null>(null)
const commentsCount = ref(0)
const contactsCount = ref(0)
const loading = ref(true)
const notFound = ref(false)
const editOpen = ref(false)
/** Nouveau sous-projet de ce projet. */
const subOpen = ref(false)
const route = useRoute()
// Onglets dans l'ordre d'usage : le travail du projet, le chantier, puis les pièces et échanges
const TAB_SLUGS: Record<string, string> = {
  overview: 'resume',
  quotes: 'devis',
  tasks: 'taches',
  journals: 'journaux',
  site: 'chantier',
  reception: 'pv',
  badges: 'badges',
  notes: 'notes',
  documents: 'documents',
  links: 'liens',
  contacts: 'contacts',
  comments: 'commentaires',
}
const slugToTab = Object.fromEntries(Object.entries(TAB_SLUGS).map(([t, slug]) => [slug, t]))
const tab = ref(slugToTab[String(route.query.onglet ?? '')] ?? '')
watch(tab, (value) => {
  if (value && TAB_SLUGS[value] !== route.query.onglet) void router.replace({ query: { ...route.query, onglet: TAB_SLUGS[value] } })
})
const logoInput = ref<HTMLInputElement | null>(null)
const logoBusy = ref(false)

const canUpdate = computed(() => project.value?.can_update ?? false)

// Devis du projet
const settings = useSettingsStore()
const canSeeQuotes = computed(() => auth.canAny(['quotes.view', 'quotes.view.own']))
const quotes = ref<Quote[]>([])
const quoteDialog = ref(false)

async function loadQuotes(): Promise<void> {
  if (!canSeeQuotes.value) return
  try {
    quotes.value = (await api.quotes.list({ project_id: Number(props.id), per_page: 100 })).data
  } catch {
    quotes.value = []
  }
}

watch(() => props.id, loadQuotes, { immediate: true })

const canSeeTasks = computed(() => auth.canAny(['tasks.view', 'tasks.view.own']))
const tasks = ref<Task[]>([])
const taskDialog = ref(false)
async function loadTasks(): Promise<void> {
  if (!canSeeTasks.value) return
  tasks.value = await api.tasks.list({ project_id: Number(props.id), per_page: 100 }).then((r) => r.data).catch(() => [])
}
watch(() => props.id, loadTasks, { immediate: true })

const badgesCount = ref(0)
const canSeeSite = computed(() => auth.canAny(['sites.view', 'sites.view.own']))
const site = ref<Site | null>(null)
// Le chantier est chargé dès l'ouverture : l'anneau d'avancement et le résumé en ont besoin
async function loadSite(): Promise<void> {
  if (!canSeeSite.value) return
  site.value = await api.sites.get(Number(props.id)).catch(() => null)
}
watch(() => props.id, loadSite, { immediate: true })
const canSeeJournals = computed(() => auth.canAny(['journals.view', 'journals.view.own']))
const journals = ref<Journal[]>([])
const journalDialog = ref(false)
async function loadJournals(): Promise<void> {
  if (!canSeeJournals.value) return
  journals.value = await api.journals.list({ project_id: Number(props.id), per_page: 100 }).then((r) => r.data).catch(() => [])
}
watch(() => props.id, loadJournals, { immediate: true })
void settings.load()
const canDelete = computed(() => auth.can('projects.delete'))
// Sans onglet dans l'adresse : le résumé
watch(
  [canSeeQuotes, canSeeTasks, canSeeJournals],
  () => {
    if (!tab.value) tab.value = 'overview'
  },
  { immediate: true },
)

// Description longue repliée
const descriptionOpen = ref(false)
const longDescription = computed(() => (project.value?.description ?? '').length > 280 || (project.value?.description ?? '').split('\n').length > 4)

// « Nouveau » : les créations courantes en un clic, chacune dans son onglet
const surveys = useSiteSurveysStore()
const createMenu = ref<InstanceType<typeof Menu> | null>(null)
const moreMenu = ref<InstanceType<typeof Menu> | null>(null)
function newSurvey(): void {
  const p = project.value
  if (!p) return
  const draft = {
    ...newSiteSurveyDraft(`Visite — ${p.name}`),
    project_id: p.id,
    project: { id: p.id, name: p.name },
    client_id: p.client_id,
    client: p.client ? { id: p.client.id, name: p.client.name } : null,
    address: p.address,
  }
  void surveys.save(draft)
  void router.push({ name: 'site-survey', params: { uuid: draft.uuid } })
}
const createItems = computed<MenuItem[]>(() =>
  [
    // Sous-projet : un seul niveau, donc seulement depuis un projet principal
    !project.value?.parent_id && auth.can('projects.create') && { label: 'Sous-projet', icon: 'pi pi-sitemap', command: () => (subOpen.value = true) },
    canSeeQuotes.value && auth.can('quotes.create') && { label: 'Devis', icon: 'pi pi-file-edit', command: () => ((tab.value = 'quotes'), (quoteDialog.value = true)) },
    canSeeTasks.value && auth.can('tasks.create') && { label: 'Tâche', icon: 'pi pi-check-square', command: () => ((tab.value = 'tasks'), (taskDialog.value = true)) },
    canSeeJournals.value && auth.can('journals.create') && { label: "Rapport d'intervention", icon: 'pi pi-book', command: () => ((tab.value = 'journals'), (journalDialog.value = true)) },
    auth.can('site_surveys.create') && { label: 'Visite de chantier', icon: 'pi pi-sitemap', command: newSurvey },
    canUpdate.value && { separator: true },
    canUpdate.value && { label: 'Note', icon: 'pi pi-pencil', command: () => (tab.value = 'notes') },
    canUpdate.value && { label: 'Document', icon: 'pi pi-paperclip', command: () => (tab.value = 'documents') },
    canUpdate.value && { label: 'Lien', icon: 'pi pi-link', command: () => (tab.value = 'links') },
  ].filter(Boolean) as MenuItem[],
)
const photo = ref<InstanceType<typeof RecordPhoto> | null>(null)

/** Sous-projet → projet principal (ses documents repassent au nom de l'entreprise). */
function detachFromParent(): void {
  const p = project.value
  if (!p?.parent) return
  confirm.require({
    header: 'Redevenir un projet principal',
    message: `« ${p.name} » ne sera plus un sous-projet de « ${p.parent.name} » ; ses documents seront au nom de l'entreprise.`,
    acceptLabel: 'Confirmer',
    rejectLabel: 'Annuler',
    accept: async () => {
      try {
        await api.projects.update(p.id, { parent_id: null, client_branding: false })
        await load()
      } catch (e) {
        toast.add({ severity: 'error', summary: 'Modification impossible', detail: apiErrorMessage(e), life: 5000 })
      }
    },
  })
}
const moreItems = computed<MenuItem[]>(() =>
  [
    canUpdate.value && { label: project.value?.photo_url ? 'Changer la photo' : 'Ajouter une photo', icon: 'pi pi-camera', command: () => photo.value?.pick() },
    canUpdate.value && project.value?.photo_url && { label: 'Retirer la photo', icon: 'pi pi-times', command: () => photo.value?.clear() },
    canUpdate.value && project.value?.photo_url && { label: project.value.logo_url ? 'Changer le logo' : 'Ajouter un logo', icon: 'pi pi-image', command: () => logoInput.value?.click() },
    canUpdate.value && !project.value?.parent_id && !project.value?.children_count && { label: 'Basculer en sous-projet…', icon: 'pi pi-arrow-down-right', command: () => (editOpen.value = true) },
    canUpdate.value && project.value?.parent_id && { label: 'Redevenir un projet principal', icon: 'pi pi-arrow-up-left', command: detachFromParent },
    canUpdate.value && { separator: true },
    { label: 'Discussion du projet', icon: 'pi pi-comments', command: () => router.push({ name: 'messages', query: { project: project.value!.id } }) },
    { label: 'Résumé PDF', icon: 'pi pi-file-pdf', command: openSummary },
    canDelete.value && { separator: true },
    canDelete.value && { label: 'Supprimer le projet', icon: 'pi pi-trash', class: 'danger-item', command: remove },
  ].filter(Boolean) as MenuItem[],
)
const map = computed(() =>
  project.value ? mapsUrl(project.value.latitude, project.value.longitude, project.value.address) : null,
)

async function load(): Promise<void> {
  loading.value = true
  notFound.value = false
  try {
    project.value = await api.projects.get(Number(props.id))
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 403)) notFound.value = true
    else toast.add({ severity: 'error', summary: 'Chargement impossible', detail: (e as Error).message, life: 5000 })
  } finally {
    loading.value = false
  }
}

watch(() => props.id, load, { immediate: true })

async function toggleFavorite(): Promise<void> {
  if (!project.value) return
  try {
    const updated = await api.projects.update(project.value.id, { is_favorite: !project.value.is_favorite })
    project.value = { ...project.value, is_favorite: updated.is_favorite }
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Modification impossible', detail: (e as Error).message, life: 5000 })
  }
}

/** Photo principale du chantier : la réponse ne porte pas notes, liens ni documents, on ne garde que l'URL. */
function setPhoto(url: string | null): void {
  if (project.value) project.value = { ...project.value, photo_url: url }
}

async function onLogoPicked(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !project.value) return
  const error = logoError(file)
  if (error) {
    toast.add({ severity: 'warn', summary: 'Logo refusé', detail: error, life: 5000 })
    return
  }
  logoBusy.value = true
  try {
    const updated = await api.projects.uploadLogo(project.value.id, file, file.name)
    project.value = { ...project.value, logo_url: updated.logo_url }
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Envoi du logo impossible', detail: (e as Error).message, life: 5000 })
  } finally {
    logoBusy.value = false
  }
}

function remove(): void {
  const p = project.value
  if (!p) return
  confirm.require({
    header: 'Supprimer le projet',
    message: `Mettre « ${p.name} » à la corbeille ?`,
    icon: 'pi pi-exclamation-triangle',
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: async () => {
      try {
        await api.projects.remove(p.id)
        toast.add({ severity: 'success', summary: 'Projet supprimé', detail: p.name, life: 3000 })
        void router.push({ name: 'projects' })
      } catch (e) {
        toast.add({ severity: 'error', summary: 'Suppression impossible', detail: (e as Error).message, life: 5000 })
      }
    },
  })
}

function onCount(kind: 'notes' | 'links' | 'documents', count: number): void {
  if (project.value) project.value = { ...project.value, [`${kind}_count`]: count }
}

// Recherche dans les onglets
const search = reactive({ quotes: '', tasks: '', journals: '' })
const shownQuotes = computed(() => searchOnly(quotes.value, search.quotes, (q) => [q.number, q.title, q.status.label]))
const shownTasks = computed(() => searchOnly(tasks.value, search.tasks, (t) => [t.title, t.status.label, ...(t.assignees ?? []).map((a) => a.full_name)]))
const shownJournals = computed(() => searchOnly(journals.value, search.journals, (j) => [j.title, j.type.label, j.summary, j.date]))
</script>

<template>
  <div class="page">
    <div v-if="loading && !project" class="center"><ProgressSpinner /></div>

    <div v-else-if="notFound" class="center">
      <p>Ce projet n'existe pas, a été supprimé, ou ne fait pas partie de vos projets.</p>
      <RouterLink :to="{ name: 'projects' }">Retour aux projets</RouterLink>
    </div>

    <template v-else-if="project">
      <section class="record-hero project-hero">
        <div class="ph-top">
          <!-- Photo du chantier (ou logo / initiales) -->
          <div class="ph-media">
            <RecordPhoto
              v-if="project.photo_url || canUpdate"
              ref="photo"
              hide-empty
              :url="project.photo_url"
              :alt="`Photo du projet ${project.name}`"
              icon="pi pi-camera"
              :can-edit="canUpdate"
              size="150px"
              :upload="async (f) => setPhoto((await api.photos.upload('projects', project!.id, f, f.name)).photo_url)"
              :remove="async () => setPhoto((await api.photos.remove('projects', project!.id)).photo_url)"
            />
            <!-- Sans photo : illustration de chantier et logo ; un clic propose d'ajouter la photo -->
            <button
              v-if="!project.photo_url"
              type="button"
              class="ph-placeholder"
              :disabled="!canUpdate"
              :title="canUpdate ? 'Ajouter une photo du chantier' : undefined"
              @click="photo?.pick()"
            >
              <img :src="siteIllustration" alt="" loading="lazy" />
              <span class="ph-logo"><ClientLogo :name="project.name" :url="project.logo_url" :size="40" /></span>
              <span v-if="canUpdate" class="ph-add"><i class="pi pi-camera" aria-hidden="true" /> Ajouter une photo</span>
            </button>
            <input ref="logoInput" type="file" :accept="LOGO_TYPES.join(',')" hidden @change="onLogoPicked" />
          </div>

          <div class="ph-main">
            <div class="ph-tags">
              <Tag :value="project.status.label" :severity="projectStatusSeverity(project.status.value)" />
              <Button
                v-if="canUpdate"
                :icon="project.is_favorite ? 'pi pi-star-fill' : 'pi pi-star'"
                :aria-label="project.is_favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'"
                :title="project.is_favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'"
                severity="secondary"
                text
                rounded
                size="small"
                class="fav"
                @click="toggleFavorite"
              />
              <ClientVisibilityButton v-if="canUpdate && project.client_id" type="projects" :id="project.id" :visible="project.client_visible" @changed="project.client_visible = $event" />
            </div>
            <h1>{{ project.name }}</h1>
            <div class="facts">
              <RouterLink v-if="project.parent" :to="{ name: 'project', params: { id: project.parent.id } }" title="Projet parent"><i class="pi pi-sitemap" aria-hidden="true" /> Sous-projet de {{ project.parent.name }}</RouterLink>
              <span v-if="project.parent && project.client_branding" class="branding" title="Ses documents portent le client du projet parent à la place de l'entreprise">
                <i class="pi pi-id-card" aria-hidden="true" /> Documents au nom de {{ project.parent.client?.name ?? 'client du parent' }}
              </span>
              <RouterLink v-if="project.client" :to="{ name: 'client', params: { id: project.client.id } }" title="Client"><i class="pi pi-building" aria-hidden="true" /> {{ project.client.name }}</RouterLink>
              <span v-if="project.manager" title="Chef de projet"><i class="pi pi-user" aria-hidden="true" /> {{ project.manager.full_name }}</span>
              <span v-if="project.address" title="Adresse du chantier"><i class="pi pi-map-marker" aria-hidden="true" /> {{ project.address }}</span>
              <a v-if="map" :href="map" target="_blank" rel="noopener noreferrer"><i class="pi pi-directions" aria-hidden="true" /> Carte</a>
              <span v-if="periodLabel(project.start_date, project.end_date)" title="Période"><i class="pi pi-calendar" aria-hidden="true" /> {{ periodLabel(project.start_date, project.end_date) }}</span>
              <span v-if="!project.manager && !project.address && !periodLabel(project.start_date, project.end_date)" class="muted">
                Ni chef de projet, ni période, ni adresse<template v-if="canUpdate"> — <a href="#" @click.prevent="editOpen = true">compléter</a></template>
              </span>
            </div>
            <div v-if="project.children?.length" class="children">
              <span class="muted"><i class="pi pi-sitemap" aria-hidden="true" /> Sous-projets :</span>
              <RouterLink v-for="c in project.children" :key="c.id" :to="{ name: 'project', params: { id: c.id } }">
                {{ c.name }}<i v-if="c.client_branding" class="pi pi-id-card" title="Documents au nom du client" />
              </RouterLink>
            </div>
            <div class="actions">
              <Button v-if="canUpdate" label="Modifier" icon="pi pi-pencil" severity="secondary" outlined size="small" @click="editOpen = true" />
              <template v-if="createItems.length">
                <Button label="Nouveau" icon="pi pi-plus" size="small" aria-haspopup="true" aria-controls="project-create-menu" @click="(e) => createMenu?.toggle(e)" />
                <Menu id="project-create-menu" ref="createMenu" :model="createItems" popup />
              </template>
              <Button icon="pi pi-ellipsis-v" severity="secondary" text rounded aria-label="Autres actions" title="Autres actions" aria-haspopup="true" aria-controls="project-more-menu" @click="(e) => moreMenu?.toggle(e)" />
              <Menu id="project-more-menu" ref="moreMenu" :model="moreItems" popup />
            </div>
          </div>

          <ProgressRing v-if="canSeeSite" :value="site?.progress ?? 0" label="Avancement" :size="104" class="ph-ring" />
        </div>
      <div v-if="project.description" class="description" :class="{ clamped: longDescription && !descriptionOpen }">
        <MarkdownView :text="project.description" />
      </div>
      <Button
        v-if="project.description && longDescription"
        :label="descriptionOpen ? 'Réduire' : 'Voir tout le résumé'"
        :icon="descriptionOpen ? 'pi pi-chevron-up' : 'pi pi-chevron-down'"
        text
        size="small"
        class="more"
        @click="descriptionOpen = !descriptionOpen"
      />
      </section>

      <Tabs v-model:value="tab">
        <TabList>
          <Tab value="overview"><i class="pi pi-th-large tab-ico" aria-hidden="true" /> Résumé</Tab>
          <Tab v-if="canSeeQuotes" value="quotes">Devis <Badge v-if="quotes.length" :value="quotes.length" severity="secondary" /></Tab>
          <Tab v-if="canSeeTasks" value="tasks">Tâches <Badge v-if="tasks.length" :value="tasks.length" severity="secondary" /></Tab>
          <Tab v-if="canSeeJournals" value="journals">Journaux <Badge v-if="journals.length" :value="journals.length" severity="secondary" /></Tab>
          <Tab v-if="canSeeSite" value="site">Chantier <Badge v-if="site" :value="`${site.progress} %`" severity="secondary" /></Tab>
          <Tab v-if="canSeeSite" value="reception">PV de réception <Badge v-if="site?.reception_reports_count" :value="site.reception_reports_count" severity="secondary" /></Tab>
          <Tab v-if="auth.can('badges.view')" value="badges">Badges <Badge v-if="badgesCount" :value="badgesCount" severity="secondary" /></Tab>
          <Tab value="notes">Notes <Badge v-if="project.notes_count" :value="project.notes_count" severity="secondary" /></Tab>
          <Tab value="documents">
            Documents <Badge v-if="project.documents_count" :value="project.documents_count" severity="secondary" />
          </Tab>
          <Tab value="links">Liens <Badge v-if="project.links_count" :value="project.links_count" severity="secondary" /></Tab>
          <Tab value="contacts">Contacts <Badge v-if="contactsCount" :value="contactsCount" severity="secondary" /></Tab>
          <Tab value="comments">Commentaires <span v-if="commentsCount" class="count">{{ commentsCount }}</span></Tab>
        </TabList>
        <TabPanels>
          <TabPanel value="overview">
            <ProjectOverview
              :project="project"
              :site="site"
              :tasks="tasks"
              :journals="journals"
              :quotes="quotes"
              :can-see-site="canSeeSite"
              :can-see-tasks="canSeeTasks"
              :can-see-journals="canSeeJournals"
              @go="(t) => (tab = t)"
            />
          </TabPanel>
          <TabPanel value="comments"><CommentsPanel type="projects" :id="project.id" @changed="commentsCount = $event" /></TabPanel>
          <TabPanel value="contacts">
            <RecordContactsPanel type="projects" :id="project.id" :client-id="project.client_id" :can-edit="canUpdate" @changed="contactsCount = $event" />
          </TabPanel>
          <TabPanel v-for="kind in (['notes', 'links', 'documents'] as const)" :key="kind" :value="kind">
            <AttachmentsPanel
              :kind="kind"
              type="projects"
              :id="project.id"
              :can-add="canUpdate"
              :can-manage="canDelete"
              @changed="onCount(kind, $event)"
            />
          </TabPanel>
          <TabPanel v-if="canSeeQuotes" value="quotes">
            <div class="tab-actions">
              <IconField>
                <InputIcon class="pi pi-search" />
                <InputText v-model="search.quotes" placeholder="Numéro, objet…" aria-label="Numéro, objet…" />
              </IconField>
              <span class="grow" />
              <Button v-if="auth.can('quotes.create')" label="Nouveau devis" icon="pi pi-plus" size="small" @click="quoteDialog = true" />
            </div>
            <QuoteTable :quotes="shownQuotes" :currency="settings.currency()" :show-prices="auth.can('prices.view')" hide-client />
          </TabPanel>
          <TabPanel v-if="canSeeTasks" value="tasks">
            <div class="tab-actions">
              <IconField>
                <InputIcon class="pi pi-search" />
                <InputText v-model="search.tasks" placeholder="Rechercher une tâche…" aria-label="Rechercher une tâche…" />
              </IconField>
              <span class="grow" />
              <Button v-if="auth.can('tasks.create')" label="Nouvelle tâche" icon="pi pi-plus" size="small" @click="taskDialog = true" />
            </div>
            <TaskTable :tasks="shownTasks" hide-project />
          </TabPanel>
          <TabPanel v-if="canSeeSite" value="site">
            <ProjectTechniciansBlock :project-id="project.id" :can-edit="canUpdate" />
            <SitePanel :project-id="project.id" @loaded="site = $event" />
          </TabPanel>
          <TabPanel v-if="canSeeSite" value="reception"><ReceptionReportsPanel :project-id="project.id" :site="site" /></TabPanel>
          <TabPanel v-if="auth.can('badges.view')" value="badges"><BadgesPanel :project-id="project.id" :client-id="project.client_id" @count="badgesCount = $event" /></TabPanel>
          <TabPanel v-if="canSeeJournals" value="journals">
            <div class="tab-actions">
              <IconField>
                <InputIcon class="pi pi-search" />
                <InputText v-model="search.journals" placeholder="Rechercher un journal…" aria-label="Rechercher un journal…" />
              </IconField>
              <span class="grow" />
              <Button v-if="auth.can('journals.create')" label="Nouveau journal" icon="pi pi-plus" size="small" @click="journalDialog = true" />
            </div>
            <JournalTable :journals="shownJournals" hide-project :client-visibility="!!project.client_id" />
          </TabPanel>
        </TabPanels>
      </Tabs>

      <ProjectFormDialog v-model:visible="editOpen" :project="project" @saved="load" />
      <ProjectFormDialog v-model:visible="subOpen" :project="null" :parent-id="project.id" @saved="(p) => router.push({ name: 'project', params: { id: p.id } })" />
      <QuoteCreateDialog v-model:visible="quoteDialog" :project-id="project.id" @created="(q) => router.push({ name: 'quote', params: { id: q.id } })" />
      <TaskDialog v-model:visible="taskDialog" :project-id="project.id" @saved="(t) => router.push({ name: 'task', params: { id: t.id } })" />
      <JournalCreateDialog v-model:visible="journalDialog" :project-id="project.id" @created="(j) => router.push({ name: 'journal', params: { id: j.id } })" />
    </template>
  </div>
</template>

<style scoped>
.center {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  padding: 3rem 0;
}

.back {
  color: var(--p-text-muted-color);
  text-decoration: none;
  font-size: 0.9rem;
}

.title {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.title h1 {
  margin: 0;
}

.logo-button {
  border: none;
  background: none;
  padding: 0;
  cursor: pointer;
}

.logo-button:disabled {
  cursor: default;
}

.actions {
  display: flex;
  gap: 0.5rem;
}

.facts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1.25rem;
  margin: 0.25rem 0 0.5rem;
  font-size: 0.95rem;
}

.facts > * {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}

.facts i {
  color: var(--p-text-muted-color);
}

.children {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.9rem;
  margin: 0 0 0.5rem;
  font-size: 0.9rem;
}

.children a {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}

.branding {
  color: var(--p-primary-color);
}

.description {
  max-width: 900px;
  color: var(--p-text-color);
}

.description.clamped {
  max-height: 6.5em;
  overflow: hidden;
  mask-image: linear-gradient(to bottom, #000 60%, transparent);
}

.more {
  padding-left: 0;
  margin-bottom: 0.5rem;
}

.details {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 1rem 2rem;
  margin: 0;
}

.details .full {
  grid-column: 1 / -1;
}

dt {
  font-size: 0.85rem;
  color: var(--p-text-muted-color);
  margin-bottom: 0.25rem;
}

dd {
  margin: 0;
}

.pre {
  white-space: pre-line;
}

.map {
  display: block;
  margin-top: 0.25rem;
  font-size: 0.9rem;
}

.tab-actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-bottom: 0.75rem;
}

.tab-actions .grow {
  flex: 1;
}

.soon {
  font-size: 0.85rem;
  margin: 0;
}

.count {
  margin-left: 0.375rem;
  padding: 0 0.4rem;
  border-radius: 999px;
  background: var(--p-content-hover-background);
  font-size: 0.75rem;
}

/* En-tête du projet (maquette TYTO) : photo à gauche, identité au centre, avancement à droite */
.project-hero {
  padding: 1rem;
}

.ph-top {
  display: flex;
  align-items: center;
  gap: 1.25rem;
}

.ph-media {
  flex-shrink: 0;
}

.ph-placeholder {
  position: relative;
  display: block;
  width: 220px;
  height: 150px;
  padding: 0;
  border: none;
  border-radius: 14px;
  overflow: hidden;
  background: color-mix(in srgb, var(--p-primary-color) 10%, var(--p-content-background));
  cursor: pointer;
}

.ph-placeholder:disabled {
  cursor: default;
}

.ph-placeholder img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.ph-logo {
  position: absolute;
  left: 0.5rem;
  bottom: 0.5rem;
  padding: 3px;
  border-radius: 12px;
  background: var(--p-content-background);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
}

.ph-add {
  position: absolute;
  right: 0.5rem;
  bottom: 0.5rem;
  display: none;
  align-items: center;
  gap: 0.35rem;
  padding: 0.25rem 0.6rem;
  border-radius: 999px;
  background: rgba(13, 63, 42, 0.8);
  color: #fff;
  font-size: 0.78rem;
  font-weight: 600;
}

.ph-placeholder:hover .ph-add,
.ph-placeholder:focus-visible .ph-add {
  display: inline-flex;
}

.ph-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.ph-tags {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.ph-main h1 {
  margin: 0;
  font-size: 1.55rem;
  line-height: 1.2;
}

.ph-main .facts {
  margin: 0.1rem 0 0.35rem;
}

.ph-ring {
  flex-shrink: 0;
  margin-left: auto;
}

.tab-ico {
  font-size: 0.85rem;
  margin-right: 0.15rem;
}

@media (max-width: 900px) {
  .ph-top {
    flex-wrap: wrap;
  }

  .ph-placeholder {
    width: 100%;
    height: 140px;
  }

  .ph-ring {
    margin-left: 0;
  }
}

@media (max-width: 640px) {
  .ph-media,
  .ph-main {
    flex: 1 1 100%;
  }

  .ph-placeholder {
    height: 150px;
  }

  .ph-main h1 {
    font-size: 1.3rem;
  }
}
</style>
