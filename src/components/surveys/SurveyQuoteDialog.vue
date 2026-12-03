<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import Message from 'primevue/message'
import { useToast } from 'primevue/usetoast'
import { surveySections, type SiteSurvey } from '@dash4/shared'
import { api } from '@/services/api'
import { useSiteSurveysStore } from '@/stores/siteSurveys'
import { apiErrorMessage } from '@/utils/errors'

/** Aperçu du devis (sections et lignes tirées de la carte), puis création du brouillon de devis. */
const props = defineProps<{ survey: SiteSurvey }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ created: [survey: SiteSurvey] }>()
const store = useSiteSurveysStore()
const router = useRouter()
const toast = useToast()
const busy = ref(false)

const sections = computed(() => surveySections(props.survey.nodes))
const clientLabel = computed(
  () => props.survey.client?.name ?? props.survey.prospect.name ?? props.survey.prospect.contact_name ?? null,
)

async function generate(): Promise<void> {
  busy.value = true
  try {
    // La dernière version de la carte d'abord
    await store.save(props.survey)
    if (store.isPending(props.survey.uuid)) {
      toast.add({ severity: 'warn', summary: 'Pas de connexion', detail: store.errorOf(props.survey.uuid) ?? 'La carte sera envoyée au retour du réseau ; générez le devis ensuite.', life: 6000 })
      return
    }
    const result = await api.siteSurveys.quote(props.survey.uuid)
    emit('created', result.data)
    toast.add({ severity: 'success', summary: 'Devis créé', detail: result.message, life: 4000 })
    visible.value = false
    void router.push({ name: 'quote', params: { id: result.quote.id } })
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Devis non créé', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Dialog v-model:visible="visible" header="Générer le devis" modal :style="{ width: '640px' }" :breakpoints="{ '680px': '96vw' }">
    <Message v-if="survey.quote" severity="info" :closable="false" class="msg">
      Le devis {{ survey.quote.number }} a déjà été généré depuis cette visite : un nouveau brouillon sera créé.
    </Message>
    <p class="muted">
      Client : <strong>{{ clientLabel ?? 'à renseigner' }}</strong>
      <template v-if="!survey.client_id && clientLabel"> (fiche créée avec le devis)</template>
    </p>
    <Message v-if="!clientLabel" severity="warn" :closable="false" class="msg">
      Choisissez un client ou renseignez le prospect dans « Informations » avant de générer le devis.
    </Message>

    <p v-if="!sections.length" class="muted">
      Aucune ligne : donnez un article ou une quantité aux nœuds à chiffrer (les autres sont des branches, qui deviennent des sections).
    </p>
    <div v-for="s in sections" :key="s.title" class="section">
      <h3>{{ s.title }}</h3>
      <ul>
        <li v-for="l in s.lines" :key="l.id">
          <span class="qty">{{ l.quantity ?? 1 }}{{ l.unit ? ` ${l.unit}` : '' }}</span>
          <span class="grow">
            {{ l.article?.designation ?? (l.label || 'Sans titre') }}
            <small v-if="l.article && l.label && l.label !== l.article.designation" class="muted"> — {{ l.label }}</small>
            <small v-if="!l.article" class="muted"> (à chiffrer)</small>
          </span>
        </li>
      </ul>
    </div>
    <template #footer>
      <Button label="Annuler" severity="secondary" text @click="visible = false" />
      <Button label="Créer le devis" icon="pi pi-file-edit" :loading="busy" :disabled="!sections.length || !clientLabel" @click="generate" />
    </template>
  </Dialog>
</template>

<style scoped>
.msg {
  margin-bottom: 0.75rem;
}

.section h3 {
  font-size: 1rem;
  margin: 0.75rem 0 0.25rem;
}

.section ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

.section li {
  display: flex;
  gap: 0.75rem;
  padding: 0.25rem 0;
  border-bottom: 1px solid var(--p-content-border-color);
}

.qty {
  width: 4.5rem;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.grow {
  flex: 1;
}
</style>
