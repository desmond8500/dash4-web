<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Checkbox from 'primevue/checkbox'
import ProgressBar from 'primevue/progressbar'
import ProgressSpinner from 'primevue/progressspinner'
import { useToast } from 'primevue/usetoast'
import { DASHBOARD_WIDGETS, formatMoney } from '@dash4/shared'
import type { DashboardData, DashboardLayout, DashboardWidgetKey } from '@dash4/shared'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { useClientRequestsStore } from '@/stores/clientRequests'
import { useSettingsStore } from '@/stores/settings'
import { formatDate } from '@/utils/projects'
import { barHeights, monthLabel, moveWidget, priorityAlerts, toggleWidget, trend } from '@/utils/dashboard'
import KpiCard from '@/components/dashboard/KpiCard.vue'
import DonutChart from '@/components/dashboard/DonutChart.vue'
import StatTile from '@/components/StatTile.vue'
import SelectButton from 'primevue/selectbutton'
import { DASHBOARD_STYLES, readDashboardStyle, saveDashboardStyle, siteBuckets, taskSplit, type DashboardStyle } from '@/utils/dashboard'
import QuoteCreateDialog from '@/components/quotes/QuoteCreateDialog.vue'
import TaskDialog from '@/components/tasks/TaskDialog.vue'
import ProjectFormDialog from '@/components/ProjectFormDialog.vue'
import siteIllustration from '@/assets/illustrations/site.webp'
import { apiErrorMessage } from '@/utils/errors'
import { vMasonry } from '@/directives/masonry'

/** Tableau de bord : widgets selon les droits du compte, dans l'ordre choisi par l'utilisateur. */
const auth = useAuthStore()
const requests = useClientRequestsStore()
const settings = useSettingsStore()
const router = useRouter()
const toast = useToast()

const data = ref<DashboardData | null>(null)
const loading = ref(true)
const loadFailed = ref(false)
const customizing = ref(false)
const draft = ref<DashboardLayout>({ order: [], hidden: [] })
const money = (v: number) => formatMoney(v, settings.currency())
const visible = computed(() => (data.value?.layout.order ?? []).filter((k) => data.value?.widgets[k] !== undefined))
const w = computed(() => data.value?.widgets ?? {})

async function load(): Promise<void> {
  loading.value = true
  loadFailed.value = false
  try {
    data.value = await api.dashboard.get()
  } catch (e) {
    loadFailed.value = true
    toast.add({ severity: 'error', summary: 'Chargement impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  void settings.load()
  void load()
})

function customize(): void {
  if (!data.value) return
  draft.value = { order: [...data.value.layout.order], hidden: [...data.value.layout.hidden] }
  customizing.value = true
}
async function saveLayout(): Promise<void> {
  data.value = await api.dashboard.saveLayout(draft.value)
  customizing.value = false
}
const greeting = computed(() => (new Date().getHours() < 18 ? 'Bonjour' : 'Bonsoir'))
const today = new Date().toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const alerts = computed(() => priorityAlerts(w.value))
const ALERTS_SHOWN = 6
const allAlerts = ref(false)
const shownAlerts = computed(() => (allAlerts.value ? alerts.value : alerts.value.slice(0, ALERTS_SHOWN)))
const pct = (v: number) => `${Math.round(v * 10) / 10} %`

// Disposition choisie (Accueil illustré, Cockpit, Compact), gardée dans le navigateur
const style = ref<DashboardStyle>(readDashboardStyle())
function setStyle(v: DashboardStyle): void {
  style.value = v
  saveDashboardStyle(v)
}
/** Widgets déjà montrés par le bandeau de chiffres et les graphiques du Cockpit : pas répétés en cartes. */
const COCKPIT_SHOWN = ['my_tasks', 'client_requests', 'revenue', 'sites', 'receivables', 'quotes']
const gridKeys = computed(() => (style.value === 'cockpit' ? visible.value.filter((k) => !COCKPIT_SHOWN.includes(k)) : visible.value))
const week = (() => {
  const d = new Date()
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7))
  return Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7)
})()

// Bandeau de chiffres (Cockpit et Compact) : un chiffre par widget visible
const strip = computed(() => {
  const list: { key: string; value: string | number; label: string; hint?: string; icon: string; tone: 'green' | 'gold' | 'red' | 'blue' | 'purple' | 'orange'; to: object }[] = []
  const v = w.value
  if (v.my_tasks) list.push({ key: 't', value: v.my_tasks.open, label: 'Tâches en cours', hint: v.my_tasks.overdue ? `${v.my_tasks.overdue} en retard` : `${v.my_tasks.today} aujourd'hui`, icon: 'pi pi-check-square', tone: v.my_tasks.overdue ? 'red' : 'green', to: { name: 'tasks', query: { mine: '1' } } })
  if (v.client_requests) list.push({ key: 'r', value: v.client_requests.open, label: 'Demandes à traiter', hint: v.client_requests.late ? `${v.client_requests.late} en retard` : undefined, icon: 'pi pi-comments', tone: v.client_requests.late ? 'orange' : 'green', to: { name: 'client-requests' } })
  if (v.quotes) list.push({ key: 'q', value: v.quotes.sent, label: 'Devis envoyés', hint: `${v.quotes.accepted_this_month} acceptés ce mois`, icon: 'pi pi-file-edit', tone: 'blue', to: { name: 'quotes' } })
  if (v.revenue) {
    const tr = trend(v.revenue.this_month, v.revenue.last_month)
    list.push({ key: 'e', value: money(v.revenue.this_month), label: 'Encaissé ce mois', hint: tr === null ? undefined : `${tr > 0 ? '+' : ''}${tr} % vs mois précédent`, icon: 'pi pi-wallet', tone: 'gold', to: { name: 'invoices' } })
  }
  if (v.receivables) list.push({ key: 'i', value: money(v.receivables.amount), label: 'Impayés', hint: `${v.receivables.count} facture(s)`, icon: 'pi pi-receipt', tone: v.receivables.overdue_count ? 'red' : 'purple', to: { name: 'invoices' } })
  if (v.stock) list.push({ key: 's', value: v.stock.low, label: 'Stock bas', hint: 'articles sous le seuil', icon: 'pi pi-box', tone: v.stock.low ? 'orange' : 'green', to: { name: 'stock', query: { low: '1' } } })
  return list
})
/** Montant court pour le haut des barres : « 1,45 M », « 278 k ». */
const shortMoney = (v: number) =>
  v >= 1_000_000 ? `${(v / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} M` : v >= 1000 ? `${Math.round(v / 1000)} k` : String(Math.round(v))
const sitesDonut = computed(() => (w.value.sites ? siteBuckets(w.value.sites.items) : null))
const tasksDonut = computed(() => (w.value.my_tasks ? taskSplit(w.value.my_tasks) : null))

// Actions rapides du bandeau : les fenêtres de création des pages Devis, Tâches et Projets
const quoteOpen = ref(false)
const taskOpen = ref(false)
const projectOpen = ref(false)
const quickActions = computed(() =>
  [
    { key: 'quote', label: 'Nouveau devis', icon: 'pi pi-file-edit', show: auth.can('quotes.create'), open: () => (quoteOpen.value = true) },
    { key: 'task', label: 'Créer une tâche', icon: 'pi pi-check-square', show: auth.can('tasks.create'), open: () => (taskOpen.value = true) },
    { key: 'project', label: 'Nouveau projet', icon: 'pi pi-briefcase', show: auth.can('projects.create'), open: () => (projectOpen.value = true) },
  ].filter((a) => a.show),
)
</script>

<template>
  <div class="page dash" :class="`dash--${style}`">
    <!-- Choix de la disposition et personnalisation -->
    <div class="dash-tools">
      <div v-if="style !== 'accueil'" class="dash-title">
        <h1>{{ greeting }} {{ auth.user?.firstname }},</h1>
        <span class="chip"><i class="pi pi-calendar" aria-hidden="true" /> Semaine {{ week }} · {{ today }}</span>
        <template v-if="settings.settings">
          <span class="chip">TVA {{ pct(settings.settings.vat_rate) }}</span>
          <span class="chip">BRS {{ pct(settings.settings.brs_rate) }}</span>
        </template>
      </div>
      <span class="grow" />
      <SelectButton
        :model-value="style"
        :options="DASHBOARD_STYLES"
        option-label="label"
        option-value="value"
        :allow-empty="false"
        aria-label="Disposition du tableau de bord"
        @update:model-value="setStyle"
      >
        <template #option="{ option }"><i :class="option.icon" aria-hidden="true" /> {{ option.label }}</template>
      </SelectButton>
      <Button label="Personnaliser" icon="pi pi-sliders-h" text size="small" :disabled="!data" @click="customize" />
      <Button v-if="style !== 'accueil' && auth.can('client_requests.create')" class="btn-gold" label="Demande" icon="pi pi-plus" size="small" @click="requests.openQuick()" />
    </div>

    <!-- Bandeau d'accueil (disposition « Accueil ») -->
    <section v-if="style === 'accueil'" class="hero">
      <div class="hero-text">
        <h1>{{ greeting }} {{ auth.user?.firstname }},</h1>
        <p class="hero-sub">Voici la synthèse de votre activité.</p>
        <div class="chips">
          <span class="chip"><i class="pi pi-calendar" aria-hidden="true" /> {{ today }}</span>
          <template v-if="settings.settings">
            <span class="chip"><i class="pi pi-percentage" aria-hidden="true" /> TVA {{ pct(settings.settings.vat_rate) }}</span>
            <span class="chip">BRS {{ pct(settings.settings.brs_rate) }}</span>
          </template>
        </div>
      </div>
      <img class="hero-illus" :src="siteIllustration" alt="" loading="lazy" />
      <div class="hero-actions">
        <Button v-if="auth.can('client_requests.create')" class="btn-gold hero-request" label="Nouvelle demande" icon="pi pi-plus" @click="requests.openQuick()" />
        <div v-if="quickActions.length" class="quick">
          <button v-for="a in quickActions" :key="a.key" type="button" class="quick-btn" @click="a.open()">
            <i :class="a.icon" aria-hidden="true" />
            <span>{{ a.label }}</span>
          </button>
        </div>
      </div>
    </section>

    <div v-if="loading && !data" class="center"><ProgressSpinner /></div>
    <p v-else-if="loadFailed && !data" class="muted">Le tableau de bord n'a pas pu être chargé. <Button label="Réessayer" link size="small" @click="load" /></p>
    <p v-else-if="!visible.length" class="muted">Rien à afficher. « Personnaliser » permet de réafficher les widgets masqués.</p>

    <!-- Bandeau de chiffres (Cockpit et Compact) -->
    <div v-if="style !== 'accueil' && strip.length" class="strip">
      <StatTile v-for="k in strip" :key="k.key" :value="k.value" :label="k.label" :hint="k.hint" :icon="k.icon" :tone="k.tone" clickable @click="router.push(k.to)" />
    </div>

    <!-- Graphiques du Cockpit -->
    <div v-if="style === 'cockpit' && data" v-masonry class="cockpit">
      <section v-if="w.revenue" class="panel panel--chart">
        <header class="panel-head"><i class="pi pi-chart-bar" aria-hidden="true" /><h2>Encaissements des 6 derniers mois</h2></header>
        <div class="bars tall" role="img" :aria-label="`Encaissements : ${w.revenue.series.map((m) => `${monthLabel(m.month)} ${money(m.amount)}`).join(', ')}`">
          <div v-for="(m, i) in w.revenue.series" :key="m.month" class="bar" :title="`${monthLabel(m.month)} : ${money(m.amount)}`">
            <span class="bar-val">{{ shortMoney(m.amount) }}</span>
            <div class="fill" :class="{ current: i === w.revenue.series.length - 1 }" :style="{ height: `${Math.max(barHeights(w.revenue.series.map((x) => x.amount))[i]! * 100, 2)}%` }" />
            <span>{{ monthLabel(m.month) }}</span>
          </div>
        </div>
      </section>
      <section v-if="sitesDonut" class="panel">
        <header class="panel-head"><i class="pi pi-building" aria-hidden="true" /><h2>Avancement des chantiers</h2></header>
        <DonutChart :parts="sitesDonut.parts" :center="`${sitesDonut.average} %`" caption="moyenne" />
      </section>
      <section v-if="tasksDonut" class="panel">
        <header class="panel-head"><i class="pi pi-chart-pie" aria-hidden="true" /><h2>Répartition de mes tâches</h2></header>
        <DonutChart :parts="tasksDonut" :center="String(w.my_tasks!.open)" caption="tâches" />
      </section>
      <section v-if="w.sites?.items.length" class="panel panel--wide">
        <header class="panel-head">
          <i class="pi pi-sitemap" aria-hidden="true" /><h2>Chantiers en cours</h2>
          <RouterLink :to="{ name: 'projects' }" class="see-all">Voir tous les projets <i class="pi pi-angle-right" aria-hidden="true" /></RouterLink>
        </header>
        <table class="sites-table">
          <thead><tr><th>Chantier</th><th>Systèmes</th><th>Avancement</th></tr></thead>
          <tbody>
            <tr v-for="p in w.sites.items" :key="p.id">
              <td><RouterLink :to="{ name: 'project', params: { id: p.id } }">{{ p.name }}</RouterLink></td>
              <td>{{ p.systems }}</td>
              <td class="progress-cell"><ProgressBar :value="p.progress" :show-value="false" class="site-bar" :aria-label="`Avancement de ${p.name}`" /><b>{{ p.progress }} %</b></td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>

    <div v-masonry class="grid">
      <!-- Alertes et actions prioritaires : tirées des widgets chargés -->
      <section v-if="alerts.length" class="alerts">
        <header class="alerts-head">
          <i class="pi pi-exclamation-triangle" aria-hidden="true" />
          <h2>Alertes et actions prioritaires</h2>
          <span class="alerts-count">{{ alerts.length }}</span>
        </header>
        <ul>
          <li v-for="a in shownAlerts" :key="a.key">
            <RouterLink :to="a.to" class="alert" :class="`alert--${a.tone}`">
              <span class="alert-count">{{ a.count }}</span>
              <span class="alert-label">{{ a.label }}</span>
              <i class="pi pi-angle-right" aria-hidden="true" />
            </RouterLink>
          </li>
        </ul>
        <Button
          v-if="alerts.length > ALERTS_SHOWN"
          :label="allAlerts ? 'Moins' : `Voir les ${alerts.length - ALERTS_SHOWN} autres`"
          :icon="allAlerts ? 'pi pi-angle-up' : 'pi pi-angle-down'"
          text
          size="small"
          class="alerts-more"
          @click="allAlerts = !allAlerts"
        />
      </section>

      <template v-for="key in gridKeys" :key="key">
        <KpiCard
          v-if="key === 'my_tasks' && w.my_tasks"
          title="Mes tâches"
          icon="pi pi-check-square"
          :value="w.my_tasks.open"
          label="en cours"
          :to="{ name: 'tasks', query: { mine: '1' } }"
          :details="[
            { value: w.my_tasks.overdue, label: 'en retard', tone: w.my_tasks.overdue ? 'danger' : 'muted' },
            { value: w.my_tasks.today, label: `aujourd'hui`, tone: w.my_tasks.today ? 'warn' : 'muted' },
            { value: Math.max(w.my_tasks.open - w.my_tasks.overdue - w.my_tasks.today, 0), label: 'à venir', tone: 'ok' },
          ]"
        >
          <ul v-if="w.my_tasks.items.length" class="items">
            <li v-for="t in w.my_tasks.items" :key="t.id">
              <RouterLink :to="{ name: 'task', params: { id: t.id } }">{{ t.title }}</RouterLink>
              <span :class="t.overdue ? 'danger-text' : 'muted'">{{ formatDate(t.due_date) }}</span>
            </li>
          </ul>
        </KpiCard>

        <KpiCard
          v-else-if="key === 'client_requests' && w.client_requests"
          title="Demandes clients"
          icon="pi pi-comments"
          :value="w.client_requests.open"
          label="à traiter"
          :to="{ name: 'client-requests' }"
          :details="[
            { value: w.client_requests.late, label: 'en retard (+2 j)', tone: w.client_requests.late ? 'danger' : 'muted' },
            { value: w.client_requests.reminders, label: 'rappels', tone: w.client_requests.reminders ? 'warn' : 'muted' },
            { value: w.client_requests.new, label: 'nouvelles', tone: 'ok' },
          ]"
        />

        <KpiCard
          v-else-if="key === 'revenue' && w.revenue"
          class="wide"
          title="Encaissements (ce mois)"
          icon="pi pi-wallet"
          tone="gold"
          :value="money(w.revenue.this_month)"
          :trend="trend(w.revenue.this_month, w.revenue.last_month)"
          :details="[{ value: money(w.revenue.invoiced_this_month), label: 'facturé ce mois', tone: 'ok' }]"
        >
          <div class="bars" role="img" :aria-label="`Encaissements des 6 derniers mois : ${w.revenue.series.map((m) => `${monthLabel(m.month)} ${money(m.amount)}`).join(', ')}`">
            <div v-for="(m, i) in w.revenue.series" :key="m.month" class="bar" :title="`${monthLabel(m.month)} : ${money(m.amount)}`">
              <div
                class="fill"
                :class="{ current: i === w.revenue.series.length - 1 }"
                :style="{ height: `${Math.max(barHeights(w.revenue.series.map((x) => x.amount))[i]! * 100, 2)}%` }"
              />
              <span>{{ monthLabel(m.month) }}</span>
            </div>
          </div>
        </KpiCard>

        <KpiCard
          v-else-if="key === 'receivables' && w.receivables"
          title="Factures impayées"
          icon="pi pi-receipt"
          tone="red"
          :value="money(w.receivables.amount)"
          :label="`${w.receivables.count} facture(s)`"
          :to="{ name: 'invoices' }"
          :details="[
            {
              value: w.receivables.overdue_count,
              label: `en retard · ${money(w.receivables.overdue_amount)}`,
              tone: w.receivables.overdue_count ? 'danger' : 'muted',
            },
          ]"
        />

        <KpiCard
          v-else-if="key === 'quotes' && w.quotes"
          title="Devis"
          icon="pi pi-file-edit"
          tone="blue"
          :value="w.quotes.sent"
          :label="w.quotes.sent_amount !== undefined ? `envoyés · ${money(w.quotes.sent_amount)}` : 'envoyés'"
          :to="{ name: 'quotes' }"
          :details="[
            { value: w.quotes.accepted_this_month, label: 'acceptés ce mois', tone: 'ok' },
            { value: w.quotes.drafts, label: 'brouillons', tone: 'muted' },
          ]"
        />

        <KpiCard
          v-else-if="key === 'team_tasks' && w.team_tasks"
          title="Activité de l'équipe"
          icon="pi pi-users"
          :value="w.team_tasks.open"
          label="tâches ouvertes"
          :to="{ name: 'tasks' }"
          :details="[
            { value: w.team_tasks.overdue, label: 'en retard', tone: w.team_tasks.overdue ? 'danger' : 'muted' },
            { value: w.team_tasks.blocked, label: 'bloquées', tone: w.team_tasks.blocked ? 'warn' : 'muted' },
            { value: w.team_tasks.unassigned, label: 'sans personne', tone: w.team_tasks.unassigned ? 'warn' : 'muted' },
          ]"
        />

        <KpiCard
          v-else-if="key === 'sites' && w.sites"
          title="Chantiers"
          icon="pi pi-building"
          :value="w.sites.items.length"
          label="suivis"
          :to="{ name: 'projects' }"
        >
          <p v-if="!w.sites.items.length" class="muted">Aucun chantier suivi.</p>
          <ul v-else class="sites">
            <li v-for="p in w.sites.items" :key="p.id">
              <RouterLink :to="{ name: 'project', params: { id: p.id } }" class="site-name">{{ p.name }}</RouterLink>
              <ProgressBar :value="p.progress" :show-value="false" class="site-bar" :aria-label="`Avancement de ${p.name}`" />
              <b class="site-pct">{{ p.progress }} %</b>
            </li>
          </ul>
        </KpiCard>

        <KpiCard
          v-else-if="key === 'contracts' && w.contracts"
          title="Contrats"
          icon="pi pi-file-check"
          tone="purple"
          :value="w.contracts.active"
          label="en cours"
          :to="{ name: 'contracts' }"
          :details="[
            { value: w.contracts.due, label: 'à facturer', tone: w.contracts.due ? 'warn' : 'muted', to: { name: 'contracts', query: { filtre: 'due' } } },
            { value: w.contracts.ending, label: 'échéance proche', tone: w.contracts.ending ? 'danger' : 'muted' },
          ]"
        />

        <KpiCard
          v-else-if="key === 'expenses' && w.expenses"
          title="Dépenses"
          icon="pi pi-money-bill"
          tone="gold"
          :value="w.expenses.to_validate ?? w.expenses.my_submitted"
          :label="w.expenses.to_validate !== undefined ? 'à valider' : 'en attente'"
          :to="{ name: 'expenses' }"
          :details="[
            ...(w.expenses.to_reimburse !== undefined ? [{ value: w.expenses.to_reimburse, label: 'à rembourser', tone: 'warn' as const }] : []),
            { value: w.expenses.my_submitted, label: `mes dépenses en attente · ${money(w.expenses.my_submitted_amount)}`, tone: 'muted' as const },
          ]"
        />

        <KpiCard
          v-else-if="key === 'stock' && w.stock"
          title="Stock bas"
          icon="pi pi-box"
          :tone="w.stock.low ? 'red' : 'green'"
          :value="w.stock.low"
          label="articles sous le seuil"
          :to="{ name: 'stock', query: { low: '1' } }"
        >
          <p v-if="!w.stock.low" class="muted">Aucun article sous son seuil.</p>
          <ul v-else class="items">
            <li v-for="a in w.stock.items" :key="a.id">
              <RouterLink :to="{ name: 'article', params: { id: a.id } }">{{ a.designation }}</RouterLink>
              <span class="danger-text">{{ a.quantity }} / {{ a.min_quantity }}</span>
            </li>
          </ul>
        </KpiCard>

        <KpiCard
          v-else-if="key === 'purchases' && w.purchases"
          title="Achats"
          icon="pi pi-shopping-cart"
          tone="blue"
          :value="w.purchases.awaiting"
          label="à réceptionner"
          :to="{ name: 'purchases' }"
          :details="[
            { value: w.purchases.drafts, label: 'brouillons', tone: 'muted' },
            ...(w.purchases.price_requests ? [{ value: w.purchases.price_requests, label: 'demandes de prix', tone: 'muted' as const }] : []),
            ...(w.purchases.to_pay ? [{ value: money(w.purchases.to_pay), label: 'à payer', tone: 'warn' as const }] : []),
          ]"
        />

        <KpiCard
          v-else-if="key === 'tech_space' && w.tech_space"
          title="Espace technicien"
          icon="pi pi-key"
          tone="purple"
          :value="w.tech_space.to_decide"
          label="demandes à décider"
          :to="{ name: 'tech-space', query: { onglet: 'demandes' } }"
          :details="[{ value: w.tech_space.my_pending_requests, label: 'mes demandes en attente', tone: 'muted' }]"
        />
      </template>
    </div>

    <Dialog v-model:visible="customizing" header="Personnaliser le tableau de bord" modal :style="{ width: '440px' }">
      <ul class="custom">
        <li v-for="(key, i) in draft.order" :key="key">
          <Checkbox :model-value="!draft.hidden.includes(key)" binary :input-id="`w-${key}`" @update:model-value="draft = toggleWidget(draft, key as DashboardWidgetKey)" />
          <label :for="`w-${key}`" class="grow">{{ DASHBOARD_WIDGETS[key] }}</label>
          <Button icon="pi pi-arrow-up" text rounded size="small" :disabled="i === 0" aria-label="Monter" @click="draft.order = moveWidget(draft.order, key, -1)" />
          <Button icon="pi pi-arrow-down" text rounded size="small" :disabled="i === draft.order.length - 1" aria-label="Descendre" @click="draft.order = moveWidget(draft.order, key, 1)" />
        </li>
      </ul>
      <template #footer>
        <Button label="Annuler" text severity="secondary" @click="customizing = false" />
        <Button label="Enregistrer" icon="pi pi-check" @click="saveLayout" />
      </template>
    </Dialog>

    <QuoteCreateDialog v-if="auth.can('quotes.create')" v-model:visible="quoteOpen" @created="(q) => router.push({ name: 'quote', params: { id: q.id } })" />
    <TaskDialog v-if="auth.can('tasks.create')" v-model:visible="taskOpen" @saved="(t) => router.push({ name: 'task', params: { id: t.id } })" />
    <ProjectFormDialog v-if="auth.can('projects.create')" v-model:visible="projectOpen" :project="null" @saved="(p) => router.push({ name: 'project', params: { id: p.id } })" />
  </div>
</template>

<style scoped>
/* Barre du haut du tableau de bord : titre (Cockpit, Compact), disposition, personnaliser */
.dash-tools {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.dash-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.dash-title h1 {
  margin: 0 0.5rem 0 0;
  font-size: 1.75rem;
  font-weight: 800;
  letter-spacing: -0.02em;
}

/* Bandeau de chiffres */
.strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 0.75rem;
}

/* Cockpit : graphique des encaissements, anneaux, tableau des chantiers */
.cockpit {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
}

.panel {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  padding: 1.1rem 1.25rem;
  border-radius: 16px;
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  box-shadow:
    0 1px 2px rgba(13, 40, 28, 0.05),
    0 6px 18px rgba(13, 40, 28, 0.05);
}

:root.app-dark .panel {
  box-shadow: none;
}

.panel--wide {
  grid-column: 1 / -1;
}

.panel-head {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.panel-head i {
  color: var(--p-primary-color);
}

.panel-head h2 {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 700;
}

.see-all {
  margin-left: auto;
  font-size: 0.85rem;
  font-weight: 600;
  text-decoration: none;
}

.bars.tall {
  height: 220px;
}

.bar-val {
  font-size: 0.75rem !important;
  font-weight: 700;
  color: var(--p-text-color) !important;
  white-space: nowrap;
}

.sites-table {
  width: 100%;
  border-collapse: collapse;
}

.sites-table th {
  padding: 0.5rem 0.6rem;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  text-align: left;
  color: var(--p-text-muted-color);
  background: color-mix(in srgb, var(--p-primary-color) 6%, var(--p-content-background));
}

.sites-table td {
  padding: 0.6rem;
  border-top: 1px solid var(--p-content-border-color);
}

.sites-table a {
  font-weight: 600;
}

.progress-cell {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.progress-cell .site-bar {
  flex: 1;
  max-width: 260px;
}

@media (max-width: 1200px) {
  .cockpit {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }

  .panel--chart {
    grid-column: 1 / -1;
  }
}

@media (max-width: 720px) {
  .cockpit {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* Compact : cartes plus serrées */
.dash--compact .grid {
  grid-template-columns: repeat(auto-fill, minmax(270px, 1fr));
  gap: 0.75rem;
}

/* Bandeau d'accueil : texte, illustration de chantier, actions rapides */
.hero {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, auto);
  align-items: center;
  gap: 1.5rem;
  padding: 1.5rem 1.75rem;
  border-radius: 20px;
  overflow: hidden;
  background:
    radial-gradient(circle at 92% 10%, color-mix(in srgb, var(--tyto-gold) 14%, transparent), transparent 40%),
    linear-gradient(120deg, var(--p-content-background), color-mix(in srgb, var(--p-primary-color) 7%, var(--p-content-background)));
  border: 1px solid var(--p-content-border-color);
}

.hero h1 {
  margin: 0;
  font-size: 2rem;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.hero-sub {
  margin: 0.35rem 0 1rem;
  font-size: 1.05rem;
  color: var(--p-text-muted-color);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.35rem 0.75rem;
  border-radius: 999px;
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  font-size: 0.85rem;
  font-weight: 600;
}

.chip i {
  color: var(--p-primary-color);
}

.hero-illus {
  width: 300px;
  height: 180px;
  object-fit: cover;
  object-position: center 60%;
  border-radius: 16px;
  -webkit-mask-image: radial-gradient(ellipse 72% 78% at 50% 50%, #000 62%, transparent 100%);
  mask-image: radial-gradient(ellipse 72% 78% at 50% 50%, #000 62%, transparent 100%);
}

:root.app-dark .hero-illus {
  opacity: 0.85;
}

.hero-actions {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 0.6rem;
  min-width: 300px;
}

.hero-request {
  min-height: 48px;
  border-radius: 12px;
  font-size: 1.05rem;
}

.quick {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(90px, 1fr));
  gap: 0.5rem;
}

.quick-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  min-height: 76px;
  padding: 0.6rem 0.4rem;
  border-radius: 12px;
  border: 1px solid var(--p-content-border-color);
  background: var(--p-content-background);
  color: var(--p-text-color);
  font: inherit;
  font-size: 0.82rem;
  font-weight: 600;
  line-height: 1.2;
  text-align: center;
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    transform 0.15s ease;
}

.quick-btn i {
  font-size: 1.25rem;
  color: var(--p-primary-color);
}

.quick-btn:hover {
  border-color: var(--p-primary-color);
  transform: translateY(-1px);
}

.quick-btn:focus-visible {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .quick-btn {
    transition: none;
  }

  .quick-btn:hover {
    transform: none;
  }
}

@media (max-width: 1250px) {
  .hero {
    grid-template-columns: minmax(0, 1fr) minmax(0, auto);
  }

  .hero-illus {
    display: none;
  }
}

@media (max-width: 760px) {
  .hero {
    grid-template-columns: minmax(0, 1fr);
    padding: 1.25rem;
  }

  .hero h1 {
    font-size: 1.6rem;
  }

  .hero-actions {
    min-width: 0;
  }
}

/* Grille des indicateurs */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
  gap: 1rem;
  align-items: start;
}

.wide {
  grid-column: span 2;
}

@media (max-width: 720px) {
  .wide {
    grid-column: span 1;
  }
}

/* Alertes et actions prioritaires */
.alerts {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1.125rem 1.25rem;
  border-radius: 16px;
  background: color-mix(in srgb, var(--p-red-500) 7%, var(--p-content-background));
  border: 1px solid color-mix(in srgb, var(--p-red-500) 30%, var(--p-content-border-color));
}

.alerts-head {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.alerts-head i {
  color: var(--danger-text);
  font-size: 1.2rem;
}

:root.app-dark .alerts-head i {
  color: var(--danger-text);
}

.alerts-head h2 {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 700;
}

.alerts-count {
  margin-left: auto;
  padding: 0.1rem 0.6rem;
  border-radius: 999px;
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  font-size: 0.8rem;
  font-weight: 700;
}

.alerts ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.alerts-more {
  align-self: flex-start;
}

.alert {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem;
  border-radius: 10px;
  background: var(--p-content-background);
  color: var(--p-text-color);
  text-decoration: none;
  font-weight: 500;
}

.alert:hover {
  box-shadow: inset 0 0 0 1px var(--p-content-border-color);
}

.alert:focus-visible {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 1px;
}

.alert i {
  margin-left: auto;
  color: var(--p-text-muted-color);
}

.alert-count {
  min-width: 2rem;
  padding: 0.1rem 0.45rem;
  border-radius: 8px;
  font-weight: 800;
  text-align: center;
  color: #fff;
}

.alert--danger .alert-count {
  background: var(--p-red-600);
}

.alert--warn .alert-count {
  background: var(--p-orange-500);
  color: #1d1b18;
}

.alert--info .alert-count {
  background: var(--p-sky-700);
}

/* Listes dans les cartes */
.items {
  list-style: none;
  padding: 0.75rem 0 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  border-top: 1px solid var(--p-content-border-color);
}

.items li {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
}

.sites {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.sites li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 110px 3rem;
  align-items: center;
  gap: 0.75rem;
}

.site-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.site-bar {
  height: 0.5rem;
}

.site-pct {
  text-align: right;
  font-size: 0.875rem;
}

.danger-text {
  color: var(--danger-text);
}

:root.app-dark .danger-text {
  color: var(--danger-text);
}

/* Graphique des encaissements : barres vertes, mois en cours en or */
.bars {
  display: flex;
  align-items: flex-end;
  gap: 0.75rem;
  height: 150px;
  padding-top: 0.5rem;
}

.bar {
  flex: 1;
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  gap: 0.3rem;
}

.fill {
  width: 100%;
  max-width: 56px;
  border-radius: 6px 6px 2px 2px;
  background: linear-gradient(180deg, var(--p-primary-400), var(--p-primary-color));
}

.fill.current {
  background: linear-gradient(180deg, var(--tyto-gold-hover), var(--tyto-gold));
}

.bar span {
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
}

.custom {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.custom li {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.center {
  display: flex;
  justify-content: center;
  padding: 3rem 0;
}

.grow {
  flex: 1;
}
</style>
