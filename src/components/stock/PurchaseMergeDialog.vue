<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import { useToast } from 'primevue/usetoast'
import { formatMoney, type Purchase } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { useAuthStore } from '@/stores/auth'
import { formatDate } from '@/utils/projects'

/**
 * Fusionner dans un achat en brouillon d'autres brouillons du même fournisseur :
 * leurs lignes, notes, documents et commentaires le rejoignent, puis ils partent à la corbeille.
 */
const visible = defineModel<boolean>('visible', { required: true })
const props = defineProps<{ purchase: Purchase }>()
const emit = defineEmits<{ merged: [purchase: Purchase] }>()
const toast = useToast()
const auth = useAuthStore()

const loading = ref(false)
const saving = ref(false)
const error = ref<string | null>(null)
const candidates = ref<Purchase[]>([])
const selected = ref<number[]>([])

watch(visible, async (open) => {
  if (!open) return
  loading.value = true
  error.value = null
  try {
    const list = await api.purchases.list({ status: 'draft', provider_id: props.purchase.provider_id, per_page: 100 })
    candidates.value = list.data.filter((p) => p.id !== props.purchase.id && p.can.edit)
    selected.value = candidates.value.map((p) => p.id)
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
})

const showCosts = computed(() => auth.can('costs.view'))

async function submit(): Promise<void> {
  saving.value = true
  try {
    const merged = await api.purchases.merge(props.purchase.id, selected.value)
    toast.add({
      severity: 'success',
      summary: `${selected.value.length} achat${selected.value.length > 1 ? 's' : ''} fusionné${selected.value.length > 1 ? 's' : ''} dans ${merged.number}`,
      life: 4000,
    })
    emit('merged', merged)
    visible.value = false
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Fusion impossible', detail: apiErrorMessage(e), life: 6000 })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog v-model:visible="visible" :header="`Fusionner dans ${props.purchase.number}`" modal :style="{ width: '640px', maxWidth: '96vw' }">
    <div v-if="loading" class="center"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
    <Message v-else-if="error" severity="warn" :closable="false">{{ error }}</Message>
    <template v-else>
      <p class="muted intro">
        Brouillons de <strong>{{ props.purchase.provider?.name }}</strong> à regrouper dans cet achat. Leurs lignes s'ajoutent
        (même article au même prix, ou même ligne de devis : quantités additionnées), avec leurs notes, documents et commentaires ;
        ils partent ensuite à la corbeille.
      </p>
      <Message v-if="!candidates.length" severity="info" :closable="false">Aucun autre brouillon chez ce fournisseur.</Message>
      <ul class="candidates">
        <li v-for="p in candidates" :key="p.id">
          <Checkbox v-model="selected" :value="p.id" :input-id="`merge-${p.id}`" />
          <label :for="`merge-${p.id}`">
            <strong>{{ p.number }}</strong>
            <span v-if="p.title"> — {{ p.title }}</span>
            <small class="muted">
              Créé le {{ formatDate(p.created_at) }}<template v-if="p.project"> · {{ p.project.name }}</template><template v-if="p.creator"> · {{ p.creator.full_name }}</template>
            </small>
          </label>
          <span v-if="showCosts && p.total !== undefined" class="amount">{{ formatMoney(p.total) }}</span>
          <RouterLink :to="{ name: 'purchase', params: { id: p.id } }" target="_blank" class="open" title="Ouvrir dans un nouvel onglet" aria-label="Ouvrir">
            <i class="pi pi-external-link" aria-hidden="true" />
          </RouterLink>
        </li>
      </ul>
    </template>

    <template #footer>
      <Button label="Annuler" text severity="secondary" @click="visible = false" />
      <Button
        :label="selected.length ? `Fusionner ${selected.length} achat${selected.length > 1 ? 's' : ''}` : 'Fusionner'"
        icon="pi pi-objects-column"
        :disabled="!selected.length"
        :loading="saving"
        @click="submit"
      />
    </template>
  </Dialog>
</template>

<style scoped>
.center {
  display: flex;
  justify-content: center;
  padding: 2rem;
}

.intro {
  margin-top: 0;
}

.candidates {
  list-style: none;
  margin: 0;
  padding: 0;
}

.candidates li {
  display: grid;
  grid-template-columns: auto 1fr auto auto;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0;
  border-top: 1px solid var(--p-content-border-color);
}

.candidates label {
  cursor: pointer;
}

.candidates small {
  display: block;
}

.amount {
  font-variant-numeric: tabular-nums;
}

.open {
  color: var(--p-text-muted-color);
}
</style>
