<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Tag from 'primevue/tag'
import Message from 'primevue/message'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import {
  addSurveyNode,
  removeSurveyNode,
  shiftSurveyNode,
  surveyDescendants,
  surveyItemCount,
  updateSurveyNode,
  type SiteSurvey,
  type SiteSurveyNode,
} from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { useSiteSurveysStore } from '@/stores/siteSurveys'
import { apiErrorMessage } from '@/utils/errors'
import { formatDate } from '@/utils/projects'
import { isRetryable, surveyClientLabel } from '@/utils/siteSurveys'
import MindmapCanvas from '@/components/surveys/MindmapCanvas.vue'
import SurveyNodePanel from '@/components/surveys/SurveyNodePanel.vue'
import SurveyInfoDialog from '@/components/surveys/SurveyInfoDialog.vue'
import SurveyQuoteDialog from '@/components/surveys/SurveyQuoteDialog.vue'

/**
 * Carte d'une visite de chantier : le titre au centre, les besoins en branches, les articles et quantités en
 * feuilles. Chaque changement est gardé sur l'appareil puis envoyé (hors ligne compris) ; devis généré ensuite.
 */
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const store = useSiteSurveysStore()
const toast = useToast()
const confirm = useConfirm()

const ROOT = 'root'
const survey = ref<SiteSurvey | null>(null)
const missing = ref(false)
const selected = ref<string | null>(null)
const collapsed = ref(new Set<string>())
const infoOpen = ref(false)
const quoteOpen = ref(false)
const canvas = ref<InstanceType<typeof MindmapCanvas> | null>(null)
const panel = ref<InstanceType<typeof SurveyNodePanel> | null>(null)

const uuid = computed(() => String(route.params.uuid))
const canEdit = computed(() => auth.can('site_surveys.update') || (auth.can('site_surveys.create') && !survey.value?.id))
const node = computed(() => (selected.value && selected.value !== ROOT ? survey.value?.nodes.find((n) => n.id === selected.value) ?? null : null))
const childCount = computed(() => (node.value ? survey.value!.nodes.filter((n) => n.parent_id === node.value!.id).length : 0))
const status = computed(() => {
  if (!survey.value) return null
  if (store.errorOf(survey.value.uuid)) return { label: 'Refusée par le serveur', severity: 'danger', icon: 'pi pi-exclamation-triangle' }
  if (store.isPending(survey.value.uuid)) return store.online ? { label: 'Envoi…', severity: 'info', icon: 'pi pi-sync' } : { label: 'Hors ligne : gardée sur l’appareil', severity: 'warn', icon: 'pi pi-wifi' }
  return { label: 'Enregistrée', severity: 'success', icon: 'pi pi-check' }
})

async function load(): Promise<void> {
  store.start()
  const local = store.local(uuid.value)
  if (local) {
    survey.value = JSON.parse(JSON.stringify(local)) as SiteSurvey
    return
  }
  try {
    survey.value = await api.siteSurveys.get(uuid.value)
  } catch (e) {
    missing.value = true
    if (!isRetryable(e)) toast.add({ severity: 'error', summary: 'Visite introuvable', detail: apiErrorMessage(e), life: 5000 })
  }
}
function onUnload(): void {
  if (timer) saveNow()
}
onMounted(() => {
  window.addEventListener('beforeunload', onUnload)
  void load()
})

// Réponse du serveur : on reprend ses champs (client créé, devis, fiches d'articles) sans toucher à la carte
const off = store.onSaved((saved) => {
  if (!survey.value || saved.uuid !== survey.value.uuid) return
  const articles = new Map(saved.nodes.map((n) => [n.id, n.article]))
  survey.value = {
    ...survey.value,
    id: saved.id,
    client: saved.client,
    project: saved.project,
    quote_id: saved.quote_id,
    quote: saved.quote,
    revision: saved.revision,
    created_by: saved.created_by,
    created_at: saved.created_at,
    updated_at: saved.updated_at,
    nodes: survey.value.nodes.map((n) => (n.article_id && !n.article ? { ...n, article: articles.get(n.id) ?? null } : n)),
  }
})

// Enregistrement : sur l'appareil tout de suite, envoi groupé après une courte pause
let timer: ReturnType<typeof setTimeout> | null = null
function touch(next: SiteSurvey): void {
  survey.value = next
  if (timer) clearTimeout(timer)
  timer = setTimeout(saveNow, 1200)
}
function saveNow(): void {
  if (timer) clearTimeout(timer)
  timer = null
  if (survey.value && canEdit.value) void store.save(survey.value)
}
onBeforeRouteLeave(() => {
  if (timer) saveNow()
})
onBeforeUnmount(() => {
  if (timer) saveNow()
  off()
  window.removeEventListener('beforeunload', onUnload)
})

function setNodes(nodes: SiteSurveyNode[]): void {
  if (survey.value) touch({ ...survey.value, nodes })
}
function add(parentId: string | null): void {
  if (!survey.value) return
  if (parentId) collapsed.value.delete(parentId)
  const { nodes, node: added } = addSurveyNode(survey.value.nodes, parentId)
  setNodes(nodes)
  selected.value = added.id
  setTimeout(() => {
    canvas.value?.reveal(added.id)
    void panel.value?.focusLabel()
  })
}
function change(fields: Partial<SiteSurveyNode>): void {
  if (survey.value && node.value) setNodes(updateSurveyNode(survey.value.nodes, node.value.id, fields))
}
function toggle(id: string): void {
  const next = new Set(collapsed.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  collapsed.value = next
}
function removeNode(): void {
  const n = node.value
  if (!n || !survey.value) return
  const count = surveyDescendants(survey.value.nodes, n.id).size - 1
  const go = () => {
    setNodes(removeSurveyNode(survey.value!.nodes, n.id))
    selected.value = n.parent_id ?? ROOT
  }
  if (!count) return go()
  confirm.require({
    header: 'Supprimer la branche',
    message: `Supprimer « ${n.label || 'Sans titre'} » et ses ${count} élément(s) ?`,
    icon: 'pi pi-exclamation-triangle',
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: go,
  })
}
function setTitle(title: string): void {
  if (survey.value) touch({ ...survey.value, title })
}
function applyInfo(fields: Partial<SiteSurvey>): void {
  if (survey.value) {
    touch({ ...survey.value, ...fields })
    saveNow()
  }
}
function quoteCreated(s: SiteSurvey): void {
  if (survey.value) survey.value = { ...survey.value, client_id: s.client_id, client: s.client, quote_id: s.quote_id, quote: s.quote }
}
function removeSurvey(): void {
  if (!survey.value) return
  const s = survey.value
  confirm.require({
    header: 'Supprimer la visite',
    message: `Supprimer la visite « ${s.title} » et sa carte ?`,
    icon: 'pi pi-exclamation-triangle',
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: () => {
      if (timer) clearTimeout(timer)
      timer = null
      void store.remove(s)
      void router.replace({ name: 'site-surveys' })
    },
  })
}

watch(uuid, () => {
  survey.value = null
  selected.value = null
  void load()
})
</script>

<template>
  <div class="survey-page">
    <div class="bar">
      <RouterLink :to="{ name: 'site-surveys' }" class="back" title="Visites de chantier"><i class="pi pi-arrow-left" aria-hidden="true" /></RouterLink>
      <template v-if="survey">
        <InputText :model-value="survey.title" class="title" :disabled="!canEdit" aria-label="Titre de la visite" @update:model-value="(v) => setTitle(v ?? '')" />
        <div class="meta">
          <span>{{ surveyClientLabel(survey) }}</span>
          <span v-if="survey.visited_at" class="muted"> · {{ formatDate(survey.visited_at) }}</span>
          <span class="muted"> · {{ surveyItemCount(survey.nodes) }} ligne(s)</span>
        </div>
        <Tag v-if="status" :value="status.label" :severity="status.severity" :icon="status.icon" />
        <RouterLink v-if="survey.quote" :to="{ name: 'quote', params: { id: survey.quote.id } }" class="quote-link">Devis {{ survey.quote.number }}</RouterLink>
        <div class="spacer" />
        <Button label="Informations" icon="pi pi-user" severity="secondary" size="small" :disabled="!canEdit" @click="infoOpen = true" />
        <Button v-if="auth.can('quotes.create')" label="Générer le devis" icon="pi pi-file-edit" size="small" @click="quoteOpen = true" />
        <Button v-if="auth.can('site_surveys.delete') || !survey.quote" icon="pi pi-trash" text rounded severity="danger" title="Supprimer la visite" aria-label="Supprimer la visite" @click="removeSurvey" />
      </template>
    </div>

    <Message v-if="survey && store.errorOf(survey.uuid)" severity="error" :closable="false" class="msg">
      Le serveur a refusé la carte : {{ store.errorOf(survey.uuid) }}
      <Button label="Réessayer" size="small" text @click="store.retry(survey.uuid)" />
    </Message>
    <Message v-if="missing" severity="warn" :closable="false">
      Cette visite n'est pas sur cet appareil et le serveur ne répond pas. Réessayez une fois connecté.
    </Message>

    <div v-if="survey" class="workspace" :class="{ 'with-panel': selected }">
      <MindmapCanvas ref="canvas" :title="survey.title" :nodes="survey.nodes" :selected="selected" :collapsed="collapsed" @select="(id) => (selected = id)" @toggle="toggle" />

      <SurveyNodePanel
        v-if="node && canEdit"
        ref="panel"
        :node="node"
        :child-count="childCount"
        :collapsed="collapsed.has(node.id)"
        :online="store.online"
        @change="change"
        @add-child="add(node!.id)"
        @add-sibling="add(node!.parent_id)"
        @shift="(d) => setNodes(shiftSurveyNode(survey!.nodes, node!.id, d))"
        @toggle="toggle(node!.id)"
        @remove="removeNode"
        @close="selected = null"
      />
      <aside v-else-if="selected === ROOT && canEdit" class="root-panel">
        <strong>{{ survey.title }}</strong>
        <p class="muted">Ajoutez une branche par besoin du client (vidéosurveillance, incendie, contrôle d'accès…), puis détaillez par zone et par équipement.</p>
        <Button label="Ajouter une branche" icon="pi pi-plus" @click="add(null)" />
        <Button label="Informations du client" icon="pi pi-user" severity="secondary" @click="infoOpen = true" />
      </aside>

      <div v-if="!survey.nodes.length && canEdit && !selected" class="empty">
        <p>Touchez le centre de la carte ou ce bouton pour noter le premier besoin.</p>
        <Button label="Ajouter une branche" icon="pi pi-plus" @click="add(null)" />
      </div>
    </div>

    <template v-if="survey">
      <SurveyInfoDialog v-model:visible="infoOpen" :survey="survey" :online="store.online" @apply="applyInfo" />
      <SurveyQuoteDialog v-model:visible="quoteOpen" :survey="survey" @created="quoteCreated" />
    </template>
  </div>
</template>

<style scoped>
.survey-page {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  height: calc(100dvh - 5.5rem);
  min-height: 420px;
}

.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.back {
  color: var(--p-text-muted-color);
  padding: 0.25rem 0.5rem;
}

.title {
  font-weight: 600;
  font-size: 1.05rem;
  width: min(100%, 320px);
}

.meta {
  font-size: 0.9rem;
}

.quote-link {
  font-weight: 600;
}

.spacer {
  flex: 1;
}

.msg {
  margin: 0;
}

.workspace {
  position: relative;
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
}

.workspace.with-panel {
  grid-template-columns: 1fr 340px;
}

.root-panel {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  background: var(--p-content-background);
  align-self: start;
}

.empty {
  position: absolute;
  left: 50%;
  bottom: 1.5rem;
  transform: translateX(-50%);
  text-align: center;
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  padding: 0.75rem 1rem;
}

.empty p {
  margin: 0 0 0.5rem;
}

/* Tablette en portrait, téléphone : le panneau passe sous la carte */
@media (max-width: 900px) {
  .survey-page {
    height: auto;
  }

  .workspace,
  .workspace.with-panel {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 60dvh auto;
  }
}
</style>
