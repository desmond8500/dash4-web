<script setup lang="ts">
import RowLink from '@/components/RowLink.vue'
import FormDialog from '@/components/FormDialog.vue'
import PageHero from '@/components/PageHero.vue'
import ViewModeToggle from '@/components/ViewModeToggle.vue'
import CardGrid from '@/components/CardGrid.vue'
import { useViewMode } from '@/composables/useViewMode'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import DataTable, { type DataTableRowClickEvent } from 'primevue/datatable'
import Column from 'primevue/column'
import InputText from 'primevue/inputtext'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import Button from 'primevue/button'
import Textarea from 'primevue/textarea'
import Message from 'primevue/message'
import Tabs from 'primevue/tabs'
import TabList from 'primevue/tablist'
import Tab from 'primevue/tab'
import TabPanels from 'primevue/tabpanels'
import TabPanel from 'primevue/tabpanel'
import { useToast } from 'primevue/usetoast'
import { ApiError } from '@dash4/shared'
import type { Brand, Provider } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import ClientLogo from '@/components/ClientLogo.vue'
import ProviderFormDialog from '@/components/stock/ProviderFormDialog.vue'

/** Fournisseurs et marques ; chacun a sa fiche avec ses articles. */
const auth = useAuthStore()
const toast = useToast()
const router = useRouter()
const route = useRoute()

const tab = ref(route.query.tab === 'brands' ? 'brands' : 'providers')
const providers = ref<Provider[]>([])
const brands = ref<Brand[]>([])
const search = ref('')
const createOpen = ref(false)
const canCreate = computed(() => auth.canAny(['stock.create', 'purchases.create']))

const errorDetail = (e: unknown) => (e instanceof ApiError ? (Object.values(e.errors)[0]?.[0] ?? e.message) : (e as Error).message)

async function loadProviders(): Promise<void> {
  try {
    providers.value = (await api.providers.list({ search: search.value || undefined, per_page: 100 })).data
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Chargement impossible', detail: errorDetail(e), life: 5000 })
  }
}
async function loadBrands(): Promise<void> {
  brands.value = await api.brands.list(search.value || undefined).catch(() => [])
}
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  clearTimeout(timer)
  timer = setTimeout(() => void Promise.all([loadProviders(), loadBrands()]), 300)
})
watch(tab, (t) => void router.replace({ query: { tab: t } }))
onMounted(() => void Promise.all([loadProviders(), loadBrands()]))

const viewMode = useViewMode('providers')
const openProvider = (e: DataTableRowClickEvent) => router.push({ name: 'provider', params: { id: (e.data as Provider).id } })
const openBrand = (e: DataTableRowClickEvent) => router.push({ name: 'brand', params: { id: (e.data as Brand).id } })

// Nouvelle marque : fenêtre avec le nom (obligatoire), le site et une description ; la fiche s'ouvre ensuite (logo, liens…)
const brandOpen = ref(false)
const brandSaving = ref(false)
const brandForm = ref({ name: '', website: '', description: '' })
const brandErrors = ref<Record<string, string>>({})
function openBrandDialog(): void {
  // Ce qui est tapé dans la recherche sert de nom de départ
  brandForm.value = { name: search.value.trim(), website: '', description: '' }
  brandErrors.value = {}
  brandOpen.value = true
}
async function addBrand(): Promise<void> {
  if (!brandForm.value.name.trim()) {
    brandErrors.value = { name: 'Le nom de la marque est obligatoire.' }
    return
  }
  brandSaving.value = true
  brandErrors.value = {}
  try {
    const brand = await api.brands.create({
      name: brandForm.value.name.trim(),
      website: brandForm.value.website.trim() || null,
      description: brandForm.value.description.trim() || null,
    })
    brandOpen.value = false
    toast.add({ severity: 'success', summary: 'Marque ajoutée', detail: brand.name, life: 3000 })
    void router.push({ name: 'brand', params: { id: brand.id } })
  } catch (e) {
    if (e instanceof ApiError && Object.keys(e.errors).length) {
      brandErrors.value = Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [k, v[0] ?? '']))
    } else {
      toast.add({ severity: 'error', summary: 'Marque refusée', detail: errorDetail(e), life: 5000 })
    }
  } finally {
    brandSaving.value = false
  }
}
</script>

<template>
  <div class="page">
    <PageHero title="Fournisseurs et marques" subtitle="Vos fournisseurs, leurs contacts, et les marques du catalogue." icon="pi pi-truck">
      <template #actions>
        <ViewModeToggle v-model="viewMode" class="view-toggle" />
        <Button v-if="canCreate && tab === 'providers'" label="Nouveau fournisseur" icon="pi pi-plus" @click="createOpen = true" />
        <Button v-if="canCreate && tab === 'brands'" label="Nouvelle marque" icon="pi pi-plus" @click="openBrandDialog" />
      </template>
    </PageHero>

    <IconField class="search">
      <InputIcon class="pi pi-search" />
      <InputText v-model="search" :placeholder="tab === 'providers' ? 'Nom, contact, téléphone' : 'Nom de la marque'" />
    </IconField>

    <Tabs v-model:value="tab">
      <TabList>
        <Tab value="providers">Fournisseurs</Tab>
        <Tab value="brands">Marques</Tab>
      </TabList>
      <TabPanels>
        <TabPanel value="providers">
          <CardGrid
            v-if="viewMode === 'cards'"
            :items="providers"
            empty-text="Aucun fournisseur."
            @open="(p) => router.push({ name: 'provider', params: { id: p.id } })"
          >
            <template #card="{ item }">
              <div class="card-head">
                <ClientLogo :name="item.name" :url="item.logo_url" :size="44" />
                <div>
                  <span class="card-title">{{ item.name }}</span>
                  <span class="card-sub">{{ item.contact_name ?? 'Fournisseur' }}</span>
                </div>
              </div>
              <div class="card-meta">
                <span v-if="item.phone"><i class="pi pi-phone" aria-hidden="true" /> {{ item.phone }}</span>
                <span v-if="item.email"><i class="pi pi-envelope" aria-hidden="true" /> {{ item.email }}</span>
                <span v-if="item.latitude !== null"><i class="pi pi-map-marker" aria-hidden="true" /> Position enregistrée</span>
              </div>
              <div class="card-foot"><span class="muted"><i class="pi pi-box" aria-hidden="true" /> {{ item.articles_count ?? 0 }} article(s)</span></div>
            </template>
          </CardGrid>
          <DataTable v-else :value="providers" data-key="id" row-hover class="clickable" @row-click="openProvider">
            <template #empty>Aucun fournisseur.</template>
            <Column style="width: 3.5rem"><template #body="{ data }"><ClientLogo :name="data.name" :url="data.logo_url" :size="36" /></template></Column>
            <Column header="Nom">
              <template #body="{ data }">
                <strong><RowLink :to="{ name: 'provider', params: { id: data.id } }">{{ data.name }}</RowLink></strong>
                <i v-if="data.latitude !== null" class="pi pi-map-marker muted located" title="Position enregistrée" />
              </template>
            </Column>
            <Column header="Contact">
              <template #body="{ data }">
                {{ data.contact_name ?? '' }}
                <div class="muted small">{{ [data.phone, data.email].filter(Boolean).join(' · ') }}</div>
              </template>
            </Column>
            <Column header="Articles" field="articles_count" style="width: 7rem" />
          </DataTable>
        </TabPanel>
        <TabPanel value="brands">
          <CardGrid
            v-if="viewMode === 'cards'"
            :items="brands"
            min-width="14rem"
            empty-text="Aucune marque."
            @open="(b) => router.push({ name: 'brand', params: { id: b.id } })"
          >
            <template #card="{ item }">
              <div class="card-head">
                <ClientLogo :name="item.name" :url="item.logo_url" :size="44" />
                <div>
                  <span class="card-title">{{ item.name }}</span>
                  <span v-if="item.website" class="card-sub">{{ item.website }}</span>
                </div>
              </div>
              <div class="card-foot"><span class="muted"><i class="pi pi-box" aria-hidden="true" /> {{ item.articles_count ?? 0 }} article(s)</span></div>
            </template>
          </CardGrid>
          <DataTable v-else :value="brands" data-key="id" row-hover class="clickable" @row-click="openBrand">
            <template #empty>Aucune marque.</template>
            <Column style="width: 3.5rem"><template #body="{ data }"><ClientLogo :name="data.name" :url="data.logo_url" :size="36" /></template></Column>
            <Column header="Marque">
              <template #body="{ data }">
                <strong><RowLink :to="{ name: 'brand', params: { id: data.id } }">{{ data.name }}</RowLink></strong>
                <div v-if="data.website" class="muted small">{{ data.website }}</div>
              </template>
            </Column>
            <Column header="Articles" field="articles_count" style="width: 7rem" />
          </DataTable>
        </TabPanel>
      </TabPanels>
    </Tabs>

    <ProviderFormDialog v-model:visible="createOpen" @saved="(p) => router.push({ name: 'provider', params: { id: p.id } })" />
    <FormDialog v-model:visible="brandOpen" header="Nouvelle marque" modal :style="{ width: '480px', maxWidth: '95vw' }">
      <form id="brand-form" class="brand-form" @submit.prevent="addBrand">
        <label for="brand-name">Nom *</label>
        <InputText id="brand-name" v-model="brandForm.name" autofocus :invalid="!!brandErrors.name" placeholder="Hikvision, Legrand…" />
        <small v-if="brandErrors.name" class="error">{{ brandErrors.name }}</small>
        <label for="brand-website">Site web</label>
        <InputText id="brand-website" v-model="brandForm.website" :invalid="!!brandErrors.website" placeholder="https://…" />
        <small v-if="brandErrors.website" class="error">{{ brandErrors.website }}</small>
        <label for="brand-description">Description</label>
        <Textarea id="brand-description" v-model="brandForm.description" rows="3" auto-resize />
        <Message severity="secondary" size="small" :closable="false">Le logo, les liens et les documents s'ajoutent ensuite sur la fiche de la marque.</Message>
      </form>
      <template #footer>
        <Button label="Annuler" text severity="secondary" @click="brandOpen = false" />
        <Button type="submit" form="brand-form" label="Ajouter la marque" icon="pi pi-check" :loading="brandSaving" />
      </template>
    </FormDialog>
  </div>
</template>

<style scoped>
.back {
  color: var(--p-text-muted-color);
  text-decoration: none;
  font-size: 0.9rem;
}

.search {
  max-width: 24rem;
}

.brand-form {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.brand-form label {
  font-weight: 600;
  margin-top: 0.4rem;
}

.brand-form .error {
  color: var(--danger-text);
}

.clickable :deep(tbody tr) {
  cursor: pointer;
}

.located {
  margin-left: 0.375rem;
}

.small {
  font-size: 0.8rem;
}
</style>
