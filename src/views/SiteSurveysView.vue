<script setup lang="ts">
import RowLink from '@/components/RowLink.vue'
import PageHero from '@/components/PageHero.vue'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Tag from 'primevue/tag'
import Message from 'primevue/message'
import { useToast } from 'primevue/usetoast'
import { newSiteSurveyDraft, surveyItemCount, type SiteSurvey } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { useSiteSurveysStore } from '@/stores/siteSurveys'
import { apiErrorMessage } from '@/utils/errors'
import { formatDate } from '@/utils/projects'
import { isRetryable, mergeSurveys, surveyClientLabel } from '@/utils/siteSurveys'

/** Visites de chantier : cartes des besoins, celles pas encore envoyées comprises ; nouvelle visite. */
const router = useRouter()
const auth = useAuthStore()
const store = useSiteSurveysStore()
const toast = useToast()

const server = ref<SiteSurvey[]>([])
const search = ref('')
const loading = ref(false)
const unreachable = ref(false)

const surveys = computed(() => {
  const all = mergeSurveys(server.value, store.pending)
  const q = search.value.trim().toLowerCase()
  return q ? all.filter((s) => `${s.title} ${surveyClientLabel(s)} ${s.address ?? ''}`.toLowerCase().includes(q)) : all
})

async function load(): Promise<void> {
  loading.value = true
  try {
    server.value = (await api.siteSurveys.list({ per_page: 100 })).data
    unreachable.value = false
  } catch (e) {
    if (isRetryable(e)) unreachable.value = true
    else toast.add({ severity: 'error', summary: 'Chargement impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  store.start()
  void load()
})
const off = store.onSaved((saved) => {
  server.value = [saved, ...server.value.filter((s) => s.uuid !== saved.uuid)]
})
onUnmounted(off)

function create(): void {
  const draft = newSiteSurveyDraft()
  void store.save(draft)
  void router.push({ name: 'site-survey', params: { uuid: draft.uuid } })
}
</script>

<template>
  <div class="page">
    <PageHero title="Visites de chantier" subtitle="Relevés sur place avant le devis : besoins, photos, mesures." icon="pi pi-map">
      <template #actions>
        <Button v-if="auth.can('site_surveys.create')" label="Nouvelle visite" icon="pi pi-plus" @click="create" />
      </template>
    </PageHero>
    <Message v-if="unreachable" severity="warn" :closable="false" class="msg">
      Pas de connexion : seules les visites gardées sur cet appareil s'affichent. Elles seront envoyées au retour du réseau.
    </Message>
    <div class="toolbar">
      <InputText v-model="search" placeholder="Rechercher (titre, client, adresse)" class="search" />
    </div>
    <DataTable :value="surveys" :loading="loading" data-key="uuid" row-hover striped-rows class="clickable" @row-click="(e) => router.push({ name: 'site-survey', params: { uuid: (e.data as SiteSurvey).uuid } })">
      <template #empty>Aucune visite. Créez-en une pour noter les besoins du client sur place.</template>
      <Column header="Visite">
        <template #body="{ data }">
          <strong><RowLink :to="{ name: 'site-survey', params: { uuid: data.uuid } }">{{ data.title }}</RowLink></strong>
          <Tag v-if="store.errorOf(data.uuid)" value="Refusée" severity="danger" class="tag" :title="store.errorOf(data.uuid)" />
          <Tag v-else-if="store.isPending(data.uuid)" value="À envoyer" severity="warn" class="tag" />
          <div v-if="data.address" class="muted small">{{ data.address }}</div>
        </template>
      </Column>
      <Column header="Client">
        <template #body="{ data }">
          {{ surveyClientLabel(data) }}
          <small v-if="!data.client_id && surveyClientLabel(data) !== '—'" class="muted"> (prospect)</small>
        </template>
      </Column>
      <Column header="Date" style="width: 8rem">
        <template #body="{ data }">{{ data.visited_at ? formatDate(data.visited_at) : '—' }}</template>
      </Column>
      <Column header="Lignes" style="width: 6rem">
        <template #body="{ data }">{{ surveyItemCount(data.nodes) }}</template>
      </Column>
      <Column header="Devis" style="width: 9rem">
        <template #body="{ data }">
          <RouterLink v-if="data.quote" :to="{ name: 'quote', params: { id: data.quote.id } }" @click.stop>{{ data.quote.number }}</RouterLink>
          <span v-else class="muted">—</span>
        </template>
      </Column>
    </DataTable>
  </div>
</template>

<style scoped>
.msg {
  margin-bottom: 0.75rem;
}

.toolbar {
  margin-bottom: 0.75rem;
}

.search {
  width: min(100%, 360px);
}

.tag {
  margin-left: 0.5rem;
}

.small {
  font-size: 0.85rem;
}

.clickable :deep(tbody tr) {
  cursor: pointer;
}
</style>
