<script setup lang="ts">
import PageHero from '@/components/PageHero.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import ToggleSwitch from 'primevue/toggleswitch'
import { useToast } from 'primevue/usetoast'
import { ApiError } from '@dash4/shared'
import type { Journal, Task, TaskPayload, UserRef } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import TaskDialog from '@/components/tasks/TaskDialog.vue'
import { initials, isoDate, isoWeekNumber, moveToDay, planningRows, planningStats, tasksOfDay, timeRange, weekDays } from '@/utils/tasks'

/**
 * Planning de la semaine : une ligne par personne, une colonne par jour. Glisser une tâche vers
 * un autre jour la déplace (même heure, même durée) ; vers une autre personne, la réaffecte.
 * Les tâches non planifiées se glissent sur le planning.
 */
const auth = useAuthStore()
const toast = useToast()
const router = useRouter()

const anchor = ref(new Date())
const days = computed(() => weekDays(anchor.value))
const today = isoDate(new Date())
const scheduled = ref<Task[]>([])
const unscheduled = ref<Task[]>([])
const onlyMine = ref(!auth.can('tasks.view'))
const loading = ref(false)
const journals = ref<Journal[]>([])
const journalPeople = computed<UserRef[]>(() => {
  const map = new Map<number, UserRef>()
  for (const j of journals.value) for (const p of j.participants ?? []) if (p.user_id) map.set(p.user_id, { id: p.user_id, full_name: p.name } as UserRef)
  return [...map.values()]
})
const rows = computed(() => planningRows(scheduled.value, journalPeople.value))
/** Journaux du jour pour une ligne (personne qui est intervenue, ou aucune). */
const journalsFor = (day: string, personId: number | null) =>
  journals.value.filter(
    (j) => j.date === day && (personId ? (j.participants ?? []).some((p) => p.user_id === personId) : !(j.participants ?? []).some((p) => p.user_id)),
  )
const dayDate = (d: string) => new Date(`${d}T00:00:00`)
const weekdayLabel = (d: string) => dayDate(d).toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')
const dayNumber = (d: string) => dayDate(d).getDate()
const weekLabel = computed(() => {
  const first = dayDate(days.value[0] ?? today)
  const last = dayDate(days.value[6] ?? today)
  const sameMonth = first.getMonth() === last.getMonth()
  return `${first.toLocaleDateString('fr-FR', sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'short' })} – ${last.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`
})
const weekNumber = computed(() => isoWeekNumber(dayDate(days.value[0] ?? today)))
const isCurrentWeek = computed(() => days.value.includes(today))
const stats = computed(() => planningStats(scheduled.value))
/** Nombre de tâches par jour (en-têtes de colonnes). */
const dayCount = (d: string) => tasksOfDay(scheduled.value, d).length
/** Cases du planning : tâches de la ligne pour le jour, par heure de début. */
const cellTasks = (tasks: Task[], d: string) => tasksOfDay(tasks, d)
const weekTaskCount = (tasks: Task[]) => new Set(tasks.map((t) => t.id)).size

// Filtre des tâches non planifiées
const unscheduledQuery = ref('')
const filteredUnscheduled = computed(() => {
  const q = unscheduledQuery.value.trim().toLowerCase()
  if (!q) return unscheduled.value
  return unscheduled.value.filter((t) =>
    [t.title, clientName(t), t.project?.name, ...(t.assignees ?? []).map((a) => a.full_name)].some((v) => v?.toLowerCase().includes(q)),
  )
})

const errorDetail = (e: unknown) => (e instanceof ApiError ? (Object.values(e.errors)[0]?.[0] ?? e.message) : (e as Error).message)

async function load(): Promise<void> {
  loading.value = true
  const mine = onlyMine.value ? { assigned_to: 'me' as const } : {}
  try {
    const [week, todo] = await Promise.all([
      api.tasks.list({ from: days.value[0], to: days.value[6], status: 'todo,in_progress,blocked,done', per_page: 200, ...mine }),
      api.tasks.list({ unscheduled: true, open: true, per_page: 100, ...mine }),
    ])
    scheduled.value = week.data
    unscheduled.value = todo.data
    journals.value = auth.canAny(['journals.view', 'journals.view.own'])
      ? (await api.journals.list({ from: days.value[0], to: days.value[6], per_page: 200, ...(onlyMine.value ? { mine: true } : {}) }).catch(() => ({ data: [] as Journal[] }))).data
      : []
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Planning indisponible', detail: errorDetail(e), life: 5000 })
  } finally {
    loading.value = false
  }
}
watch([days, onlyMine], load)
onMounted(load)

function shift(weeks: number): void {
  const d = new Date(anchor.value)
  d.setDate(d.getDate() + weeks * 7)
  anchor.value = d
}

// Glisser-déposer
const dragged = ref<{ task: Task; fromPerson: number | null } | null>(null)
/** Case survolée pendant un glisser (mise en évidence). */
const dropTarget = ref<string | null>(null)
const cellKey = (day: string, person: number | null) => `${day}:${person ?? 'none'}`
function onDragStart(task: Task, fromPerson: number | null): void {
  dragged.value = { task, fromPerson }
}
function onDragEnd(): void {
  dragged.value = null
  dropTarget.value = null
}
async function onDrop(day: string, toPerson: number | null): Promise<void> {
  const drag = dragged.value
  dragged.value = null
  dropTarget.value = null
  if (!drag) return
  const t = drag.task
  if (!t.can.update) {
    toast.add({ severity: 'warn', summary: "Vous ne pouvez pas déplacer cette tâche.", life: 3000 })
    return
  }
  const payload: TaskPayload = t.starts_at ? moveToDay(t, day) : { starts_at: `${day} 08:00`, ends_at: `${day} 17:00` }
  if (toPerson !== drag.fromPerson) {
    if (!t.can.assign) {
      toast.add({ severity: 'warn', summary: "Vous ne pouvez pas réaffecter cette tâche.", life: 3000 })
      return
    }
    const ids = (t.assignees ?? []).map((a) => a.id).filter((id) => id !== drag.fromPerson)
    payload.assignee_ids = toPerson && !ids.includes(toPerson) ? [...ids, toPerson] : ids
  }
  try {
    await api.tasks.update(t.id, payload)
    void load()
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Déplacement impossible', detail: errorDetail(e), life: 5000 })
  }
}

// Nouvelle tâche depuis une case
const dialogOpen = ref(false)
const dialogDay = ref<string | null>(null)
const dialogPerson = ref<number | null>(null)
function create(day: string | null, person: number | null): void {
  if (!auth.can('tasks.create')) return
  dialogDay.value = day
  dialogPerson.value = person
  dialogOpen.value = true
}
const open = (t: Task) => router.push({ name: 'task', params: { id: t.id } })
/** Client de la tâche, ou à défaut celui de son projet. */
const clientName = (t: Task) => t.client?.name ?? t.project?.client?.name ?? null
</script>

<template>
  <div class="page planning">
    <PageHero title="Planning" subtitle="La semaine de chacun, par personne et par jour." icon="pi pi-calendar">
      <template #actions>
        <div class="actions">
          <label v-if="auth.can('tasks.view')" class="switch"><ToggleSwitch v-model="onlyMine" /> Seulement moi</label>
          <Button v-if="auth.can('tasks.create')" label="Nouvelle tâche" icon="pi pi-plus" @click="create(null, null)" />
        </div>
      </template>
    </PageHero>

    <!-- Semaine affichée et chiffres clés -->
    <div class="toolbar">
      <div class="week-nav">
        <Button icon="pi pi-chevron-left" text rounded aria-label="Semaine précédente" @click="shift(-1)" />
        <div class="week-title">
          <span class="week-number">Semaine {{ weekNumber }}</span>
          <strong>{{ weekLabel }}</strong>
        </div>
        <Button icon="pi pi-chevron-right" text rounded aria-label="Semaine suivante" @click="shift(1)" />
        <Button v-if="!isCurrentWeek" label="Aujourd'hui" icon="pi pi-calendar" size="small" outlined @click="anchor = new Date()" />
        <i v-if="loading" class="pi pi-spin pi-spinner muted" aria-hidden="true" />
      </div>
      <div class="stats">
        <span class="stat"><b>{{ stats.total }}</b> tâche{{ stats.total > 1 ? 's' : '' }}</span>
        <span v-if="stats.inProgress" class="stat in_progress"><b>{{ stats.inProgress }}</b> en cours</span>
        <span v-if="stats.blocked" class="stat blocked"><b>{{ stats.blocked }}</b> bloquée{{ stats.blocked > 1 ? 's' : '' }}</span>
        <span v-if="stats.late" class="stat late"><b>{{ stats.late }}</b> en retard</span>
        <span v-if="stats.done" class="stat done"><b>{{ stats.done }}</b> terminée{{ stats.done > 1 ? 's' : '' }}</span>
      </div>
    </div>

    <div class="layout">
      <div class="board">
        <div class="grid-wrap">
          <table class="grid" :class="{ dragging: !!dragged }">
            <thead>
              <tr>
                <th class="person-col corner">Équipe</th>
                <th v-for="(d, i) in days" :key="d" :class="{ today: d === today, weekend: i >= 5 }">
                  <div class="day-head">
                    <span class="weekday">{{ weekdayLabel(d) }}</span>
                    <span class="day-number">{{ dayNumber(d) }}</span>
                    <span v-if="dayCount(d)" class="day-count" :title="`${dayCount(d)} tâche(s)`">{{ dayCount(d) }}</span>
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in rows" :key="row.key">
                <th class="person-col">
                  <div class="person">
                    <span class="avatar" :class="{ none: !row.person }">{{ row.person ? initials(row.person.full_name) : '?' }}</span>
                    <span class="person-text">
                      <span class="person-name">{{ row.person?.full_name ?? 'Non affectées' }}</span>
                      <small class="muted">{{ weekTaskCount(row.tasks) }} tâche{{ weekTaskCount(row.tasks) > 1 ? 's' : '' }}</small>
                    </span>
                  </div>
                </th>
                <td
                  v-for="(d, i) in days"
                  :key="d"
                  :class="{ today: d === today, weekend: i >= 5, over: dropTarget === cellKey(d, row.person?.id ?? null) }"
                  @dragover.prevent="dropTarget = cellKey(d, row.person?.id ?? null)"
                  @dragleave.self="dropTarget = null"
                  @drop="onDrop(d, row.person?.id ?? null)"
                  @dblclick.self="create(d, row.person?.id ?? null)"
                >
                  <div class="cell">
                    <div
                      v-for="t in cellTasks(row.tasks, d)"
                      :key="t.id"
                      class="card"
                      :class="[t.status.value, { urgent: t.priority.value === 'high', late: t.is_overdue && t.status.value !== 'done', moving: dragged?.task.id === t.id }]"
                      :draggable="t.can.update"
                      :title="[t.title, t.project?.name, clientName(t)].filter(Boolean).join(' · ')"
                      @dragstart="onDragStart(t, row.person?.id ?? null)"
                      @dragend="onDragEnd"
                      tabindex="0"
                      role="link"
            @click="open(t)"
            @keydown.enter="open(t)"
                    >
                      <span class="card-top">
                        <small class="time">{{ timeRange(t, d) || 'Sans heure' }}</small>
                        <i v-if="t.priority.value === 'high'" class="pi pi-flag-fill flag" aria-label="Priorité haute" role="img" />
                        <i v-if="t.is_overdue && t.status.value !== 'done'" class="pi pi-clock late-icon" aria-label="En retard" role="img" />
                      </span>
                      <span class="name">{{ t.title }}</span>
                      <small v-if="t.project || clientName(t)" class="meta">{{ t.project?.name ?? clientName(t) }}</small>
                    </div>
                    <div
                      v-for="j in journalsFor(d, row.person?.id ?? null)"
                      :key="`j${j.id}`"
                      class="card journal"
                      :title="j.title"
                      tabindex="0"
                      role="link"
                      @click="router.push({ name: 'journal', params: { id: j.id } })"
                      @keydown.enter="router.push({ name: 'journal', params: { id: j.id } })"
                    >
                      <small class="time"><i class="pi pi-book" aria-hidden="true" /> Journal</small>
                      <span class="name">{{ j.title }}</span>
                    </div>
                    <button
                      v-if="auth.can('tasks.create')"
                      type="button"
                      class="add"
                      :aria-label="`Nouvelle tâche le ${weekdayLabel(d)} ${dayNumber(d)}`"
                      @click="create(d, row.person?.id ?? null)"
                    >
                      <i class="pi pi-plus" aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
              <tr v-if="!rows.length">
                <th class="person-col muted">Aucune tâche</th>
                <td
                  v-for="(d, i) in days"
                  :key="d"
                  :class="{ today: d === today, weekend: i >= 5, over: dropTarget === cellKey(d, null) }"
                  @dragover.prevent="dropTarget = cellKey(d, null)"
                  @dragleave.self="dropTarget = null"
                  @drop="onDrop(d, null)"
                  @dblclick="create(d, null)"
                >
                  <div class="cell">
                    <button v-if="auth.can('tasks.create')" type="button" class="add" :aria-label="`Nouvelle tâche le ${weekdayLabel(d)} ${dayNumber(d)}`" @click="create(d, null)">
                      <i class="pi pi-plus" aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="legend">
          <span><i class="dot todo" /> À faire</span>
          <span><i class="dot in_progress" /> En cours</span>
          <span><i class="dot blocked" /> Bloquée</span>
          <span><i class="dot done" /> Terminée</span>
          <span><i class="dot journal" /> Journal d'intervention</span>
          <span><i class="pi pi-flag-fill flag" aria-hidden="true" /> Priorité haute</span>
          <span class="hint">Glissez une tâche pour la déplacer ou la confier à quelqu'un d'autre ; <i class="pi pi-plus" aria-hidden="true" /> dans une case pour en créer une ce jour-là.</span>
        </div>
      </div>

      <aside class="unscheduled">
        <div class="unscheduled-head">
          <h3>Non planifiées</h3>
          <span class="count">{{ unscheduled.length }}</span>
        </div>
        <input v-if="unscheduled.length > 5" v-model="unscheduledQuery" class="filter" type="search" placeholder="Filtrer (titre, client, projet…)" aria-label="Filtrer les tâches non planifiées" />
        <p class="muted small drag-hint">Glissez-les sur un jour pour les planifier.</p>
        <div class="unscheduled-list" tabindex="0" role="region" aria-label="Tâches non planifiées">
          <div
            v-for="t in filteredUnscheduled"
            :key="t.id"
            class="card"
            :class="[t.status.value, { urgent: t.priority.value === 'high', late: t.is_overdue, moving: dragged?.task.id === t.id }]"
            :draggable="t.can.update"
            @dragstart="onDragStart(t, t.assignees?.[0]?.id ?? null)"
            @dragend="onDragEnd"
            tabindex="0"
            role="link"
            @click="open(t)"
            @keydown.enter="open(t)"
          >
            <span class="card-top">
              <span class="name">{{ t.title }}</span>
              <i v-if="t.priority.value === 'high'" class="pi pi-flag-fill flag" aria-label="Priorité haute" role="img" />
            </span>
            <small v-if="clientName(t)" class="client"><i class="pi pi-building" aria-hidden="true" /> {{ clientName(t) }}</small>
            <small v-if="t.project" class="project"><i class="pi pi-briefcase" aria-hidden="true" /> {{ t.project.name }}</small>
            <small class="meta">
              {{ t.assignees?.map((a) => a.full_name).join(', ') || 'Non affectée' }}
              <template v-if="t.due_date">
                · <span :class="{ 'late-text': t.is_overdue }">avant le {{ new Date(`${t.due_date}T00:00:00`).toLocaleDateString('fr-FR') }}</span>
              </template>
            </small>
          </div>
          <p v-if="!unscheduled.length" class="empty"><i class="pi pi-check-circle" aria-hidden="true" /> Tout est planifié.</p>
          <p v-else-if="!filteredUnscheduled.length" class="muted small">Aucune tâche ne correspond.</p>
        </div>
      </aside>
    </div>

    <TaskDialog v-model:visible="dialogOpen" :day="dialogDay" :assignee-id="dialogPerson" @saved="load" />
  </div>
</template>

<style scoped>
/* Couleurs de statut (bord des cartes, pastilles de légende, compteurs) */
.planning {
  --st-todo: var(--p-blue-500);
  --st-progress: var(--p-orange-500);
  --st-blocked: var(--p-red-500);
  --st-done: var(--p-green-600);
  --st-journal: var(--p-purple-500);
  --grid-line: color-mix(in srgb, var(--p-content-border-color) 70%, transparent);
}

.actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.switch {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9rem;
}

/* --- Barre de la semaine --- */
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.week-nav {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.week-title {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 13rem;
  line-height: 1.2;
}

.week-number {
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--p-primary-color);
}

.week-title strong {
  font-size: 1.05rem;
}

.stats {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.stat {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.25rem 0.65rem;
  border-radius: 999px;
  font-size: 0.82rem;
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
}

.stat.in_progress { color: color-mix(in srgb, var(--st-progress) 45%, var(--p-text-color)); }
.stat.blocked,
.stat.late { color: color-mix(in srgb, var(--st-blocked) 60%, var(--p-text-color)); }
.stat.done { color: color-mix(in srgb, var(--st-done) 50%, var(--p-text-color)); }

/* --- Mise en page --- */
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 280px;
  gap: 1rem;
  align-items: start;
}

@media (max-width: 1100px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

.board {
  min-width: 0;
}

.grid-wrap {
  overflow: auto;
  max-height: calc(100vh - 13rem);
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.75rem;
  background: var(--p-content-background);
}

/* --- Grille --- */
.grid {
  width: 100%;
  min-width: 960px;
  border-collapse: separate;
  border-spacing: 0;
  table-layout: fixed;
}

.grid th,
.grid td {
  vertical-align: top;
  border-right: 1px solid var(--grid-line);
  border-bottom: 1px solid var(--grid-line);
}

.grid tr > :last-child {
  border-right: 0;
}

.grid tbody tr:last-child > * {
  border-bottom: 0;
}

/* En-tête des jours, collé en haut pendant le défilement */
.grid thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  vertical-align: middle;
  padding: 0.5rem 0.25rem;
  background: var(--p-content-background);
  border-bottom: 1px solid var(--p-content-border-color);
}

.day-head {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 0.35rem;
}

.weekday {
  font-size: 0.78rem;
  font-weight: 600;
  text-transform: capitalize;
  color: var(--p-text-muted-color);
}

.day-number {
  font-size: 1.05rem;
  font-weight: 700;
}

.day-count {
  min-width: 1.25rem;
  padding: 0 0.35rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.25rem;
  background: var(--p-content-hover-background);
  color: var(--p-text-muted-color);
}

thead th.today .day-number {
  display: inline-grid;
  place-items: center;
  width: 1.9rem;
  height: 1.9rem;
  border-radius: 50%;
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
}

thead th.today .weekday {
  color: var(--p-primary-color);
}

/* Colonne des personnes, collée à gauche pendant le défilement horizontal */
.person-col {
  position: sticky;
  left: 0;
  z-index: 1;
  width: 11rem;
  padding: 0.5rem 0.6rem;
  text-align: left;
  background: var(--p-content-background);
}

thead .person-col.corner {
  z-index: 3;
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--p-text-muted-color);
}

.person {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.avatar {
  flex: none;
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: 50%;
  font-size: 0.75rem;
  font-weight: 700;
  background: color-mix(in srgb, var(--p-primary-color) 15%, var(--p-content-background));
  color: var(--p-primary-color);
}

.avatar.none {
  background: var(--p-content-hover-background);
  color: var(--p-text-muted-color);
}

.person-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.person-name {
  font-size: 0.88rem;
  font-weight: 600;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.person-text small {
  font-size: 0.75rem;
  font-weight: 400;
}

.grid td {
  height: 6.5rem;
  padding: 0;
  transition: background-color 0.15s;
}

.grid td.weekend {
  background: color-mix(in srgb, var(--p-content-hover-background) 60%, transparent);
}

.grid td.today {
  background: color-mix(in srgb, var(--p-primary-color) 6%, transparent);
}

/* Case visée pendant un glisser-déposer */
.grid td.over {
  background: color-mix(in srgb, var(--p-primary-color) 14%, transparent);
  box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--p-primary-color) 55%, transparent);
}

.cell {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  min-height: 100%;
  padding: 0.3rem;
}

/* Bouton « + » discret, visible au survol de la case */
.add {
  display: grid;
  place-items: center;
  height: 1.5rem;
  margin-top: auto;
  border: 1px dashed transparent;
  border-radius: 0.375rem;
  background: none;
  color: var(--p-text-muted-color);
  font-size: 0.75rem;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.15s;
}

.grid td:hover .add,
.add:focus-visible {
  opacity: 1;
  border-color: var(--p-content-border-color);
}

.add:hover {
  color: var(--p-primary-color);
  border-color: var(--p-primary-color);
}

.grid.dragging .add {
  display: none;
}

/* --- Cartes --- */
.card {
  --st: var(--st-todo);
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  padding: 0.35rem 0.5rem;
  border-radius: 0.45rem;
  border: 1px solid color-mix(in srgb, var(--st) 22%, var(--p-content-border-color));
  border-left: 3px solid var(--st);
  background: color-mix(in srgb, var(--st) 7%, var(--p-content-background));
  font-size: 0.8rem;
  line-height: 1.3;
  cursor: pointer;
  transition: box-shadow 0.15s, transform 0.15s;
}

.card:hover {
  box-shadow: 0 2px 8px rgb(0 0 0 / 10%);
  transform: translateY(-1px);
}

.card[draggable='true'] {
  cursor: grab;
}

.card.moving {
  opacity: 0.4;
}

.card.in_progress { --st: var(--st-progress); }
.card.blocked { --st: var(--st-blocked); }
.card.done { --st: var(--st-done); }
.card.journal { --st: var(--st-journal); }

.card.done .name {
  text-decoration: line-through;
  text-decoration-color: color-mix(in srgb, var(--p-text-color) 45%, transparent);
}

.card.late:not(.done) {
  border-color: color-mix(in srgb, var(--st-blocked) 45%, var(--p-content-border-color));
}

.card-top {
  display: flex;
  align-items: center;
  gap: 0.3rem;
}

.card-top .time {
  flex: 1;
}

.name {
  font-weight: 600;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.time,
.meta {
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
}

.meta {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.flag {
  font-size: 0.75rem;
  color: var(--danger-text);
}

.late-icon {
  font-size: 0.75rem;
  color: var(--danger-text);
}

.late-text {
  color: var(--danger-text);
  font-weight: 600;
}

/* --- Légende --- */
.legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 1rem;
  margin-top: 0.6rem;
  font-size: 0.78rem;
  color: var(--p-text-muted-color);
}

.legend span {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}

.legend .hint {
  flex-basis: 100%;
}

.legend .hint i {
  font-size: 0.75rem;
}

.dot {
  display: inline-block;
  width: 0.65rem;
  height: 0.65rem;
  border-radius: 3px;
}

.dot.todo { background: var(--st-todo); }
.dot.in_progress { background: var(--st-progress); }
.dot.blocked { background: var(--st-blocked); }
.dot.done { background: var(--st-done); }
.dot.journal { background: var(--st-journal); }

/* --- Tâches non planifiées --- */
.unscheduled {
  position: sticky;
  top: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  max-height: calc(100vh - 2rem);
  padding: 0.85rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.75rem;
  background: var(--p-content-background);
}

@media (max-width: 1100px) {
  .unscheduled {
    position: static;
    max-height: 60vh;
  }
}

.unscheduled-head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.unscheduled-head h3 {
  margin: 0;
  font-size: 1rem;
}

.count {
  min-width: 1.5rem;
  padding: 0 0.45rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 1.5rem;
  text-align: center;
  background: color-mix(in srgb, var(--p-primary-color) 15%, var(--p-content-background));
  color: var(--p-primary-color);
}

.filter {
  width: 100%;
  padding: 0.4rem 0.6rem;
  border: 1px solid var(--p-form-field-border-color);
  border-radius: 0.45rem;
  background: var(--p-form-field-background);
  color: var(--p-form-field-color);
  font: inherit;
  font-size: 0.85rem;
}

.filter:focus {
  outline: 2px solid var(--p-primary-color);
  outline-offset: -1px;
}

.drag-hint {
  margin: 0;
}

.unscheduled-list {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-right: 0.25rem;
}

.unscheduled .card-top .name {
  flex: 1;
}

.unscheduled .client,
.unscheduled .project {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 0.75rem;
}

.unscheduled .client {
  color: var(--p-primary-color);
  font-weight: 600;
}

.unscheduled .client i,
.unscheduled .project i {
  font-size: 0.75rem;
  margin-right: 0.25rem;
}

.unscheduled .meta {
  white-space: normal;
}

.empty {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin: 0.5rem 0;
  color: var(--st-done);
  font-weight: 600;
  font-size: 0.85rem;
}

.small {
  font-size: 0.78rem;
}
</style>
