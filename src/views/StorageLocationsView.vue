<script setup lang="ts">
import PageHero from '@/components/PageHero.vue'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import InputText from 'primevue/inputtext'
import Button from 'primevue/button'
import Select from 'primevue/select'
import { useToast } from 'primevue/usetoast'
import { filterLocationTree } from '@dash4/shared'
import type { StorageLocation } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { apiErrorMessage } from '@/utils/errors'
import { formatQty } from '@/utils/stock'

/** Emplacements du magasin, imbriqués (magasin › armoire › étagère › bac), avec ce qui y est rangé. */
const auth = useAuthStore()
const toast = useToast()
const router = useRouter()
const locations = ref<StorageLocation[]>([])
const form = ref({ name: '', code: '', parent_id: null as number | null })
const search = ref('')
/** Branches repliées (id du parent). */
const folded = ref(new Set<number>())

async function load(): Promise<void> {
  try {
    locations.value = await api.storageLocations.list(true)
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Chargement impossible', detail: apiErrorMessage(e), life: 5000 })
  }
}
onMounted(load)

async function create(): Promise<void> {
  try {
    const location = await api.storageLocations.create({ name: form.value.name.trim(), code: form.value.code.trim() || null, parent_id: form.value.parent_id })
    form.value = { name: '', code: '', parent_id: form.value.parent_id }
    void router.push({ name: 'storage-location', params: { id: location.id } })
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Emplacement refusé', detail: apiErrorMessage(e), life: 5000 })
  }
}

const parents = computed(() => [{ id: null, path: 'À la racine (aucun)' }, ...locations.value.filter((l) => l.is_active)])

/** Lignes visibles : filtre (avec les parents gardés) et branches repliées. */
const rows = computed(() => {
  const list = filterLocationTree(locations.value, search.value)
  if (search.value.trim()) return list
  const byId = new Map(list.map((l) => [l.id, l]))
  return list.filter((l) => {
    for (let p = l.parent_id !== null ? byId.get(l.parent_id) : undefined; p; p = p.parent_id !== null ? byId.get(p.parent_id) : undefined) {
      if (folded.value.has(p.id)) return false
    }
    return true
  })
})

function toggle(id: number): void {
  const next = new Set(folded.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  folded.value = next
}
</script>

<template>
  <div class="page">
    <PageHero title="Emplacements" subtitle="Où chaque article est rangé : magasin, armoire, étagère, bac… les uns dans les autres." icon="pi pi-map-marker">
      <template #actions>
        <form v-if="auth.can('stock.create')" class="add" @submit.prevent="create">
          <InputText v-model="form.name" placeholder="Nouvel emplacement (étagère A, bac 3…)" class="name" />
          <Select v-model="form.parent_id" :options="parents" option-label="path" option-value="id" filter placeholder="Dans…" class="parent" aria-label="Rangé dans" />
          <InputText v-model="form.code" placeholder="Code (facultatif)" class="code" />
          <Button type="submit" label="Ajouter" icon="pi pi-plus" :disabled="!form.name.trim()" />
        </form>
      </template>
    </PageHero>
    <InputText v-model="search" placeholder="Chercher un emplacement (nom, chemin ou code)" class="search" />

    <div v-if="rows.length" class="tree">
      <div v-for="l in rows" :key="l.id" class="row" :class="{ inactive: !l.is_active }" :style="{ '--depth': l.depth }">
        <button v-if="l.children_count && !search.trim()" type="button" class="fold" :aria-label="folded.has(l.id) ? 'Déplier' : 'Replier'" @click="toggle(l.id)">
          <i :class="folded.has(l.id) ? 'pi pi-chevron-right' : 'pi pi-chevron-down'" aria-hidden="true" />
        </button>
        <span v-else class="fold" />
        <RouterLink :to="{ name: 'storage-location', params: { id: l.id } }" class="name-link">
          <i :class="l.children_count ? 'pi pi-folder' : 'pi pi-map-marker'" aria-hidden="true" />
          <span>{{ search.trim() && l.depth ? l.path : l.name }}</span>
          <span v-if="l.code" class="muted"> · {{ l.code }}</span>
        </RouterLink>
        <span class="counts">
          <strong>{{ l.articles_count }}</strong> article(s)
          <span v-if="l.total_articles_count !== l.articles_count" class="muted"> · {{ l.total_articles_count }} avec le contenu</span>
        </span>
        <small class="muted units">{{ formatQty(l.total_units) }} pièce(s)<template v-if="!l.is_active"> · inactif</template></small>
      </div>
    </div>
    <p v-else class="muted">Aucun emplacement. Ajoutez votre magasin, puis les armoires, étagères ou bacs qu'il contient, et rangez-y les articles depuis leur fiche.</p>
  </div>
</template>

<style scoped>
.add {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.name {
  min-width: 16rem;
}

.parent {
  min-width: 14rem;
  max-width: 22rem;
}

.code {
  width: 9rem;
}

.search {
  max-width: 24rem;
}

.tree {
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  background: var(--p-content-background);
  overflow: hidden;
}

.row {
  display: grid;
  grid-template-columns: 1.75rem minmax(0, 1fr) auto 9rem;
  align-items: center;
  gap: 0.5rem;
  padding: 0.55rem 1rem 0.55rem calc(0.5rem + var(--depth) * 1.5rem);
  border-bottom: 1px solid var(--p-content-border-color);
}

.row:last-child {
  border-bottom: none;
}

.row.inactive {
  opacity: 0.6;
}

.fold {
  width: 1.75rem;
  height: 1.75rem;
  border: none;
  background: none;
  color: var(--p-text-muted-color);
  cursor: pointer;
  padding: 0;
}

.name-link {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 600;
  color: inherit;
  text-decoration: none;
  min-width: 0;
}

.name-link:hover span:first-of-type {
  text-decoration: underline;
}

.counts {
  white-space: nowrap;
}

.units {
  text-align: right;
}

@media (max-width: 720px) {
  .row {
    grid-template-columns: 1.75rem minmax(0, 1fr);
  }
  .counts,
  .units {
    grid-column: 2;
  }
  .units {
    text-align: left;
  }
}
</style>
