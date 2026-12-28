<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import ProgressSpinner from 'primevue/progressspinner'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import { ApiError, dashcadEquipment, filterDashcadEquipment, isDashcadMessage } from '@dash4/shared'
import type { DashcadEquipment, DashcadToHost, HostToDashcad, Plan, PlanCad, Site } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { dashcadOrigin, dashcadUrl } from '@/utils/dashcad'
import { useUnsaved } from '@/utils/unsaved'
import FormDialog from '@/components/FormDialog.vue'

/**
 * Plan DashCAD en pleine page : DashCAD (iframe servie par l'API) ouvre le projet, Dash4 l'enregistre (révision contre
 * les écrasements) et propose les équipements du chantier pour lier les symboles.
 */
const props = defineProps<{ projectId: string; planId: string }>()
const router = useRouter()
const toast = useToast()

const src = dashcadUrl()
const origin = dashcadOrigin(src)
const frame = ref<HTMLIFrameElement | null>(null)
const plan = ref<Plan | null>(null)
const cad = ref<PlanCad | null>(null)
const site = ref<Site | null>(null)
const ready = ref(false)
const opened = ref(false)
const dirty = ref(false)
const saving = ref(false)
const failed = ref<string | null>(null)
const version = ref('')
/** DashCAD chargé mais muet (page bloquée par le navigateur, adresse non autorisée par l'API) ou trop long à venir. */
const blocked = ref(false)
let silence: ReturnType<typeof setTimeout> | null = null
function watchSilence(ms: number): void {
  if (silence) clearTimeout(silence)
  silence = setTimeout(() => {
    if (!ready.value) blocked.value = true
  }, ms)
}
useUnsaved(dirty)

const readOnly = computed(() => !site.value?.can.manage)
const equipment = computed<DashcadEquipment[]>(() => dashcadEquipment(site.value?.systems ?? []))

function send(msg: HostToDashcad): void {
  frame.value?.contentWindow?.postMessage(msg, origin)
}

async function load(): Promise<void> {
  try {
    const [s, c, plans] = await Promise.all([api.sites.get(Number(props.projectId)), api.plans.cad(Number(props.planId)), api.plans.list(Number(props.projectId))])
    site.value = s
    cad.value = c
    plan.value = plans.find((p) => p.id === c.id) ?? null
    openWhenReady()
  } catch (e) {
    failed.value = apiErrorMessage(e)
  }
}

function openWhenReady(): void {
  if (!ready.value || !cad.value || !site.value || opened.value) return
  opened.value = true
  send({ dash4: 1, type: 'open', doc: cad.value.doc, name: cad.value.name, readOnly: readOnly.value, equipment: equipment.value.map((e) => ({ id: e.id, label: e.label, article_id: e.article_id ?? null })) })
}

// --- Enregistrement ------------------------------------------------------------------------------
const conflict = ref<{ open: boolean; pending: Extract<DashcadToHost, { type: 'save' }> | null }>({ open: false, pending: null })

async function save(msg: Extract<DashcadToHost, { type: 'save' }>, onConflict: 'fail' | 'copy' | 'overwrite' = 'fail'): Promise<void> {
  if (!cad.value) return
  saving.value = true
  try {
    const result = await api.plans.saveCad(cad.value.id, {
      doc: msg.doc,
      base_revision: cad.value.revision,
      name: msg.name || cad.value.name,
      render: msg.render?.url ?? null,
      render_width: msg.render?.width ?? null,
      render_height: msg.render?.height ?? null,
      markers: msg.markers,
      on_conflict: onConflict,
    })
    if (result.meta.copied) {
      // Enregistré comme nouveau plan : on continue sur la copie
      dirty.value = false
      send({ dash4: 1, type: 'saved', revision: result.data.revision })
      toast.add({ severity: 'warn', summary: 'Copie enregistrée', detail: `Le plan d'origine est inchangé. Copie : « ${result.data.name} ».`, life: 6000 })
      await router.replace({ name: 'plan-cad', params: { projectId: props.projectId, planId: result.data.id } })
      cad.value = { ...cad.value, id: result.data.id, name: result.data.name, revision: result.data.revision }
      plan.value = result.data
      return
    }
    cad.value = { ...cad.value, revision: result.data.revision, name: result.data.name, doc: msg.doc }
    plan.value = result.data
    dirty.value = false
    send({ dash4: 1, type: 'saved', revision: result.data.revision })
    toast.add({ severity: 'success', summary: 'Plan enregistré', detail: `${result.data.markers?.length ?? 0} équipement(s) lié(s)`, life: 3000 })
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) {
      conflict.value = { open: true, pending: msg }
      send({ dash4: 1, type: 'save-failed', message: 'Modifié ailleurs' })
      return
    }
    send({ dash4: 1, type: 'save-failed', message: apiErrorMessage(e) })
    toast.add({ severity: 'error', summary: 'Enregistrement impossible', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    saving.value = false
  }
}
function resolveConflict(mode: 'copy' | 'overwrite'): void {
  const pending = conflict.value.pending
  conflict.value = { open: false, pending: null }
  if (pending) void save(pending, mode)
}

// --- Lien symbole ↔ équipement ---------------------------------------------------------------------
const picker = ref<{ open: boolean; index: number; tag: string; current: number | null; query: string }>({ open: false, index: -1, tag: '', current: null, query: '' })
const choices = computed(() => filterDashcadEquipment(equipment.value, picker.value.query))
function pick(e: DashcadEquipment | null): void {
  send({ dash4: 1, type: 'linked', index: picker.value.index, equipment: e })
  picker.value.open = false
}

function onMessage(event: MessageEvent): void {
  if (event.origin !== origin || event.source !== frame.value?.contentWindow || !isDashcadMessage(event.data)) return
  const msg = event.data
  switch (msg.type) {
    case 'ready':
      ready.value = true
      blocked.value = false
      version.value = msg.version
      opened.value = false
      openWhenReady()
      break
    case 'dirty':
      dirty.value = true
      break
    case 'save':
      void save(msg)
      break
    case 'pick-equipment':
      picker.value = { open: true, index: msg.index, tag: msg.tag, current: msg.current, query: '' }
      break
  }
}

onMounted(() => {
  window.addEventListener('message', onMessage)
  watchSilence(30_000)
  void load()
})
onBeforeUnmount(() => {
  window.removeEventListener('message', onMessage)
  if (silence) clearTimeout(silence)
})

const hostOrigin = window.location.origin
const attempt = ref(0)
/** Page chargée : DashCAD doit se signaler dans les secondes qui suivent, sinon elle est bloquée. */
function onFrameLoad(): void {
  if (!ready.value) watchSilence(8_000)
}
function retry(): void {
  blocked.value = false
  ready.value = false
  opened.value = false
  attempt.value++
  watchSilence(30_000)
}

const back = () => router.push({ name: 'project', params: { id: props.projectId }, query: { onglet: 'chantier', vue: 'plans' } })
</script>

<template>
  <div class="cad-page">
    <header class="cad-head">
      <Button icon="pi pi-arrow-left" text rounded aria-label="Retour aux plans du chantier" title="Retour aux plans du chantier" @click="back" />
      <div class="grow">
        <strong>{{ cad?.name ?? 'Plan' }}</strong>
        <RouterLink v-if="site" :to="{ name: 'project', params: { id: projectId } }" class="muted small project">{{ site.project.name }}</RouterLink>
      </div>
      <Tag v-if="readOnly && opened" value="Lecture seule" severity="secondary" />
      <Tag v-else-if="saving" value="Enregistrement…" severity="info" />
      <Tag v-else-if="dirty" value="Non enregistré" severity="warn" />
      <span v-if="version" class="muted small">DashCAD {{ version }}</span>
    </header>
    <p v-if="failed" class="error">{{ failed }}</p>
    <div v-else class="cad-frame">
      <div v-if="blocked && !ready" class="center blocked">
        <i class="pi pi-exclamation-triangle big" aria-hidden="true" />
        <strong>DashCAD ne répond pas.</strong>
        <p class="muted small">
          Le navigateur a bloqué son affichage : l'adresse de ce site ({{ hostOrigin }}) doit être autorisée par l'API
          (<code>frame-ancestors</code> dans <code>public/dashcad/.htaccess</code>), ou l'API n'est pas joignable.
        </p>
        <div class="row">
          <Button label="Réessayer" icon="pi pi-refresh" size="small" @click="retry" />
          <a :href="src" target="_blank" rel="noopener" class="small">Ouvrir DashCAD seul pour vérifier</a>
        </div>
      </div>
      <div v-else-if="!opened" class="center"><ProgressSpinner /><span class="muted">Ouverture de DashCAD…</span></div>
      <iframe :key="attempt" ref="frame" :src="src" title="DashCAD" allow="fullscreen; clipboard-write" :class="{ hidden: !opened }" @load="onFrameLoad" />
    </div>

    <FormDialog v-model:visible="picker.open" header="Lier à un équipement du chantier" modal :style="{ width: '520px' }" :breakpoints="{ '640px': '95vw' }">
      <p class="muted small">Symbole <strong>{{ picker.tag }}</strong>. L'équipement lié garde sa position sur le plan, pour le DOE et le mobile.</p>
      <InputText v-model="picker.query" placeholder="Chercher un équipement ou un système" fluid autofocus aria-label="Chercher un équipement" />
      <ul class="choices">
        <li v-for="e in choices" :key="e.id">
          <button type="button" class="choice" :class="{ current: e.id === picker.current }" @click="pick(e)">
            <span>{{ e.label }}</span><span class="muted small">{{ e.system }}</span>
            <i v-if="e.id === picker.current" class="pi pi-check" aria-label="Équipement actuel" />
          </button>
        </li>
        <li v-if="!choices.length" class="muted small">Aucun équipement. Les équipements s'ajoutent dans l'onglet Chantier › Installation.</li>
      </ul>
      <template #footer>
        <Button v-if="picker.current" label="Délier" text severity="danger" @click="pick(null)" />
        <Button label="Annuler" text severity="secondary" @click="picker.open = false" />
      </template>
    </FormDialog>

    <FormDialog v-model:visible="conflict.open" header="Plan modifié ailleurs" modal :style="{ width: '480px' }">
      <p>Ce plan a été enregistré ailleurs (autre onglet, autre poste ou téléphone) depuis que vous l'avez ouvert.</p>
      <p class="muted small">« Enregistrer une copie » garde les deux versions. « Remplacer » efface la version enregistrée ailleurs.</p>
      <template #footer>
        <Button label="Annuler" text severity="secondary" @click="conflict = { open: false, pending: null }" />
        <Button label="Remplacer" severity="danger" text @click="resolveConflict('overwrite')" />
        <Button label="Enregistrer une copie" icon="pi pi-copy" @click="resolveConflict('copy')" />
      </template>
    </FormDialog>
  </div>
</template>

<style scoped>
.cad-page {
  display: flex;
  flex-direction: column;
  height: calc(100dvh - 9rem);
  min-height: 480px;
  gap: 0.5rem;
}

.cad-head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.cad-head .project {
  display: block;
}

.cad-frame {
  position: relative;
  flex: 1;
  min-height: 0;
  border: 1px solid var(--p-content-border-color);
  border-radius: 8px;
  overflow: hidden;
}

.cad-frame iframe {
  width: 100%;
  height: 100%;
  border: 0;
  display: block;
}

.cad-frame iframe.hidden {
  visibility: hidden;
}

.center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
}

.blocked {
  text-align: center;
  padding: 1.5rem;
  max-width: 40rem;
  margin: auto;
}

.blocked .row {
  display: flex;
  gap: 1rem;
  align-items: center;
  justify-content: center;
}

.big {
  font-size: 2rem;
  color: var(--warning-text);
}

.choices {
  list-style: none;
  margin: 0.75rem 0 0;
  padding: 0;
  max-height: 50vh;
  overflow: auto;
}

.choice {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  padding: 0.5rem;
  border: 0;
  border-radius: 6px;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.choice span:first-child {
  flex: 1;
}

.choice:hover,
.choice:focus-visible,
.choice.current {
  background: var(--p-content-hover-background);
}

.error {
  color: var(--danger-text);
}

.grow {
  flex: 1;
  min-width: 0;
}

.small {
  font-size: 0.85rem;
}
</style>
