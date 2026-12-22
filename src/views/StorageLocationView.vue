<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Card from 'primevue/card'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import MarkdownEditor from '@/components/MarkdownEditor.vue'
import ToggleSwitch from 'primevue/toggleswitch'
import ProgressSpinner from 'primevue/progressspinner'
import { useToast } from 'primevue/usetoast'
import { possibleParents } from '@dash4/shared'
import type { StorageLocation, StorageLocationDetail, StorageLocationPayload } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { apiErrorMessage } from '@/utils/errors'
import ArticleList from '@/components/stock/ArticleList.vue'
import { formatQty } from '@/utils/stock'

/** Un emplacement : où il est rangé, ce qu'il contient (sous-emplacements et articles). */
const props = defineProps<{ id: string }>()
const auth = useAuthStore()
const toast = useToast()
const router = useRouter()
const location = ref<StorageLocationDetail | null>(null)
const all = ref<StorageLocation[]>([])
const form = ref({ name: '', code: '', description: '' })
const child = ref({ name: '', code: '' })
const nested = ref(true)
const loading = ref(true)

function set(l: StorageLocationDetail): void {
  location.value = l
  form.value = { name: l.name, code: l.code ?? '', description: l.description ?? '' }
}
async function load(): Promise<void> {
  loading.value = true
  try {
    set(await api.storageLocations.get(Number(props.id)))
  } catch {
    location.value = null
  } finally {
    loading.value = false
  }
  if (location.value?.can.update) {
    try {
      all.value = await api.storageLocations.list(true)
    } catch (e) {
      toast.add({ severity: 'error', summary: 'Emplacements indisponibles', detail: apiErrorMessage(e), life: 5000 })
    }
  }
}
watch(() => props.id, load, { immediate: true })

/** Parents possibles : pas lui-même ni un de ses sous-emplacements. */
const parents = computed(() => [{ id: null, path: 'À la racine (aucun)' }, ...possibleParents(all.value, location.value?.id ?? null)])

async function save(payload: StorageLocationPayload): Promise<void> {
  try {
    set(await api.storageLocations.update(location.value!.id, payload))
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Modification impossible', detail: apiErrorMessage(e), life: 5000 })
    set(location.value!)
  }
}

async function addChild(): Promise<void> {
  try {
    await api.storageLocations.create({ name: child.value.name.trim(), code: child.value.code.trim() || null, parent_id: location.value!.id })
    child.value = { name: '', code: '' }
    await load()
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Emplacement refusé', detail: apiErrorMessage(e), life: 5000 })
  }
}

async function remove(): Promise<void> {
  const parent = location.value!.parent_id
  try {
    await api.storageLocations.remove(location.value!.id)
    void router.push(parent ? { name: 'storage-location', params: { id: parent } } : { name: 'storage-locations' })
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Suppression impossible', detail: apiErrorMessage(e), life: 5000 })
  }
}
const removeBlocked = computed(() =>
  location.value?.children_count ? 'Des emplacements sont rangés dedans' : location.value?.articles_count ? 'Des articles sont rangés ici' : '',
)
</script>

<template>
  <div class="page">
    <div v-if="loading && !location" class="center"><ProgressSpinner /></div>
    <div v-else-if="!location" class="center">
      <p>Cet emplacement n'existe pas ou a été supprimé.</p>
      <RouterLink :to="{ name: 'storage-locations' }">Retour aux emplacements</RouterLink>
    </div>
    <template v-else>
      <section class="record-hero">
        <nav class="crumbs" aria-label="Emplacements parents">
          <RouterLink :to="{ name: 'storage-locations' }">Emplacements</RouterLink>
          <template v-for="a in location.ancestors" :key="a.id">
            <i class="pi pi-angle-right" aria-hidden="true" />
            <RouterLink :to="{ name: 'storage-location', params: { id: a.id } }">{{ a.name }}</RouterLink>
          </template>
        </nav>
        <div class="page-header">
          <h1><i :class="location.children_count ? 'pi pi-folder' : 'pi pi-map-marker'" aria-hidden="true" /> {{ location.name }}</h1>
          <Button v-if="location.can.delete" icon="pi pi-trash" severity="danger" outlined aria-label="Supprimer" :disabled="!!removeBlocked" :title="removeBlocked" @click="remove" />
        </div>
      </section>
      <Card>
        <template #content>
          <div class="form-grid">
            <div class="form-field"><label for="l-name">Nom</label><InputText id="l-name" v-model="form.name" :disabled="!location.can.update" @change="form.name.trim() && save({ name: form.name.trim() })" /></div>
            <div class="form-field"><label for="l-code">Code</label><InputText id="l-code" v-model="form.code" :disabled="!location.can.update" @change="save({ code: form.code.trim() || null })" /></div>
            <div v-if="location.can.update" class="form-field form-field--full">
              <label for="l-parent">Rangé dans</label>
              <Select
                input-id="l-parent"
                :model-value="location.parent_id"
                :options="parents"
                option-label="path"
                option-value="id"
                filter
                @update:model-value="(v: number | null) => v !== location!.parent_id && save({ parent_id: v })"
              />
            </div>
            <div class="form-field form-field--full"><label for="l-desc">Description</label><MarkdownEditor id="l-desc" v-model="form.description" rows="2" auto-resize :disabled="!location.can.update" @change="save({ description: form.description.trim() || null })" /></div>
            <label v-if="location.can.update" class="switch"><ToggleSwitch :model-value="location.is_active" @update:model-value="(v: boolean) => save({ is_active: v })" /> Emplacement actif</label>
          </div>
          <p class="muted">
            Ici : {{ location.articles_count }} article(s) · {{ formatQty(location.units) }} pièce(s)
            <template v-if="location.children_count"> — avec le contenu : {{ location.total_articles_count }} article(s) · {{ formatQty(location.total_units) }} pièce(s)</template>
          </p>
        </template>
      </Card>

      <h2>Emplacements dedans <span v-if="location.children.length" class="count">{{ location.children.length }}</span></h2>
      <div v-if="location.children.length" class="cards">
        <RouterLink v-for="c in location.children" :key="c.id" :to="{ name: 'storage-location', params: { id: c.id } }" class="card" :class="{ inactive: !c.is_active }">
          <span class="title"><i :class="c.children_count ? 'pi pi-folder' : 'pi pi-map-marker'" aria-hidden="true" /> {{ c.name }}<span v-if="c.code" class="muted"> · {{ c.code }}</span></span>
          <strong>{{ c.total_articles_count }} article(s)</strong>
          <small class="muted">
            {{ formatQty(c.total_units) }} pièce(s)<template v-if="c.children_count"> · {{ c.children_count }} emplacement(s) dedans</template><template v-if="!c.is_active"> · inactif</template>
          </small>
        </RouterLink>
      </div>
      <p v-else class="muted">Aucun emplacement rangé dans celui-ci.</p>
      <form v-if="auth.can('stock.create')" class="add" @submit.prevent="addChild">
        <InputText v-model="child.name" placeholder="Nouvel emplacement dedans (étagère, bac…)" class="name" />
        <InputText v-model="child.code" placeholder="Code (facultatif)" class="code" />
        <Button type="submit" label="Ajouter" icon="pi pi-plus" severity="secondary" :disabled="!child.name.trim()" />
      </form>

      <div class="articles-head">
        <h2>Articles rangés</h2>
        <label v-if="location.children_count" class="switch"><ToggleSwitch v-model="nested" /> Avec ceux des emplacements dedans</label>
      </div>
      <ArticleList :key="`${location.id}-${nested}`" :filters="{ storage_location_id: location.id, nested: nested && location.children_count > 0 }" />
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

.crumbs {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.4rem;
  font-size: 0.9rem;
  margin-bottom: 0.25rem;
}

.crumbs a {
  color: var(--p-text-muted-color);
  text-decoration: none;
}

.crumbs a:hover {
  text-decoration: underline;
}

.crumbs .pi {
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
}

.switch {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 0.75rem;
}

.card {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.875rem 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  background: var(--p-content-background);
  color: inherit;
  text-decoration: none;
}

.card.inactive {
  opacity: 0.6;
}

.title {
  font-weight: 600;
}

.add {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-top: 0.75rem;
}

.add .name {
  min-width: 18rem;
}

.add .code {
  width: 9rem;
}

.articles-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}
</style>
