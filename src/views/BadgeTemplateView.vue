<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import Tabs from 'primevue/tabs'
import TabList from 'primevue/tablist'
import Tab from 'primevue/tab'
import TabPanels from 'primevue/tabpanels'
import TabPanel from 'primevue/tabpanel'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import type { BadgeTemplate } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { apiErrorMessage } from '@/utils/errors'
import BadgeTemplateEditor from '@/components/badges/BadgeTemplateEditor.vue'
import TemplateBadgesPanel from '@/components/badges/TemplateBadgesPanel.vue'

/**
 * Page d'un modèle de badge : son dessin (éditeur libre, recto et verso) et les personnes qui ont ce badge
 * (affectation, états, impression). L'onglet ouvert reste dans l'adresse (`?onglet=personnes`).
 */
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const toast = useToast()

const template = ref<BadgeTemplate | null>(null)
const dirty = ref(false)
const tab = ref(route.query.onglet === 'personnes' ? 'people' : 'design')
watch(tab, (t) => void router.replace({ query: { ...route.query, onglet: t === 'people' ? 'personnes' : undefined } }))

async function load(): Promise<void> {
  try {
    template.value = await api.badges.template(Number(route.params.id))
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Modèle introuvable', detail: apiErrorMessage(e), life: 5000 })
    void router.replace({ name: 'badges' })
  }
}
onMounted(load)
watch(() => route.params.id, (id) => id && load())

/** Compteurs à jour après une affectation ou un changement d'état. */
async function refreshCounts(): Promise<void> {
  try {
    const t = await api.badges.template(Number(route.params.id))
    if (template.value) template.value = { ...template.value, active_badges_count: t.active_badges_count, to_print_count: t.to_print_count }
  } catch {
    // Compteurs indicatifs
  }
}
function onImages(t: BadgeTemplate): void {
  if (template.value) template.value = { ...template.value, logo_url: t.logo_url, background_url: t.background_url, back_background_url: t.back_background_url }
}

onBeforeRouteLeave(() => !dirty.value || window.confirm('Le dessin du modèle n\'est pas enregistré. Quitter quand même ?'))
</script>

<template>
  <div v-if="template" class="page">
    <RouterLink :to="{ name: 'badges' }" class="back"><i class="pi pi-arrow-left" /> Badges</RouterLink>
    <div class="page-header">
      <h1>{{ template.name }}</h1>
      <div class="tags">
        <Tag v-if="template.client" :value="template.client.name" severity="secondary" />
        <Tag v-if="template.project" :value="template.project.name" severity="secondary" />
        <Tag :value="template.orientation === 'portrait' ? 'Portrait' : 'Paysage'" severity="secondary" />
        <Tag v-if="template.has_back" value="Recto verso" severity="info" />
      </div>
    </div>
    <p v-if="template.description" class="muted">{{ template.description }}</p>

    <Tabs v-model:value="tab">
      <TabList>
        <Tab value="design"><i class="pi pi-palette" /> Dessin<span v-if="dirty" class="dot" title="Modifications non enregistrées" /></Tab>
        <Tab value="people">
          <i class="pi pi-users" /> Personnes ({{ template.active_badges_count ?? 0 }})
          <Tag v-if="template.to_print_count" :value="`${template.to_print_count} à imprimer`" severity="warn" class="count" />
        </Tab>
      </TabList>
      <TabPanels>
        <TabPanel value="design">
          <BadgeTemplateEditor
            :template="template"
            :readonly="!auth.can('badges.templates')"
            @saved="template = $event"
            @images="onImages"
            @dirty="dirty = $event"
          />
        </TabPanel>
        <TabPanel value="people">
          <TemplateBadgesPanel :template="template" @changed="refreshCounts" />
        </TabPanel>
      </TabPanels>
    </Tabs>
  </div>
</template>

<style scoped>
.back {
  color: var(--p-text-muted-color);
  text-decoration: none;
  font-size: 0.9rem;
}

.tags {
  display: flex;
  gap: 0.375rem;
  flex-wrap: wrap;
}

.dot {
  display: inline-block;
  width: 0.5rem;
  height: 0.5rem;
  margin-left: 0.375rem;
  border-radius: 50%;
  background: var(--p-orange-500, #f97316);
}

.count {
  margin-left: 0.375rem;
}
</style>
