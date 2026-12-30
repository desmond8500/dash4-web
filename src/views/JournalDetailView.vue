<script setup lang="ts">
import ClientVisibilityButton from '@/components/portal/ClientVisibilityButton.vue'
import { openFile } from '@/utils/files'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Card from 'primevue/card'
import InputText from 'primevue/inputtext'
import MarkdownEditor from '@/components/MarkdownEditor.vue'
import Select from 'primevue/select'
import DatePicker from 'primevue/datepicker'
import Tabs from 'primevue/tabs'
import TabList from 'primevue/tablist'
import Tab from 'primevue/tab'
import TabPanels from 'primevue/tabpanels'
import TabPanel from 'primevue/tabpanel'
import ProgressSpinner from 'primevue/progressspinner'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import { ApiError, JOURNAL_TYPES } from '@dash4/shared'
import type { Assignee, Contact, Document, Journal, JournalParticipantPayload, JournalPayload, JournalType } from '@dash4/shared'
import { api } from '@/services/api'
import AttachmentsPanel from '@/components/AttachmentsPanel.vue'
import CommentsPanel from '@/components/CommentsPanel.vue'
import SectionPhotos from '@/components/journals/SectionPhotos.vue'
import JournalEmailDialog from '@/components/journals/JournalEmailDialog.vue'
import { formatDateTime } from '@/utils/clientRequests'
import { formatDate, fromApiDate, toApiDate } from '@/utils/projects'
import { fromApiDateTime, toApiDateTime } from '@/utils/tasks'
import PrintButton from '@/components/printing/PrintButton.vue'

/** Journal d'intervention : en-tête, résumé, sections, intervenants, photos, PDF. */
const props = defineProps<{ id: string }>()
const toast = useToast()
const confirm = useConfirm()
const router = useRouter()

const journal = ref<Journal | null>(null)
const commentsCount = ref(0)
const loading = ref(true)
const busy = ref(false)
const tab = ref(useRoute().query.onglet === 'commentaires' ? 'comments' : 'documents')
const people = ref<Assignee[]>([])
const contacts = ref<Contact[]>([])
const header = ref({ title: '', type: 'intervention' as JournalType, date: null as Date | null, starts: null as Date | null, ends: null as Date | null, summary: '' })
const sections = ref<Array<{ id?: number; title: string; body: string; photos: Document[] }>>([])
const emailOpen = ref(false)
const newPerson = ref<number | null>(null)
const newContact = ref<number | null>(null)
const newName = ref('')
const editable = computed(() => !!journal.value?.can.update)
const mapUrl = computed(() => (journal.value?.latitude != null ? `https://www.google.com/maps/search/?api=1&query=${journal.value.latitude},${journal.value.longitude}` : null))

const errorDetail = (e: unknown) => (e instanceof ApiError ? (Object.values(e.errors)[0]?.[0] ?? e.message) : (e as Error).message)

function set(j: Journal): void {
  journal.value = j
  header.value = { title: j.title, type: j.type.value, date: fromApiDate(j.date), starts: fromApiDateTime(j.starts_at), ends: fromApiDateTime(j.ends_at), summary: j.summary ?? '' }
  sections.value = (j.sections ?? []).map((s) => ({ id: s.id, title: s.title, body: s.body ?? '', photos: s.photos ?? [] }))
}

async function load(): Promise<void> {
  loading.value = true
  try {
    set(await api.journals.get(Number(props.id)))
    if (editable.value) {
      people.value = await api.assignees.list().catch(() => [])
      if (journal.value?.client_id) contacts.value = (await api.contacts.list({ client_id: journal.value.client_id, per_page: 100 }).catch(() => ({ data: [] as Contact[] }))).data
    }
  } catch {
    journal.value = null
  } finally {
    loading.value = false
  }
}
watch(() => props.id, load, { immediate: true })

async function save(payload: Omit<JournalPayload, 'client_uuid'>): Promise<void> {
  if (!journal.value) return
  busy.value = true
  try {
    set(await api.journals.update(journal.value.id, payload))
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Modification impossible', detail: errorDetail(e), life: 5000 })
  } finally {
    busy.value = false
  }
}
function saveHeader(field: 'title' | 'type' | 'date' | 'times' | 'summary'): void {
  const h = header.value
  if (field === 'title' && !h.title.trim()) return
  const payload: Omit<JournalPayload, 'client_uuid'> =
    field === 'date' ? { date: toApiDate(h.date) ?? undefined }
    : field === 'times' ? { starts_at: toApiDateTime(h.starts), ends_at: toApiDateTime(h.ends) }
    : field === 'summary' ? { summary: h.summary.trim() || null }
    : field === 'type' ? { type: h.type }
    : { title: h.title.trim() }
  void save(payload)
}
// Chaque section garde son id : ses photos restent attachées
const saveSections = () => save({ sections: sections.value.filter((s) => s.title.trim()).map((s) => ({ id: s.id, title: s.title.trim(), body: s.body.trim() || null })) })
function addSection(): void {
  sections.value.push({ title: 'Nouvelle section', body: '', photos: [] })
  void saveSections()
}
function removeSection(i: number): void {
  const s = sections.value[i]
  const drop = () => {
    sections.value.splice(i, 1)
    void saveSections()
  }
  if (!s?.photos.length) return drop()
  confirm.require({
    header: 'Supprimer la section',
    message: `Supprimer « ${s.title} » et ses ${s.photos.length} photo(s) ?`,
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: drop,
  })
}
// Fichiers gardés à l'envoi d'un e-mail : l'onglet Documents se recharge
const documentsKey = ref(0)

function onSent(j: Journal): void {
  set(j)
  documentsKey.value++
  tab.value = 'emails'
  toast.add({ severity: 'success', summary: 'Rapport envoyé', detail: j.emails?.[0]?.to.join(', '), life: 4000 })
}
function moveSection(i: number, step: -1 | 1): void {
  const j = i + step
  if (j < 0 || j >= sections.value.length) return
  const [s] = sections.value.splice(i, 1)
  sections.value.splice(j, 0, s!)
  void saveSections()
}

// Intervenants
const currentParticipants = (): JournalParticipantPayload[] =>
  (journal.value?.participants ?? []).map((p) => ({ user_id: p.user_id, contact_id: p.contact_id, name: p.kind === 'other' ? p.name : null, role: p.role }))
function addParticipant(p: JournalParticipantPayload): void {
  void save({ participants: [...currentParticipants(), p] })
  newPerson.value = null
  newContact.value = null
  newName.value = ''
}
const removeParticipant = (id: number) =>
  save({ participants: (journal.value?.participants ?? []).filter((p) => p.id !== id).map((p) => ({ user_id: p.user_id, contact_id: p.contact_id, name: p.kind === 'other' ? p.name : null, role: p.role })) })

async function openPdf(): Promise<void> {
  busy.value = true
  try {
    openFile(await api.journals.pdf(journal.value!.id))
  } catch (e) {
    toast.add({ severity: 'error', summary: 'PDF impossible', detail: errorDetail(e), life: 5000 })
  } finally {
    busy.value = false
  }
}
function remove(): void {
  confirm.require({
    header: 'Supprimer le journal',
    message: `Supprimer « ${journal.value?.title} » ?`,
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: async () => {
      await api.journals.remove(journal.value!.id)
      void router.push({ name: 'journals' })
    },
  })
}
</script>

<template>
  <div class="page">
    <div v-if="loading && !journal" class="center"><ProgressSpinner /></div>
    <div v-else-if="!journal" class="center">
      <p>Ce journal n'existe pas, a été supprimé, ou ne vous concerne pas.</p>
      <RouterLink :to="{ name: 'journals' }">Retour aux journaux</RouterLink>
    </div>

    <template v-else>
      <section class="record-hero">
      <div class="page-header">
        <h1>{{ journal.title }}</h1>
        <div class="actions">
          <Button label="Rapport PDF" icon="pi pi-file-pdf" severity="secondary" :loading="busy" @click="openPdf" />
          <PrintButton :load="() => api.journals.pdf(journal!.id)" :file-name="`${journal.title}.pdf`" />
          <ClientVisibilityButton v-if="journal.can.update && journal.project_id" type="journals" :id="journal.id" :visible="journal.client_visible" @changed="journal.client_visible = $event" />
          <Button v-if="journal.can.update" label="Envoyer par e-mail" icon="pi pi-envelope" @click="emailOpen = true" />
          <Button v-if="journal.can.delete" icon="pi pi-trash" severity="danger" outlined aria-label="Supprimer" @click="remove" />
        </div>
      </div>
      </section>

      <div class="layout">
        <div class="main">
          <Card>
            <template #content>
              <div class="form-grid">
                <div class="form-field form-field--full"><label for="j-title">Titre</label><InputText id="j-title" v-model="header.title" :disabled="!editable" @change="saveHeader('title')" /></div>
                <div class="form-field"><label for="j-type">Type</label><Select id="j-type" v-model="header.type" :options="JOURNAL_TYPES" option-label="label" option-value="value" :disabled="!editable" @change="saveHeader('type')" /></div>
                <div class="form-field"><label for="j-date">Date</label><DatePicker v-model="header.date" input-id="j-date" date-format="dd/mm/yy" :disabled="!editable" @update:model-value="saveHeader('date')" /></div>
                <div class="form-field"><label for="j-starts">Début</label><DatePicker v-model="header.starts" input-id="j-starts" time-only hour-format="24" :disabled="!editable" @hide="saveHeader('times')" /></div>
                <div class="form-field"><label for="j-ends">Fin</label><DatePicker v-model="header.ends" input-id="j-ends" time-only hour-format="24" :disabled="!editable" @hide="saveHeader('times')" /></div>
                <div class="form-field form-field--full"><label for="j-summary">Résumé</label><MarkdownEditor id="j-summary" v-model="header.summary" rows="2" auto-resize :disabled="!editable" @change="saveHeader('summary')" /></div>
              </div>
            </template>
          </Card>

          <Card>
            <template #title>Sections</template>
            <template #content>
              <div v-for="(s, i) in sections" :key="s.id ?? `new-${i}`" class="section">
                <div class="section-head">
                  <InputText v-model="s.title" class="grow" :disabled="!editable" @change="saveSections" />
                  <template v-if="editable">
                    <Button icon="pi pi-arrow-up" text rounded size="small" aria-label="Monter" :disabled="i === 0" @click="moveSection(i, -1)" />
                    <Button icon="pi pi-arrow-down" text rounded size="small" aria-label="Descendre" :disabled="i === sections.length - 1" @click="moveSection(i, 1)" />
                    <Button icon="pi pi-trash" text rounded size="small" severity="danger" aria-label="Supprimer la section" @click="removeSection(i)" />
                  </template>
                </div>
                <MarkdownEditor v-model="s.body" rows="3" auto-resize fluid :disabled="!editable" placeholder="Ce qui a été fait, constaté, ce qui reste…" @change="saveSections" />
                <SectionPhotos v-if="s.id" :section-id="s.id" :photos="s.photos" :can-add="editable" :can-manage="!!journal.can.delete" />
              </div>
              <p v-if="!sections.length" class="muted">Aucune section.</p>
              <Button v-if="editable" label="Ajouter une section" icon="pi pi-plus" size="small" text @click="addSection" />
            </template>
          </Card>

          <Tabs v-model:value="tab">
            <TabList>
              <Tab value="documents">Autres photos et documents</Tab>
              <Tab value="comments">Commentaires <span v-if="commentsCount" class="count">{{ commentsCount }}</span></Tab>
              <Tab value="notes">Notes</Tab>
              <Tab value="emails">Envois <span v-if="journal.emails?.length" class="count">{{ journal.emails.length }}</span></Tab>
            </TabList>
            <TabPanels>
              <TabPanel value="comments"><CommentsPanel type="journals" :id="journal!.id" @changed="commentsCount = $event" /></TabPanel>
              <TabPanel v-for="kind in (['documents', 'notes'] as const)" :key="kind" :value="kind">
                <AttachmentsPanel :key="kind === 'documents' ? documentsKey : 0" :kind="kind" type="journals" :id="journal!.id" :can-add="journal!.can.update" :can-manage="journal!.can.delete" />
              </TabPanel>
              <TabPanel value="emails">
                <table v-if="journal!.emails?.length" class="list">
                  <thead><tr><th>Date</th><th>Destinataires</th><th>Objet</th><th>Par</th></tr></thead>
                  <tbody>
                    <tr v-for="m in journal!.emails" :key="m.id">
                      <td>{{ formatDateTime(m.sent_at) }}</td>
                      <td>{{ m.to.join(', ') }}<div v-if="m.cc.length" class="muted small">Copie : {{ m.cc.join(', ') }}</div></td>
                      <td>{{ m.subject }}</td>
                      <td>{{ m.sender?.full_name ?? '—' }}</td>
                    </tr>
                  </tbody>
                </table>
                <p v-else class="muted">Ce rapport n'a pas encore été envoyé par e-mail.</p>
              </TabPanel>
            </TabPanels>
          </Tabs>
        </div>

        <aside class="side">
          <Card>
            <template #title>Intervenants</template>
            <template #content>
              <ul class="participants">
                <li v-for="p in journal.participants" :key="p.id">
                  <i :class="p.kind === 'team' ? 'pi pi-user' : p.kind === 'contact' ? 'pi pi-id-card' : 'pi pi-user-plus'" class="muted" aria-hidden="true" />
                  <span class="grow">{{ p.name }}<small v-if="p.role" class="muted"> · {{ p.role }}</small></span>
                  <Button v-if="editable" icon="pi pi-times" text rounded size="small" severity="secondary" aria-label="Retirer" @click="removeParticipant(p.id)" />
                </li>
              </ul>
              <div v-if="editable" class="add-participants">
                <Select v-if="people.length" v-model="newPerson" :options="people" option-label="full_name" option-value="id" filter placeholder="Ajouter un membre de l'équipe" @change="newPerson && addParticipant({ user_id: newPerson })" />
                <Select v-if="contacts.length" v-model="newContact" :options="contacts" option-label="full_name" option-value="id" filter placeholder="Ajouter un contact du client" @change="newContact && addParticipant({ contact_id: newContact })" />
                <form class="row" @submit.prevent="newName.trim() && addParticipant({ name: newName.trim() })">
                  <InputText v-model="newName" placeholder="Autre personne" class="grow" />
                  <Button type="submit" icon="pi pi-plus" size="small" aria-label="Ajouter" :disabled="!newName.trim()" />
                </form>
              </div>
            </template>
          </Card>
          <Card>
            <template #content>
              <dl class="facts">
                <dt>Projet</dt><dd><RouterLink v-if="journal.project" :to="{ name: 'project', params: { id: journal.project.id } }">{{ journal.project.name }}</RouterLink><template v-else>—</template></dd>
                <dt>Client</dt><dd><RouterLink v-if="journal.client" :to="{ name: 'client', params: { id: journal.client.id } }">{{ journal.client.name }}</RouterLink><template v-else>—</template></dd>
                <template v-if="journal.task"><dt>Tâche</dt><dd><RouterLink :to="{ name: 'task', params: { id: journal.task.id } }">{{ journal.task.title }}</RouterLink></dd></template>
                <template v-if="mapUrl"><dt>Position</dt><dd><a :href="mapUrl" target="_blank" rel="noopener"><i class="pi pi-map-marker" aria-hidden="true" /> Voir sur la carte</a></dd></template>
                <dt>Rédigé par</dt><dd>{{ journal.creator?.full_name ?? '—' }}<div class="muted small">{{ formatDate(journal.created_at?.slice(0, 10) ?? null) }}</div></dd>
              </dl>
            </template>
          </Card>
        </aside>
      </div>
      <JournalEmailDialog v-model:visible="emailOpen" :journal="journal" @sent="onSent" />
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

.actions {
  display: flex;
  gap: 0.5rem;
}

.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 1rem;
  align-items: start;
}

@media (max-width: 1100px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

.main,
.side {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;
}

.section {
  margin-bottom: 1rem;
}

.section-head,
.row {
  display: flex;
  gap: 0.25rem;
  align-items: center;
  margin-bottom: 0.375rem;
}

.grow {
  flex: 1;
}

.participants {
  list-style: none;
  padding: 0;
  margin: 0 0 0.75rem;
}

.participants li {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.add-participants {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.facts {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.5rem 1rem;
  margin: 0;
}

.facts dt {
  color: var(--p-text-muted-color);
}

.facts dd {
  margin: 0;
}

.small {
  font-size: 0.8rem;
}

.count {
  margin-left: 0.375rem;
  padding: 0 0.4rem;
  border-radius: 999px;
  background: var(--p-content-hover-background);
  font-size: 0.75rem;
}
</style>
