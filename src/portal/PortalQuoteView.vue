<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import { formatMoney, type PortalQuote } from '@dash4/shared'
import MessageThread from '@/components/portal/MessageThread.vue'
import { apiErrorMessage } from '@/utils/errors'
import { formatDate } from '@/utils/projects'
import { quoteTag } from './portal'
import { currency, portalApi } from './session'
import PortalFileButton from './PortalFileButton.vue'
import PortalQuoteSections from './PortalQuoteSections.vue'
import './portal.css'

const props = defineProps<{ id: string }>()
const toast = useToast()
const quote = ref<PortalQuote | null>(null)
const error = ref<string | null>(null)
const money = (v: number) => formatMoney(v, currency.value)
const hasLines = computed(() => quote.value?.sections.some((s) => s.lines.length))

watch(() => props.id, async (id) => {
  quote.value = null
  error.value = null
  try {
    quote.value = await portalApi.portal.quote(Number(id))
  } catch (e) {
    error.value = apiErrorMessage(e)
  }
}, { immediate: true })

async function ask(body: string): Promise<boolean> {
  if (!quote.value) return false
  try {
    quote.value.messages = await portalApi.portal.ask(quote.value.id, body)
    toast.add({ severity: 'success', summary: 'Question envoyée', life: 3000 })
    return true
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Question non envoyée', detail: apiErrorMessage(e), life: 5000 })
    return false
  }
}
</script>

<template>
  <div class="portal-page">
    <RouterLink :to="{ name: 'portal-home' }"><i class="pi pi-arrow-left" aria-hidden="true" /> Accueil</RouterLink>
    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <p v-else-if="!quote" class="muted">Chargement…</p>
    <template v-else>
      <section class="portal-card head">
        <div class="grow">
          <Tag v-bind="quoteTag(quote.status)" />
          <h1>{{ quote.title }}</h1>
          <p class="muted">
            Devis {{ quote.number }} du {{ formatDate(quote.issued_at) }}<template v-if="quote.valid_until"> · valable jusqu'au {{ formatDate(quote.valid_until) }}</template>
            <template v-if="quote.project"> · <RouterLink v-if="quote.project.visible !== false" :to="{ name: 'portal-project', params: { id: quote.project.id } }">{{ quote.project.name }}</RouterLink><template v-else>{{ quote.project.name }}</template></template>
          </p>
        </div>
        <PortalFileButton kind="quotes" :id="quote.id" :name="`Devis ${quote.number}`" label="Voir le PDF" />
      </section>

      <section class="portal-card">
        <PortalQuoteSections :sections="quote.sections" />
        <p v-if="!hasLines" class="muted">Le détail de ce devis est dans son PDF.</p>
        <dl class="totals">
          <template v-if="quote.discount_amount || quote.tax.amount"><dt>Sous-total</dt><dd>{{ money(quote.subtotal) }}</dd></template>
          <template v-if="quote.discount_amount"><dt>Remise</dt><dd>− {{ money(quote.discount_amount) }}</dd></template>
          <template v-if="quote.tax.amount"><dt>{{ quote.tax.label }}</dt><dd>{{ quote.total < quote.subtotal - quote.discount_amount ? '− ' : '' }}{{ money(Math.abs(quote.tax.amount)) }}</dd></template>
          <dt class="grand">Total</dt><dd class="grand">{{ money(quote.total) }}</dd>
        </dl>
      </section>

      <section v-for="g in quote.grouped_quotes" :key="g.id" class="portal-card">
        <h2>{{ g.title }}</h2>
        <p class="muted number">Devis {{ g.number }}</p>
        <PortalQuoteSections :sections="g.sections" />
        <dl class="totals">
          <template v-if="g.discount_amount"><dt>Sous-total</dt><dd>{{ money(g.subtotal) }}</dd><dt>Remise</dt><dd>− {{ money(g.discount_amount) }}</dd></template>
          <dt class="grand">Montant HT</dt><dd class="grand">{{ money(g.subtotal - g.discount_amount) }}</dd>
        </dl>
      </section>

      <section class="portal-card">
        <h2>Une question sur ce devis ?</h2>
        <MessageThread :messages="quote.messages" as-client :send="ask" placeholder="Votre question…" />
      </section>
    </template>
  </div>
</template>

<style scoped>
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem;
}

.grow {
  flex: 1 1 18rem;
  min-width: 0;
  overflow-wrap: anywhere;
}

.head h1 {
  margin: 0.5rem 0;
}

.head p {
  margin: 0;
}

.number {
  margin: -0.5rem 0 1rem;
}

.totals {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 0.375rem 1.5rem;
  margin: 1.25rem 0 0;
  padding-top: 1rem;
  border-top: 2px solid var(--p-content-border-color);
  text-align: right;
}

.totals dd {
  margin: 0;
  white-space: nowrap;
}

.grand {
  font-size: 1.125rem;
  font-weight: 700;
}
</style>
