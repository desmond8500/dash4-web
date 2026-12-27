<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import { formatMoney, isPriceStale } from '@dash4/shared'
import type { ArticleOffer } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { apiErrorMessage } from '@/utils/errors'
import RowLink from '@/components/RowLink.vue'
import { formatQty } from '@/utils/stock'

/** Articles que vend un fournisseur (offres), qu'il en soit le principal ou non : référence chez lui, prix, délai. */
const props = defineProps<{ providerId: number }>()
const emit = defineEmits<{ count: [n: number] }>()
const auth = useAuthStore()
const toast = useToast()
const canPrices = computed(() => auth.can('costs.view'))

const offers = ref<ArticleOffer[]>([])
const loading = ref(false)

async function load(): Promise<void> {
  loading.value = true
  try {
    offers.value = await api.articleOffers.forProvider(props.providerId)
    emit('count', offers.value.length)
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Offres indisponibles', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    loading.value = false
  }
}
watch(() => props.providerId, load, { immediate: true })

const formatDate = (d: string | null | undefined) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('fr-FR') : '')
</script>

<template>
  <div class="panel">
    <p class="muted small">Tous les articles que ce fournisseur vend, qu'il en soit le fournisseur principal ou non.</p>
    <p v-if="loading && !offers.length" class="muted">Chargement…</p>
    <p v-else-if="!offers.length" class="muted">Aucun article.</p>
    <div v-else class="table-scroll">
      <table class="list">
        <thead>
          <tr>
            <th>Article</th>
            <th>Réf. fournisseur</th>
            <th v-if="canPrices" class="num">Prix</th>
            <th v-if="canPrices" class="num">Dernier prix payé</th>
            <th class="num">Délai</th>
            <th class="num">En stock</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="o in offers" :key="o.id" :class="{ inactive: !o.is_active }">
            <td>
              <RowLink :to="{ name: 'article', params: { id: o.article_id }, query: { onglet: 'fournisseurs' } }">{{ o.article?.designation ?? '—' }}</RowLink>
              <Tag v-if="o.is_preferred" value="Principal" severity="success" class="tag" />
              <Tag v-if="!o.is_active" value="Inactif" severity="secondary" class="tag" />
            </td>
            <td>{{ o.provider_reference ?? o.article?.reference ?? '' }}</td>
            <td v-if="canPrices" class="num">
              <template v-if="o.unit_cost != null">
                {{ formatMoney(o.unit_cost) }}
                <div class="small" :class="isPriceStale(o.price_updated_at) ? 'stale' : 'muted'">{{ o.price_updated_at ? `au ${formatDate(o.price_updated_at)}` : 'sans date' }}</div>
              </template>
            </td>
            <td v-if="canPrices" class="num">
              <template v-if="o.last_purchase_cost != null">
                {{ formatMoney(o.last_purchase_cost) }}
                <div class="muted small">{{ formatDate(o.last_purchased_at) }}</div>
              </template>
            </td>
            <td class="num">{{ o.lead_time_days != null ? `${o.lead_time_days} j` : '' }}</td>
            <td class="num">
              <span :class="{ low: o.article?.is_low }">{{ o.article ? formatQty(o.article.quantity) : '' }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.tag {
  margin-left: 0.4rem;
  font-size: 0.75rem;
}

tr.inactive td {
  opacity: 0.6;
}

.stale,
.low {
  color: var(--warning-text);
}

.table-scroll {
  overflow-x: auto;
}
</style>
