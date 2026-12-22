<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ProgressBar from 'primevue/progressbar'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import type { Document, Journal, Project, Quote, Site, Task } from '@dash4/shared'
import { api } from '@/services/api'
import { documentUrl, isImageDocument, openDocuments } from '@/utils/lightbox'
import { dueLabel, periodLabel, projectStatusSeverity, upcomingTasks } from '@/utils/projects'

/**
 * Onglet « Résumé » de la fiche projet (vue 360°, style TYTO) : indicateurs, avancement par système,
 * prochaines échéances et photos du projet. Tout vient des données déjà chargées par la fiche,
 * sauf les photos (documents image du projet).
 */
const props = defineProps<{
  project: Project
  site: Site | null
  tasks: Task[]
  journals: Journal[]
  quotes: Quote[]
  canSeeSite: boolean
  canSeeTasks: boolean
  canSeeJournals: boolean
}>()
const emit = defineEmits<{ go: [tab: string] }>()

const doneTasks = computed(() => props.tasks.filter((t) => t.status.value === 'done').length)
const countedTasks = computed(() => props.tasks.filter((t) => t.status.value !== 'cancelled').length)
const upcoming = computed(() => upcomingTasks(props.tasks, 5))
const systems = computed(() => [...(props.site?.systems ?? [])].sort((a, b) => a.position - b.position))

// Photos : documents image du projet (fichiers privés téléchargés avec le jeton)
const photos = ref<Document[]>([])
const urls = ref<Record<number, string>>({})
watch(
  () => props.project.id,
  async (id) => {
    photos.value = []
    try {
      photos.value = (await api.documents.list('projects', id)).filter(isImageDocument)
    } catch {
      photos.value = []
    }
    for (const d of photos.value.slice(0, 5)) {
      void documentUrl(d)
        .then((u) => (urls.value = { ...urls.value, [d.id]: u }))
        .catch(() => undefined)
    }
  },
  { immediate: true },
)
const view = (doc: Document) => openDocuments(photos.value, doc)
</script>

<template>
  <div class="overview">
    <div class="col">
      <!-- Indicateurs du projet -->
      <section class="box">
        <h2>Indicateurs du projet</h2>
        <div class="indicators">
          <button v-if="props.canSeeSite" type="button" class="ind" @click="emit('go', 'site')">
            <i class="pi pi-chart-pie" aria-hidden="true" />
            <b>{{ props.site?.progress ?? 0 }} %</b>
            <span>Avancement</span>
          </button>
          <button v-if="props.canSeeTasks" type="button" class="ind" @click="emit('go', 'tasks')">
            <i class="pi pi-check-square" aria-hidden="true" />
            <b>{{ doneTasks }} / {{ countedTasks }}</b>
            <span>Tâches</span>
          </button>
          <button v-if="props.canSeeJournals" type="button" class="ind" @click="emit('go', 'journals')">
            <i class="pi pi-wrench" aria-hidden="true" />
            <b>{{ props.journals.length }}</b>
            <span>Interventions</span>
          </button>
          <button v-if="props.canSeeSite" type="button" class="ind" @click="emit('go', 'site')">
            <i class="pi pi-video" aria-hidden="true" />
            <b>{{ props.site?.equipment_count ?? 0 }}</b>
            <span>Équipements</span>
          </button>
          <button v-if="!props.canSeeSite" type="button" class="ind" @click="emit('go', 'quotes')">
            <i class="pi pi-file-edit" aria-hidden="true" />
            <b>{{ props.quotes.length }}</b>
            <span>Devis</span>
          </button>
        </div>
      </section>

      <!-- Sous-projets listés dans le projet parent -->
      <section v-if="props.project.children?.length" class="box">
        <h2>Sous-projets ({{ props.project.children.length }})</h2>
        <ul class="subs">
          <li v-for="c in props.project.children" :key="c.id">
            <i class="pi pi-sitemap" aria-hidden="true" />
            <div class="sub-main">
              <RouterLink :to="{ name: 'project', params: { id: c.id } }" class="sub-name">{{ c.name }}</RouterLink>
              <span class="muted small">
                {{ [c.client?.name, c.manager?.full_name, periodLabel(c.start_date, c.end_date)].filter(Boolean).join(' · ') }}
                <template v-if="c.client_branding"> · documents au nom de {{ props.project.client?.name ?? 'client' }}</template>
              </span>
            </div>
            <Tag :value="c.status.label" :severity="projectStatusSeverity(c.status.value)" />
          </li>
        </ul>
      </section>

      <!-- Prochaines échéances -->
      <section v-if="props.canSeeTasks" class="box">
        <h2>Prochaines échéances</h2>
        <ul v-if="upcoming.length" class="due">
          <li v-for="t in upcoming" :key="t.id">
            <i class="pi pi-calendar" aria-hidden="true" />
            <RouterLink :to="{ name: 'task', params: { id: t.id } }" class="due-title">{{ t.title }}</RouterLink>
            <span class="due-pill" :class="dueLabel(t.due_date!).tone">{{ dueLabel(t.due_date!).text }}</span>
          </li>
        </ul>
        <p v-else class="muted">Aucune tâche ouverte avec une échéance.</p>
      </section>
    </div>

    <!-- Avancement global : un relevé par système installé -->
    <section v-if="props.canSeeSite" class="box">
      <h2>Avancement global</h2>
      <ul v-if="systems.length" class="steps">
        <li v-for="s in systems" :key="s.id" :class="{ done: s.progress >= 100, started: s.progress > 0 && s.progress < 100 }">
          <i
            :class="s.progress >= 100 ? 'pi pi-check-circle' : s.progress > 0 ? 'pi pi-spinner-dotted' : 'pi pi-circle'"
            aria-hidden="true"
          />
          <div class="step-body">
            <div class="step-row">
              <span class="step-name">{{ s.name }}</span>
              <b>{{ s.progress }} %</b>
            </div>
            <ProgressBar :value="s.progress" :show-value="false" class="step-bar" :aria-label="`Avancement : ${s.name}`" />
          </div>
        </li>
      </ul>
      <div v-else class="empty">
        <p class="muted">Pas encore de système suivi sur ce chantier.</p>
        <Button label="Ouvrir le chantier" icon="pi pi-sitemap" size="small" outlined @click="emit('go', 'site')" />
      </div>
    </section>

    <!-- Photos du projet -->
    <section class="box photos-box">
      <h2>Photos</h2>
      <template v-if="photos.length">
        <button type="button" class="photo-main" @click="view(photos[0]!)">
          <img v-if="urls[photos[0]!.id]" :src="urls[photos[0]!.id]" :alt="photos[0]!.name" loading="lazy" />
        </button>
        <div v-if="photos.length > 1" class="photo-row">
          <button v-for="(p, i) in photos.slice(1, 5)" :key="p.id" type="button" class="photo-thumb" @click="view(p)">
            <img v-if="urls[p.id]" :src="urls[p.id]" :alt="p.name" loading="lazy" />
            <span v-if="i === 3 && photos.length > 5" class="more">+{{ photos.length - 5 }}</span>
          </button>
        </div>
      </template>
      <div v-else class="empty">
        <p class="muted">Aucune photo : ajoutez des images dans l'onglet Documents.</p>
        <Button label="Documents" icon="pi pi-images" size="small" outlined @click="emit('go', 'documents')" />
      </div>
    </section>
  </div>
</template>

<style scoped>
.overview {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 0.9fr);
  gap: 1rem;
  align-items: start;
}

.col {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.subs {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.subs li {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.sub-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.sub-name {
  font-weight: 600;
}

.box {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1rem 1.15rem;
  border-radius: 16px;
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
}

.box h2 {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
}

.indicators {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(72px, 1fr));
  gap: 0.45rem;
}

.ind {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2rem;
  padding: 0.7rem 0.25rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 12px;
  background: color-mix(in srgb, var(--p-primary-color) 4%, var(--p-content-background));
  color: var(--p-text-color);
  font: inherit;
  cursor: pointer;
}

.ind:hover {
  border-color: var(--p-primary-color);
}

.ind:focus-visible {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 2px;
}

.ind i {
  font-size: 1.25rem;
  color: var(--p-primary-color);
}

.ind b {
  font-size: 1.25rem;
  font-weight: 800;
}

.ind span {
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
}

.due {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}

.due li {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.55rem 0;
  border-bottom: 1px solid var(--p-content-border-color);
}

.due li:last-child {
  border-bottom: none;
}

.due i {
  color: var(--p-text-muted-color);
}

.due-title {
  flex: 1;
  min-width: 0;
  color: var(--p-text-color);
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.due-title:hover {
  text-decoration: underline;
}

.due-pill {
  flex-shrink: 0;
  padding: 0.1rem 0.55rem;
  border-radius: 999px;
  background: var(--p-content-hover-background);
  font-size: 0.78rem;
  font-weight: 700;
}

.due-pill.late {
  background: color-mix(in srgb, var(--p-red-500) 15%, transparent);
  color: var(--danger-text);
}

.due-pill.soon {
  background: color-mix(in srgb, var(--tyto-gold) 22%, transparent);
  color: var(--tyto-gold-text);
}

:root.app-dark .due-pill.late {
  color: var(--danger-text);
}

.steps {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.steps li {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
}

.steps li > i {
  margin-top: 0.1rem;
  font-size: 1.3rem;
  color: var(--p-text-muted-color);
}

.steps li.done > i {
  color: var(--p-primary-color);
}

.steps li.started > i {
  color: var(--p-primary-color);
}

.step-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.step-row {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
}

.step-name {
  font-weight: 600;
}

.steps li.done .step-row b {
  color: var(--p-primary-color);
}

.step-bar {
  height: 0.45rem;
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
}

.empty p {
  margin: 0;
}

.photo-main,
.photo-thumb {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  border: none;
  border-radius: 12px;
  overflow: hidden;
  background: var(--p-content-hover-background);
  cursor: zoom-in;
}

.photo-main {
  aspect-ratio: 4 / 3;
}

.photo-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.4rem;
}

.photo-thumb {
  aspect-ratio: 1;
  border-radius: 8px;
}

.photo-main img,
.photo-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.more {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(13, 63, 42, 0.65);
  color: #fff;
  font-weight: 800;
  font-size: 1.1rem;
}

@media (max-width: 1250px) {
  .overview {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }

  .photos-box {
    grid-column: 1 / -1;
  }

  .photo-main {
    aspect-ratio: 16 / 7;
  }
}

@media (max-width: 760px) {
  .overview {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 640px) {
  .box {
    padding: 0.85rem;
  }

  .indicators {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
