<script setup lang="ts">
import FormDialog from '@/components/FormDialog.vue'
import PageHero from '@/components/PageHero.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import SelectButton from 'primevue/selectbutton'
import Menu from 'primevue/menu'
import Tabs from 'primevue/tabs'
import TabList from 'primevue/tablist'
import Tab from 'primevue/tab'
import TabPanels from 'primevue/tabpanels'
import TabPanel from 'primevue/tabpanel'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import type { MenuItem } from 'primevue/menuitem'
import type { BadgeTemplate } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { apiErrorMessage } from '@/utils/errors'
import { badgeSource } from '@/utils/badges'
import ClientPicker, { type ClientOption } from '@/components/ClientPicker.vue'
import BadgeCard from '@/components/badges/BadgeCard.vue'
import BadgeHoldersPanel from '@/components/badges/BadgeHoldersPanel.vue'

/**
 * Badges d'identification : onglet Modèles (cartes avec aperçu ; un clic ouvre la page du modèle) et
 * onglet Personnes (l'annuaire). L'onglet ouvert reste dans l'adresse (`?onglet=personnes`).
 */
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const toast = useToast()
const confirm = useConfirm()

const tab = ref(route.query.onglet === 'personnes' ? 'people' : 'templates')
watch(tab, (t) => void router.replace({ query: { ...route.query, onglet: t === 'people' ? 'personnes' : undefined } }))

const templates = ref<BadgeTemplate[]>([])
const search = ref('')
const loading = ref(false)

async function load(): Promise<void> {
  loading.value = true
  try {
    templates.value = await api.badges.searchTemplates({ search: search.value || undefined })
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Chargement impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    loading.value = false
  }
}
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  clearTimeout(timer)
  timer = setTimeout(load, 300)
})
onMounted(load)

// --- Nouveau modèle ------------------------------------------------------------------------
const createOpen = ref(false)
const newName = ref('')
const newOrientation = ref<'landscape' | 'portrait'>('landscape')
const newClient = ref<ClientOption | null>(null)
const creating = ref(false)
function openCreate(): void {
  newName.value = ''
  newOrientation.value = 'landscape'
  newClient.value = null
  createOpen.value = true
}
async function create(): Promise<void> {
  creating.value = true
  try {
    const t = await api.badges.createTemplate({
      name: newName.value.trim(),
      orientation: newOrientation.value,
      client_id: newClient.value && typeof newClient.value === 'object' ? newClient.value.id : null,
      title: newClient.value && typeof newClient.value === 'object' ? newClient.value.name : null,
    })
    createOpen.value = false
    void router.push({ name: 'badge-template', params: { id: t.id } })
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Modèle non créé', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    creating.value = false
  }
}

// --- Menu d'une carte -----------------------------------------------------------------------
const menu = ref<InstanceType<typeof Menu> | null>(null)
const menuFor = ref<BadgeTemplate | null>(null)
const menuItems = computed<MenuItem[]>(() => [
  ...(auth.can('badges.templates') ? [{ label: 'Dupliquer', icon: 'pi pi-copy', command: () => void duplicate(menuFor.value!) }] : []),
  ...(auth.can('badges.delete') ? [{ label: 'Supprimer', icon: 'pi pi-trash', command: () => remove(menuFor.value!) }] : []),
])
function openMenu(event: Event, t: BadgeTemplate): void {
  menuFor.value = t
  menu.value?.toggle(event)
}
async function duplicate(t: BadgeTemplate): Promise<void> {
  try {
    const copy = await api.badges.duplicateTemplate(t.id)
    void router.push({ name: 'badge-template', params: { id: copy.id } })
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Duplication impossible', detail: apiErrorMessage(e), life: 5000 })
  }
}
function remove(t: BadgeTemplate): void {
  confirm.require({
    header: 'Supprimer le modèle',
    message: `Supprimer « ${t.name} » ? Ses badges (${t.active_badges_count ?? 0} en cours) gardent leur historique.`,
    icon: 'pi pi-exclamation-triangle',
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: async () => {
      try {
        await api.badges.removeTemplate(t.id)
        void load()
      } catch (e) {
        toast.add({ severity: 'error', summary: 'Suppression impossible', detail: apiErrorMessage(e), life: 5000 })
      }
    },
  })
}
</script>

<template>
  <div class="page">
    <PageHero title="Badges" subtitle="Modèles de badge par client, impression en carte ou en planche." icon="pi pi-id-card">
      <template #actions>
        <Button v-if="tab === 'templates' && auth.can('badges.templates')" label="Nouveau modèle" icon="pi pi-plus" @click="openCreate" />
      </template>
    </PageHero>

    <Tabs v-model:value="tab">
      <TabList>
        <Tab value="templates"><i class="pi pi-id-card" aria-hidden="true" /> Modèles ({{ templates.length }})</Tab>
        <Tab value="people"><i class="pi pi-users" aria-hidden="true" /> Personnes</Tab>
      </TabList>
      <TabPanels>
        <TabPanel value="templates">
          <div class="toolbar">
            <InputText v-model="search" placeholder="Rechercher un modèle ou un client" class="search" />
          </div>
          <div class="grid">
            <article v-for="t in templates" :key="t.id" class="tpl" tabindex="0" role="link" :aria-label="t.name" @click="router.push({ name: 'badge-template', params: { id: t.id } })" @keydown.enter.self="router.push({ name: 'badge-template', params: { id: t.id } })">
              <div class="thumb">
                <BadgeCard
                  :elements="t.front_layout"
                  :width-mm="t.width_mm"
                  :height-mm="t.height_mm"
                  :scale="t.orientation === 'portrait' ? 2 : 2.6"
                  :source="badgeSource(t)"
                  :background-url="t.background_url"
                  :logo-url="t.logo_url"
                />
              </div>
              <div class="info">
                <div class="title">
                  <strong>{{ t.name }}</strong>
                  <Button v-if="menuItems.length" icon="pi pi-ellipsis-v" text rounded size="small" severity="secondary" aria-label="Actions" @click.stop="openMenu($event, t)" />
                </div>
                <small class="muted">{{ [t.client?.name, t.project?.name].filter(Boolean).join(' · ') || 'Tous les clients' }}</small>
                <div class="tags">
                  <Tag :value="`${t.active_badges_count ?? 0} en cours`" severity="secondary" />
                  <Tag v-if="t.to_print_count" :value="`${t.to_print_count} à imprimer`" severity="warn" />
                  <Tag v-if="t.has_back" value="Recto verso" severity="info" />
                </div>
              </div>
            </article>
          </div>
          <p v-if="!templates.length && !loading" class="muted empty">
            Aucun modèle{{ search ? ' trouvé' : '' }}.
            <template v-if="auth.can('badges.templates') && !search">Créez-en un pour dessiner le badge, puis affectez-le à des personnes.</template>
          </p>
          <Menu ref="menu" :model="menuItems" popup />
        </TabPanel>
        <TabPanel value="people">
          <BadgeHoldersPanel />
        </TabPanel>
      </TabPanels>
    </Tabs>

    <FormDialog v-model:visible="createOpen" header="Nouveau modèle de badge" modal :style="{ width: '460px' }" :breakpoints="{ '500px': '96vw' }">
      <div class="form-grid">
        <div class="form-field form-field--full"><label for="nt-name">Nom</label><InputText id="nt-name" v-model="newName" placeholder="Badge chantier CBAO, Visiteur…" autofocus @keyup.enter="newName.trim() && create()" /></div>
        <div class="form-field form-field--full"><label for="nt-client">Client (facultatif)</label><ClientPicker v-model="newClient" input-id="nt-client" placeholder="Tous les clients" /></div>
        <div class="form-field form-field--full">
          <label>Orientation de la carte</label>
          <SelectButton v-model="newOrientation" :options="[{ value: 'landscape', label: 'Paysage' }, { value: 'portrait', label: 'Portrait' }]" option-label="label" option-value="value" :allow-empty="false" />
        </div>
      </div>
      <template #footer>
        <Button label="Annuler" severity="secondary" text @click="createOpen = false" />
        <Button label="Créer et dessiner" icon="pi pi-arrow-right" :loading="creating" :disabled="!newName.trim()" @click="create" />
      </template>
    </FormDialog>
  </div>
</template>

<style scoped>
.toolbar {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.search {
  width: 20rem;
  max-width: 100%;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 1rem;
}

.tpl {
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.75rem;
  background: var(--p-content-background);
  cursor: pointer;
  overflow: hidden;
  transition: box-shadow 0.15s, transform 0.15s;
}

.tpl:hover {
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
  transform: translateY(-2px);
}

.thumb {
  display: flex;
  justify-content: center;
  align-items: center;
  height: 190px;
  background: var(--p-content-hover-background);
  pointer-events: none;
}

.info {
  padding: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  margin-top: 0.25rem;
}

.empty {
  padding: 1rem 0;
}
</style>
