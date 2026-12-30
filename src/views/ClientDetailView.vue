<script setup lang="ts">
import ClientPortalPanel from '@/components/portal/ClientPortalPanel.vue'
import MarkdownView from '@/components/MarkdownView.vue'
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import Badge from 'primevue/badge'
import Menu from 'primevue/menu'
import type { MenuItem } from 'primevue/menuitem'
import SelectButton from 'primevue/selectbutton'
import ProgressSpinner from 'primevue/progressspinner'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import { ApiError, formatMoney } from '@dash4/shared'
import type { Client, ClientRequest, Contact, Invoice, Project, Quote } from '@dash4/shared'
import type { QuickAction } from '@/utils/clientRequests'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { useAuthStore } from '@/stores/auth'
import ClientFormDialog from '@/components/ClientFormDialog.vue'
import ContactFormDialog from '@/components/ContactFormDialog.vue'
import ClientLogo from '@/components/ClientLogo.vue'
import CardGrid from '@/components/CardGrid.vue'
import ContactCard from '@/components/ContactCard.vue'
import ViewModeToggle from '@/components/ViewModeToggle.vue'
import { useViewMode } from '@/composables/useViewMode'
import ClientRequestTable from '@/components/ClientRequestTable.vue'
import ClientRequestDialog from '@/components/ClientRequestDialog.vue'
import ProjectFormDialog from '@/components/ProjectFormDialog.vue'
import AttachmentsPanel from '@/components/AttachmentsPanel.vue'
import CommentsPanel from '@/components/CommentsPanel.vue'
import QuoteTable from '@/components/quotes/QuoteTable.vue'
import QuoteCreateDialog from '@/components/quotes/QuoteCreateDialog.vue'
import InvoiceTable from '@/components/invoices/InvoiceTable.vue'
import InvoiceStatementDialog from '@/components/invoices/InvoiceStatementDialog.vue'
import GroupedInvoiceDialog from '@/components/invoices/GroupedInvoiceDialog.vue'
import { useSettingsStore } from '@/stores/settings'
import Tabs from 'primevue/tabs'
import InputText from 'primevue/inputtext'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import { searchAndSort, searchOnly } from '@/utils/listSearch'
import TabList from 'primevue/tablist'
import Tab from 'primevue/tab'
import TabPanels from 'primevue/tabpanels'
import TabPanel from 'primevue/tabpanel'
import { mapsUrl, periodLabel, projectStatusSeverity } from '@/utils/projects'
import { useClientRequestsStore } from '@/stores/clientRequests'
import {
  CLIENT_TAB_FILTERS,
  CLIENT_TAB_SLUGS,
  clientOverview,
  clientTabFromSlug,
  countByFilter,
  filterByStatus,
  filtersOf,
  logoError,
  LOGO_TYPES,
  statusSeverity,
  type ClientTab,
  type ClientTabWithFilter,
} from '@/utils/clients'
import { telHref } from '@/utils/contactLists'


/** Disposition de chaque onglet (tableau ou cartes), gardée dans le navigateur. */
const layouts = {
  projects: useViewMode('client.projects'),
  quotes: useViewMode('client.quotes'),
  invoices: useViewMode('client.invoices'),
  requests: useViewMode('client.requests'),
  contacts: useViewMode('client.contacts'),
}
const props = defineProps<{ id: string }>()
const auth = useAuthStore()
const toast = useToast()
const confirm = useConfirm()
const router = useRouter()
const route = useRoute()
const settings = useSettingsStore()
void settings.load()

const client = ref<Client | null>(null)
const commentsCount = ref(0)
const attachmentCounts = reactive<Record<'notes' | 'links' | 'documents', number | null>>({ notes: null, links: null, documents: null })
const loading = ref(true)
const notFound = ref(false)
const clientDialog = ref(false)
const contactDialog = ref(false)
const editedContact = ref<Contact | null>(null)

const canUpdate = computed(() => auth.can('clients.update'))
const contacts = computed(() => client.value?.contacts ?? [])
const showPrices = computed(() => auth.can('prices.view'))
const money = (v: number) => formatMoney(v, settings.currency())

// ---------------------------------------------------------------------------
// Listes de la fiche (chargées ensemble : elles donnent les chiffres clés)
// ---------------------------------------------------------------------------
const canSeeProjects = computed(() => auth.canAny(['projects.view', 'projects.view.own']))
const canSeeQuotes = computed(() => auth.canAny(['quotes.view', 'quotes.view.own']))
const canSeeInvoices = computed(() => auth.can('invoices.view'))
const canSeeRequests = computed(() => auth.can('client_requests.view'))

const projects = ref<Project[]>([])
const quotes = ref<Quote[]>([])
const groupedQuotes = ref<Quote[]>([])
const invoices = ref<Invoice[]>([])
const groupedInvoiceOpen = ref(false)
const statementOpen = ref(false)
const requests = ref<ClientRequest[]>([])

const clientId = () => Number(props.id)
const listOrEmpty = <T,>(p: Promise<{ data: T[] }>) => p.then((r) => r.data).catch(() => [] as T[])

async function loadLists(): Promise<void> {
  const id = clientId()
  const [p, q, g, i] = await Promise.all([
    canSeeProjects.value ? listOrEmpty(api.projects.list({ client_id: id, per_page: 100 })) : [],
    canSeeQuotes.value ? listOrEmpty(api.quotes.list({ client_id: id, per_page: 100 })) : [],
    canSeeQuotes.value ? listOrEmpty(api.quotes.list({ client_id: id, kind: 'grouped', per_page: 100 })) : [],
    canSeeInvoices.value ? listOrEmpty(api.invoices.list({ client_id: id, per_page: 100 })) : [],
  ])
  projects.value = p
  quotes.value = q
  groupedQuotes.value = g
  invoices.value = i
}
watch(() => props.id, loadLists, { immediate: true })

// Demandes : rechargées quand une demande change ailleurs dans l'application
const requestsStore = useClientRequestsStore()
const requestDialog = ref(false)
const editedRequest = ref<ClientRequest | null>(null)
async function loadRequests(): Promise<void> {
  if (canSeeRequests.value) requests.value = await listOrEmpty(api.clientRequests.list({ client_id: clientId(), per_page: 50 }))
}
watch(() => [props.id, requestsStore.version], loadRequests, { immediate: true })

function openRequest(request: ClientRequest): void {
  editedRequest.value = request
  requestDialog.value = true
}

async function onRequestAction(request: ClientRequest, action: QuickAction): Promise<void> {
  try {
    await api.clientRequests.update(request.id, {
      status: action.status,
      ...(action.assignToMe && auth.user ? { assigned_to: auth.user.id } : {}),
    })
    requestsStore.changed()
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Modification impossible', detail: apiErrorMessage(e), life: 5000 })
  }
}

const overview = computed(() =>
  clientOverview({ projects: projects.value, quotes: quotes.value, invoices: invoices.value, requests: requests.value }),
)

// ---------------------------------------------------------------------------
// Fiche
// ---------------------------------------------------------------------------
async function load(): Promise<void> {
  loading.value = true
  notFound.value = false
  try {
    client.value = await api.clients.get(clientId())
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 403)) notFound.value = true
    else toast.add({ severity: 'error', summary: 'Chargement impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    loading.value = false
  }
}
watch(() => props.id, load, { immediate: true })

async function toggleFavorite(): Promise<void> {
  if (!client.value) return
  try {
    const updated = await api.clients.update(client.value.id, { is_favorite: !client.value.is_favorite })
    client.value = { ...client.value, is_favorite: updated.is_favorite }
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Modification impossible', detail: apiErrorMessage(e), life: 5000 })
  }
}

const logoInput = ref<HTMLInputElement | null>(null)
const logoBusy = ref(false)

async function onLogoPicked(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !client.value) return
  const error = logoError(file)
  if (error) {
    toast.add({ severity: 'warn', summary: 'Logo refusé', detail: error, life: 5000 })
    return
  }
  logoBusy.value = true
  try {
    const updated = await api.clients.uploadLogo(client.value.id, file, file.name)
    client.value = { ...client.value, logo_url: updated.logo_url }
  } catch (e) {
    const detail = e instanceof ApiError ? (e.fieldError('logo') ?? e.message) : apiErrorMessage(e)
    toast.add({ severity: 'error', summary: 'Envoi du logo impossible', detail, life: 5000 })
  } finally {
    logoBusy.value = false
  }
}

async function removeLogo(): Promise<void> {
  if (!client.value) return
  logoBusy.value = true
  try {
    const updated = await api.clients.removeLogo(client.value.id)
    client.value = { ...client.value, logo_url: updated.logo_url }
  } catch (e) {
    toast.add({ severity: 'error', summary: 'Suppression du logo impossible', detail: apiErrorMessage(e), life: 5000 })
  } finally {
    logoBusy.value = false
  }
}

function onLogoFailed(message: string): void {
  toast.add({ severity: 'warn', summary: 'Client enregistré, mais pas son logo', detail: message, life: 6000 })
}

function onClientSaved(): void {
  toast.add({ severity: 'success', summary: 'Client enregistré', life: 3000 })
  void load()
}

function removeClient(): void {
  const c = client.value
  if (!c) return
  confirm.require({
    header: 'Supprimer le client',
    message: `Mettre « ${c.name} » à la corbeille ? Ses contacts sont conservés.`,
    icon: 'pi pi-exclamation-triangle',
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: async () => {
      try {
        await api.clients.remove(c.id)
        toast.add({ severity: 'success', summary: 'Client supprimé', detail: c.name, life: 3000 })
        void router.push({ name: 'clients' })
      } catch (e) {
        toast.add({ severity: 'error', summary: 'Suppression impossible', detail: apiErrorMessage(e), life: 5000 })
      }
    },
  })
}

function openContact(contact: Contact | null): void {
  editedContact.value = contact
  contactDialog.value = true
}

function onContactSaved(contact: Contact): void {
  toast.add({ severity: 'success', summary: 'Contact enregistré', detail: contact.full_name, life: 3000 })
  void load()
}

function removeContact(contact: Contact): void {
  confirm.require({
    header: 'Supprimer le contact',
    message: `Mettre « ${contact.full_name} » à la corbeille ?`,
    icon: 'pi pi-exclamation-triangle',
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: async () => {
      try {
        await api.contacts.remove(contact.id)
        void load()
      } catch (e) {
        toast.add({ severity: 'error', summary: 'Suppression impossible', detail: apiErrorMessage(e), life: 5000 })
      }
    },
  })
}

// Coordonnées : adresse (carte), premier téléphone et premier e-mail en évidence, les autres repliés
const map = computed(() => (client.value?.address ? mapsUrl(null, null, client.value.address) : null))
const moreDetails = ref(false)
const extraCoordinates = computed(() => Math.max(0, (client.value?.phones?.length ?? 0) - 1) + Math.max(0, (client.value?.emails?.length ?? 0) - 1))
const descriptionOpen = ref(false)
const longDescription = computed(() => (client.value?.description ?? '').length > 280 || (client.value?.description ?? '').split('\n').length > 4)

// ---------------------------------------------------------------------------
// Onglets et filtres, gardés dans l'adresse : ?onglet=devis&filtre=accepted
// ---------------------------------------------------------------------------
const initial = clientTabFromSlug(route.query.onglet)
const tab = ref<ClientTab | ''>(initial.tab ?? '')
const quotesKind = ref<'quotes' | 'grouped'>(initial.grouped ? 'grouped' : 'quotes')
const quotesKindOptions = [
  { value: 'quotes', label: 'Devis' },
  { value: 'grouped', label: 'Devis groupés' },
]
const filters = reactive<Record<ClientTabWithFilter, string>>({
  projects: CLIENT_TAB_FILTERS.projects[0].value,
  quotes: CLIENT_TAB_FILTERS.quotes[0].value,
  invoices: CLIENT_TAB_FILTERS.invoices[0].value,
  requests: CLIENT_TAB_FILTERS.requests[0].value,
})
if (initial.tab && initial.tab in filters && typeof route.query.filtre === 'string') {
  filters[initial.tab as ClientTabWithFilter] = route.query.filtre
}

// Premier onglet utile quand l'adresse n'en demande pas
watch(
  [canSeeProjects, canSeeQuotes],
  () => {
    if (!tab.value) tab.value = canSeeProjects.value ? 'projects' : canSeeQuotes.value ? 'quotes' : 'contacts'
  },
  { immediate: true },
)

const hasFilter = (t: string): t is ClientTabWithFilter => t in filters
watch([tab, filters, quotesKind], () => {
  if (!tab.value) return
  const onglet = tab.value === 'quotes' && quotesKind.value === 'grouped' ? 'devis-groupes' : CLIENT_TAB_SLUGS[tab.value]
  const filtre = hasFilter(tab.value) && !(tab.value === 'quotes' && quotesKind.value === 'grouped') ? filters[tab.value] : undefined
  if (route.query.onglet !== onglet || route.query.filtre !== filtre) {
    void router.replace({ query: { ...route.query, onglet, filtre } })
  }
})

/** Ouvre un onglet sur un filtre (depuis les chiffres clés). */
function goTo(target: ClientTabWithFilter, filter: string): void {
  if (target === 'quotes') quotesKind.value = 'quotes'
  filters[target] = filter
  tab.value = target
  document.getElementById('client-tabs')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const filterOptions = (t: ClientTabWithFilter, counts: Record<string, number>) =>
  filtersOf(t).map((f) => ({ value: f.value, label: `${f.label} (${counts[f.value] ?? 0})` }))

// Recherche dans les onglets ; projets et contacts par ordre alphabétique, le reste du plus récent au plus ancien
const search = reactive({ projects: '', contacts: '', quotes: '', invoices: '', requests: '' })
const shownProjects = computed(() =>
  searchAndSort(filterByStatus(projects.value, 'projects', filters.projects), search.projects, (p) => p.name, (p) => [p.name, p.address, p.status.label]),
)
const shownContacts = computed(() =>
  searchAndSort(contacts.value, search.contacts, (c) => c.full_name, (c) => [c.full_name, c.job_title, ...contactPhones(c), ...contactEmails(c)]),
)
const shownQuotes = computed(() =>
  quotesKind.value === 'grouped'
    ? searchOnly(groupedQuotes.value, search.quotes, (q) => [q.number, q.title, q.project?.name, q.status.label])
    : searchOnly(filterByStatus(quotes.value, 'quotes', filters.quotes), search.quotes, (q) => [q.number, q.title, q.project?.name, q.status.label]),
)
const shownInvoices = computed(() =>
  searchOnly(filterByStatus(invoices.value, 'invoices', filters.invoices), search.invoices, (i) => [i.number, i.title, i.project?.name, i.quote?.number, i.status.label]),
)
const shownRequests = computed(() =>
  searchOnly(filterByStatus(requests.value, 'requests', filters.requests), search.requests, (r) => [r.body, r.contact_name, r.status.label]),
)
const counts = computed(() => ({
  projects: countByFilter(projects.value, 'projects'),
  quotes: countByFilter(quotes.value, 'quotes'),
  invoices: countByFilter(invoices.value, 'invoices'),
  requests: countByFilter(requests.value, 'requests'),
}))

function contactPhones(contact: Contact): string[] {
  return [contact.phone, ...(contact.phones ?? []).map((p) => p.number)].filter((v): v is string => !!v)
}

function contactEmails(contact: Contact): string[] {
  return [contact.email, ...(contact.emails ?? []).map((e) => e.address)].filter((v): v is string => !!v)
}

// ---------------------------------------------------------------------------
// « Nouveau » et autres actions
// ---------------------------------------------------------------------------
const projectDialog = ref(false)
const quoteDialog = ref(false)
const groupedDialog = ref(false)
const createMenu = ref<InstanceType<typeof Menu> | null>(null)
const moreMenu = ref<InstanceType<typeof Menu> | null>(null)

const createItems = computed<MenuItem[]>(() =>
  [
    canSeeProjects.value && auth.can('projects.create') && { label: 'Projet', icon: 'pi pi-briefcase', command: () => ((tab.value = 'projects'), (projectDialog.value = true)) },
    canSeeQuotes.value && auth.can('quotes.create') && { label: 'Devis', icon: 'pi pi-file-edit', command: () => ((tab.value = 'quotes'), (quotesKind.value = 'quotes'), (quoteDialog.value = true)) },
    canSeeQuotes.value && auth.can('quotes.create') && { label: 'Devis groupé', icon: 'pi pi-clone', command: () => ((tab.value = 'quotes'), (quotesKind.value = 'grouped'), (groupedDialog.value = true)) },
    canSeeRequests.value && auth.can('client_requests.create') && { label: 'Demande', icon: 'pi pi-inbox', command: () => ((tab.value = 'requests'), requestsStore.openQuick(client.value!.id)) },
    auth.can('clients.create') && { label: 'Contact', icon: 'pi pi-user-plus', command: () => ((tab.value = 'contacts'), openContact(null)) },
    canUpdate.value && { separator: true },
    canUpdate.value && { label: 'Note', icon: 'pi pi-pencil', command: () => (tab.value = 'notes') },
    canUpdate.value && { label: 'Document', icon: 'pi pi-paperclip', command: () => (tab.value = 'documents') },
    canUpdate.value && { label: 'Lien', icon: 'pi pi-link', command: () => (tab.value = 'links') },
  ].filter(Boolean) as MenuItem[],
)
const moreItems = computed<MenuItem[]>(() =>
  [
    canUpdate.value && { label: client.value?.logo_url ? 'Changer le logo' : 'Ajouter un logo', icon: 'pi pi-image', command: () => logoInput.value?.click() },
    canUpdate.value && client.value?.logo_url && { label: 'Retirer le logo', icon: 'pi pi-times', command: removeLogo },
    auth.can('clients.delete') && { separator: true },
    auth.can('clients.delete') && { label: 'Supprimer le client', icon: 'pi pi-trash', class: 'danger-item', command: removeClient },
  ].filter(Boolean) as MenuItem[],
)
</script>

<template>
  <div class="page">
    <div v-if="loading && !client" class="center"><ProgressSpinner /></div>

    <div v-else-if="notFound" class="center">
      <p>Ce client n'existe pas ou a été supprimé.</p>
      <RouterLink :to="{ name: 'clients' }">Retour à la liste des clients</RouterLink>
    </div>

    <template v-else-if="client">
      <!-- En-tête de fiche TYTO : identité, coordonnées, chiffres clés -->
      <section class="record-hero">
      <div class="page-header">
        <div class="title">
          <button
            type="button"
            class="logo-button"
            :disabled="!canUpdate || logoBusy"
            :aria-label="canUpdate ? 'Changer le logo du client' : undefined"
            :title="canUpdate ? 'Changer le logo du client' : undefined"
            @click="logoInput?.click()"
          >
            <ClientLogo :name="client.name" :url="client.logo_url" :size="56" />
            <i v-if="canUpdate" class="pi pi-camera logo-hint" aria-hidden="true" />
          </button>
          <input ref="logoInput" type="file" :accept="LOGO_TYPES.join(',')" hidden @change="onLogoPicked" />
          <div>
            <h1>{{ client.name }}</h1>
            <div class="tags">
              <Tag :value="client.status.label" :severity="statusSeverity(client.status.value)" />
              <Tag :value="client.type.label" severity="secondary" />
            </div>
          </div>
        </div>
        <div class="actions">
          <Button
            v-if="canUpdate"
            :icon="client.is_favorite ? 'pi pi-star-fill' : 'pi pi-star'"
            :aria-label="client.is_favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'"
            :title="client.is_favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'"
            severity="secondary"
            text
            rounded
            @click="toggleFavorite"
          />
          <Button v-if="canUpdate" label="Modifier" icon="pi pi-pencil" severity="secondary" outlined @click="clientDialog = true" />
          <template v-if="createItems.length">
            <Button label="Nouveau" icon="pi pi-plus" aria-haspopup="true" aria-controls="client-create-menu" @click="(e) => createMenu?.toggle(e)" />
            <Menu id="client-create-menu" ref="createMenu" :model="createItems" popup />
          </template>
          <template v-if="moreItems.length">
            <Button icon="pi pi-ellipsis-v" severity="secondary" text rounded aria-label="Autres actions" title="Autres actions" aria-haspopup="true" aria-controls="client-more-menu" @click="(e) => moreMenu?.toggle(e)" />
            <Menu id="client-more-menu" ref="moreMenu" :model="moreItems" popup />
          </template>
        </div>
      </div>

      <!-- Coordonnées en une ligne -->
      <div class="facts">
        <span v-if="client.address" title="Adresse"><i class="pi pi-map-marker" aria-hidden="true" /> {{ client.address }}</span>
        <a v-if="map" :href="map" target="_blank" rel="noopener noreferrer"><i class="pi pi-directions" aria-hidden="true" /> Carte</a>
        <a v-if="client.phones?.[0]" :href="telHref(client.phones[0].number)" :title="client.phones[0].label || 'Téléphone'">
          <i class="pi pi-phone" aria-hidden="true" /> {{ client.phones[0].number }}
        </a>
        <a v-if="client.emails?.[0]" :href="`mailto:${client.emails[0].address}`" :title="client.emails[0].label || 'E-mail'">
          <i class="pi pi-envelope" aria-hidden="true" /> {{ client.emails[0].address }}
        </a>
        <button v-if="extraCoordinates" type="button" class="link" :aria-expanded="moreDetails" @click="moreDetails = !moreDetails">
          {{ moreDetails ? 'Moins' : `+ ${extraCoordinates} autre${extraCoordinates > 1 ? 's' : ''}` }}
        </button>
        <span v-if="!client.address && !client.phones?.length && !client.emails?.length" class="muted">
          Ni adresse, ni téléphone, ni e-mail<template v-if="canUpdate"> — <a href="#" @click.prevent="clientDialog = true">compléter</a></template>
        </span>
      </div>
      <div v-if="moreDetails" class="facts extra">
        <a v-for="phone in client.phones?.slice(1)" :key="`p${phone.id}`" :href="telHref(phone.number)">
          <i class="pi pi-phone" aria-hidden="true" /> {{ phone.number }}<span v-if="phone.label" class="muted"> · {{ phone.label }}</span>
        </a>
        <a v-for="email in client.emails?.slice(1)" :key="`e${email.id}`" :href="`mailto:${email.address}`">
          <i class="pi pi-envelope" aria-hidden="true" /> {{ email.address }}<span v-if="email.label" class="muted"> · {{ email.label }}</span>
        </a>
      </div>
      <div v-if="client.description" class="description" :class="{ clamped: longDescription && !descriptionOpen }">
        <MarkdownView :text="client.description" />
      </div>
      <Button
        v-if="client.description && longDescription"
        :label="descriptionOpen ? 'Réduire' : 'Voir toutes les notes'"
        :icon="descriptionOpen ? 'pi pi-chevron-up' : 'pi pi-chevron-down'"
        text
        size="small"
        class="more"
        @click="descriptionOpen = !descriptionOpen"
      />

      <!-- Chiffres clés : chacun ouvre l'onglet sur le bon filtre -->
      <div class="overview">
        <button v-if="canSeeProjects" type="button" class="kpi" @click="goTo('projects', 'open')">
          <span class="kpi-icon kpi-icon--green" aria-hidden="true"><i class="pi pi-briefcase" aria-hidden="true" /></span>
          <span class="kpi-value">{{ overview.activeProjects }}</span>
          <span class="kpi-label">Projet{{ overview.activeProjects > 1 ? 's' : '' }} en cours</span>
        </button>
        <button v-if="canSeeQuotes" type="button" class="kpi" @click="goTo('quotes', 'pending')">
          <span class="kpi-icon kpi-icon--blue" aria-hidden="true"><i class="pi pi-file-edit" aria-hidden="true" /></span>
          <span class="kpi-value">{{ overview.pendingQuotes }}</span>
          <span class="kpi-label">Devis en attente</span>
        </button>
        <button v-if="canSeeQuotes" type="button" class="kpi" @click="goTo('quotes', 'accepted')">
          <span class="kpi-icon kpi-icon--green" aria-hidden="true"><i class="pi pi-check-circle" aria-hidden="true" /></span>
          <span class="kpi-value">{{ overview.acceptedQuotes }}</span>
          <span class="kpi-label">
            Devis accepté{{ overview.acceptedQuotes > 1 ? 's' : '' }}
            <template v-if="showPrices && overview.acceptedAmount"><br /><strong>{{ money(overview.acceptedAmount) }}</strong></template>
          </span>
        </button>
        <button v-if="canSeeInvoices" type="button" class="kpi" :class="{ alert: overview.overdueInvoices }" @click="goTo('invoices', 'unpaid')">
          <span class="kpi-icon kpi-icon--gold" aria-hidden="true"><i class="pi pi-receipt" aria-hidden="true" /></span>
          <span class="kpi-value">{{ overview.unpaidInvoices }}</span>
          <span class="kpi-label">
            Facture{{ overview.unpaidInvoices > 1 ? 's' : '' }} à encaisser
            <template v-if="showPrices && overview.toCollect"><br /><strong>{{ money(overview.toCollect) }}</strong></template>
            <template v-if="overview.overdueInvoices"><br /><span class="late">{{ overview.overdueInvoices }} en retard</span></template>
          </span>
        </button>
        <button v-if="canSeeRequests" type="button" class="kpi" :class="{ attention: overview.openRequests }" @click="goTo('requests', 'open')">
          <span class="kpi-icon kpi-icon--orange" aria-hidden="true"><i class="pi pi-inbox" aria-hidden="true" /></span>
          <span class="kpi-value">{{ overview.openRequests }}</span>
          <span class="kpi-label">Demande{{ overview.openRequests > 1 ? 's' : '' }} ouverte{{ overview.openRequests > 1 ? 's' : '' }}</span>
        </button>
      </div>
      </section>

      <Tabs id="client-tabs" v-model:value="tab" scrollable class="client-tabs">
        <TabList>
          <Tab v-if="canSeeProjects" value="projects">Projets <Badge v-if="projects.length" :value="projects.length" severity="secondary" /></Tab>
          <Tab v-if="canSeeQuotes" value="quotes">Devis <Badge v-if="quotes.length" :value="quotes.length" severity="secondary" /></Tab>
          <Tab v-if="canSeeInvoices" value="invoices">Factures <Badge v-if="invoices.length" :value="invoices.length" severity="secondary" /></Tab>
          <Tab v-if="canSeeRequests" value="requests">
            Demandes <Badge v-if="requests.length" :value="overview.openRequests || requests.length" :severity="overview.openRequests ? 'warn' : 'secondary'" />
          </Tab>
          <Tab value="contacts">Contacts <Badge v-if="contacts.length" :value="contacts.length" severity="secondary" /></Tab>
          <Tab value="notes">Notes <Badge v-if="attachmentCounts.notes" :value="attachmentCounts.notes" severity="secondary" /></Tab>
          <Tab value="documents">Documents <Badge v-if="attachmentCounts.documents" :value="attachmentCounts.documents" severity="secondary" /></Tab>
          <Tab value="links">Liens <Badge v-if="attachmentCounts.links" :value="attachmentCounts.links" severity="secondary" /></Tab>
          <Tab value="comments">Commentaires <Badge v-if="commentsCount" :value="commentsCount" severity="secondary" /></Tab>
          <Tab v-if="auth.can('users.manage')" value="portal">Espace client</Tab>
        </TabList>
        <TabPanels>
          <TabPanel v-if="canSeeProjects" value="projects">
            <div class="tab-toolbar">
              <SelectButton v-model="filters.projects" :options="filterOptions('projects', counts.projects)" option-label="label" option-value="value" :allow-empty="false" size="small" />
              <IconField>
                <InputIcon class="pi pi-search" />
                <InputText v-model="search.projects" placeholder="Rechercher un projet…" aria-label="Rechercher un projet" />
              </IconField>
              <span class="grow" />
              <ViewModeToggle v-model="layouts.projects.value" />
              <Button v-if="auth.can('projects.create')" label="Nouveau projet" icon="pi pi-plus" size="small" @click="projectDialog = true" />
            </div>
            <CardGrid
              v-if="layouts.projects.value === 'cards'"
              :items="shownProjects"
              :empty-text="search.projects ? 'Aucun projet ne correspond à la recherche.' : 'Aucun projet à afficher.'"
              @open="(p) => router.push({ name: 'project', params: { id: p.id } })"
            >
              <template #card="{ item }">
                <div class="card-head">
                  <ClientLogo :name="item.name" :url="item.logo_url" :size="40" />
                  <div>
                    <RouterLink v-if="item.parent" :to="{ name: 'project', params: { id: item.parent.id } }" class="parent-chip" title="Projet parent" @click.stop><i class="pi pi-sitemap" aria-hidden="true" /> {{ item.parent.name }}</RouterLink>
                    <span class="card-title">{{ item.name }}</span>
                    <span v-if="item.address" class="card-sub">{{ item.address }}</span>
                  </div>
                </div>
                <div v-if="periodLabel(item.start_date, item.end_date)" class="card-meta">
                  <span><i class="pi pi-calendar" aria-hidden="true" /> {{ periodLabel(item.start_date, item.end_date) }}</span>
                </div>
                <div class="card-foot">
                  <Tag :value="item.status.label" :severity="projectStatusSeverity(item.status.value)" />
                </div>
              </template>
            </CardGrid>
            <DataTable
              v-else
              :value="shownProjects"
              data-key="id"
              row-hover
              class="clickable"
              @row-click="router.push({ name: 'project', params: { id: $event.data.id } })"
            >
              <template #empty>
                <template v-if="search.projects">Aucun projet ne correspond à la recherche.</template>
                <template v-else-if="projects.length && filters.projects !== 'all'">
                  Aucun projet en cours. <a href="#" @click.prevent="filters.projects = 'all'">Voir les {{ projects.length }} projets</a>
                </template>
                <template v-else>Aucun projet pour ce client.</template>
              </template>
              <Column header="Projet">
                <template #body="{ data }">
                  <RouterLink :to="{ name: 'project', params: { id: data.id } }" class="row-link" @click.stop>{{ data.name }}</RouterLink>
                  <div v-if="data.address" class="muted small">{{ data.address }}</div>
                  <RouterLink v-if="data.parent" :to="{ name: 'project', params: { id: data.parent.id } }" class="parent-chip" title="Projet parent" @click.stop><i class="pi pi-sitemap" aria-hidden="true" /> {{ data.parent.name }}</RouterLink>
                </template>
              </Column>
              <Column header="Statut" style="width: 9rem">
                <template #body="{ data }">
                  <Tag :value="data.status.label" :severity="projectStatusSeverity(data.status.value)" />
                </template>
              </Column>
              <Column header="Période" style="width: 15rem">
                <template #body="{ data }">
                  <span class="muted">{{ periodLabel(data.start_date, data.end_date) || '—' }}</span>
                </template>
              </Column>
            </DataTable>
          </TabPanel>

          <TabPanel v-if="canSeeQuotes" value="quotes">
            <div class="tab-toolbar">
              <SelectButton v-model="quotesKind" :options="quotesKindOptions" option-label="label" option-value="value" :allow-empty="false" size="small" />
              <SelectButton
                v-if="quotesKind === 'quotes'"
                v-model="filters.quotes"
                :options="filterOptions('quotes', counts.quotes)"
                option-label="label"
                option-value="value"
                :allow-empty="false"
                size="small"
              />
              <IconField>
                <InputIcon class="pi pi-search" />
                <InputText v-model="search.quotes" placeholder="Numéro, objet, projet…" aria-label="Rechercher un devis" />
              </IconField>
              <span class="grow" />
              <ViewModeToggle v-model="layouts.quotes.value" />
              <template v-if="auth.can('quotes.create')">
                <Button v-if="quotesKind === 'quotes'" label="Nouveau devis" icon="pi pi-plus" size="small" @click="quoteDialog = true" />
                <Button v-else label="Nouveau devis groupé" icon="pi pi-clone" size="small" @click="groupedDialog = true" />
              </template>
            </div>
            <p v-if="quotesKind === 'grouped'" class="muted tab-intro">
              Un devis groupé regroupe plusieurs petits devis de ce client (dépannages, petites fournitures…) pour les facturer en une seule fois.
              Créez-le, puis ajoutez-y les devis depuis sa fiche.
            </p>
            <QuoteTable :quotes="shownQuotes" :cards="layouts.quotes.value === 'cards'" :currency="settings.currency()" :show-prices="showPrices" hide-client />
          </TabPanel>

          <TabPanel v-if="canSeeInvoices" value="invoices">
            <div class="tab-toolbar">
              <SelectButton v-model="filters.invoices" :options="filterOptions('invoices', counts.invoices)" option-label="label" option-value="value" :allow-empty="false" size="small" />
              <IconField>
                <InputIcon class="pi pi-search" />
                <InputText v-model="search.invoices" placeholder="Numéro, objet, devis…" aria-label="Rechercher une facture" />
              </IconField>
              <span class="grow" />
              <ViewModeToggle v-model="layouts.invoices.value" />
              <span v-if="showPrices && overview.toCollect" class="muted">À encaisser : <strong>{{ money(overview.toCollect) }}</strong></span>
              <Button v-if="auth.can('invoices.create')" label="Grouper des factures" icon="pi pi-objects-column" size="small" severity="secondary" @click="statementOpen = true" />
              <Button v-if="auth.can('invoices.create')" label="Facture groupée" icon="pi pi-clone" size="small" @click="groupedInvoiceOpen = true" />
            </div>
            <InvoiceTable :invoices="shownInvoices" :cards="layouts.invoices.value === 'cards'" :currency="settings.currency()" hide-client />
            <p class="muted small hint">Une facture se crée depuis un devis accepté (bouton « Facturer ») ; pour plusieurs devis à la fois : « Facture groupée ».</p>
            <InvoiceStatementDialog v-if="client" v-model:visible="statementOpen" :client="{ id: client.id, name: client.name }" :currency="settings.currency()" @created="(s) => router.push({ name: 'invoice-statement', params: { id: s.id } })" />
            <GroupedInvoiceDialog v-if="client" v-model:visible="groupedInvoiceOpen" :client="{ id: client.id, name: client.name }" :currency="settings.currency()" @created="(i) => router.push({ name: 'invoice', params: { id: i.id } })" />
          </TabPanel>

          <TabPanel v-if="canSeeRequests" value="requests">
            <div class="tab-toolbar">
              <SelectButton v-model="filters.requests" :options="filterOptions('requests', counts.requests)" option-label="label" option-value="value" :allow-empty="false" size="small" />
              <IconField>
                <InputIcon class="pi pi-search" />
                <InputText v-model="search.requests" placeholder="Rechercher une demande…" aria-label="Rechercher une demande" />
              </IconField>
              <span class="grow" />
              <ViewModeToggle v-model="layouts.requests.value" />
              <Button
                v-if="auth.can('client_requests.create')"
                label="Noter une demande"
                icon="pi pi-plus"
                size="small"
                @click="requestsStore.openQuick(client.id)"
              />
            </div>
            <ClientRequestTable :requests="shownRequests" :cards="layouts.requests.value === 'cards'" hide-client @open="openRequest" @action="onRequestAction" />
          </TabPanel>

          <TabPanel value="contacts">
            <div class="tab-toolbar">
              <IconField>
                <InputIcon class="pi pi-search" />
                <InputText v-model="search.contacts" placeholder="Rechercher un contact…" aria-label="Rechercher un contact" />
              </IconField>
              <span class="grow" />
              <ViewModeToggle v-model="layouts.contacts.value" />
              <Button v-if="auth.can('clients.create')" label="Ajouter un contact" icon="pi pi-user-plus" size="small" @click="openContact(null)" />
            </div>
            <CardGrid
              v-if="layouts.contacts.value === 'cards'"
              :items="shownContacts"
              :clickable="false"
              card-class="contact-card"
              min-width="19rem"
              :empty-text="search.contacts ? 'Aucun contact ne correspond à la recherche.' : 'Aucun contact pour ce client.'"
            >
              <template #card="{ item }">
                <ContactCard :contact="item" :can-edit="canUpdate" :can-delete="auth.can('clients.delete')" @edit="openContact" @delete="removeContact" />
              </template>
            </CardGrid>
            <DataTable v-else :value="shownContacts" data-key="id" striped-rows>
              <template #empty>{{ search.contacts ? 'Aucun contact ne correspond à la recherche.' : 'Aucun contact pour ce client.' }}</template>
              <Column header="Nom">
                <template #body="{ data }">
                  <div class="name">
                    <strong>{{ data.civility ? `${data.civility.label} ` : '' }}{{ data.full_name }}</strong>
                    <span class="muted">{{ data.job_title }}</span>
                  </div>
                </template>
              </Column>
              <Column header="Téléphone">
                <template #body="{ data }">
                  <div v-for="number in contactPhones(data)" :key="number">
                    <a :href="telHref(number)">{{ number }}</a>
                  </div>
                </template>
              </Column>
              <Column header="E-mail">
                <template #body="{ data }">
                  <div v-for="address in contactEmails(data)" :key="address">
                    <a :href="`mailto:${address}`">{{ address }}</a>
                  </div>
                </template>
              </Column>
              <Column header="" style="width: 7rem">
                <template #body="{ data }">
                  <Button v-if="canUpdate" icon="pi pi-pencil" text rounded aria-label="Modifier" @click="openContact(data)" />
                  <Button v-if="auth.can('clients.delete')" icon="pi pi-trash" severity="danger" text rounded aria-label="Supprimer" @click="removeContact(data)" />
                </template>
              </Column>
            </DataTable>
          </TabPanel>

          <TabPanel v-for="kind in (['notes', 'documents', 'links'] as const)" :key="kind" :value="kind">
            <AttachmentsPanel
              :kind="kind"
              type="clients"
              :id="client.id"
              :can-add="canUpdate"
              :can-manage="auth.can('clients.delete')"
              @changed="attachmentCounts[kind] = $event"
            />
          </TabPanel>
          <TabPanel value="comments"><CommentsPanel type="clients" :id="client.id" @changed="commentsCount = $event" /></TabPanel>
          <TabPanel v-if="auth.can('users.manage')" value="portal"><ClientPortalPanel v-if="tab === 'portal'" :client-id="client.id" :contacts="contacts.map((c) => ({ name: c.full_name, email: c.email }))" /></TabPanel>
        </TabPanels>
      </Tabs>

      <ProjectFormDialog v-model:visible="projectDialog" :project="null" :client-id="client.id" @saved="(p) => router.push({ name: 'project', params: { id: p.id } })" />
      <QuoteCreateDialog v-model:visible="quoteDialog" :client-id="client.id" @created="(q) => router.push({ name: 'quote', params: { id: q.id } })" />
      <QuoteCreateDialog v-model:visible="groupedDialog" :client-id="client.id" grouped @created="(q) => router.push({ name: 'quote', params: { id: q.id } })" />
      <ClientRequestDialog v-model:visible="requestDialog" :request="editedRequest" @saved="requestsStore.changed()" />
      <ClientFormDialog v-model:visible="clientDialog" :client="client" @saved="onClientSaved" @logo-failed="onLogoFailed" />
      <ContactFormDialog v-model:visible="contactDialog" :contact="editedContact" :client-id="client.id" @saved="onContactSaved" />
    </template>
  </div>
</template>

<style scoped>
.clickable :deep(tbody tr) {
  cursor: pointer;
}

.center {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  padding: 3rem 0;
}

.back {
  color: var(--p-text-muted-color);
  text-decoration: none;
  font-size: 0.9rem;
}

.title {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.title h1 {
  margin: 0;
}

.tags {
  display: flex;
  gap: 0.375rem;
  margin-top: 0.25rem;
}

.logo-button {
  position: relative;
  border: none;
  background: none;
  padding: 0;
  cursor: pointer;
  border-radius: 8px;
}

.logo-button:disabled {
  cursor: default;
}

.logo-hint {
  position: absolute;
  right: -4px;
  bottom: -4px;
  padding: 0.25rem;
  border-radius: 999px;
  font-size: 0.75rem;
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  color: var(--p-text-muted-color);
  opacity: 0;
  transition: opacity 0.15s;
}

.logo-button:hover .logo-hint,
.logo-button:focus-visible .logo-hint {
  opacity: 1;
}

.actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.facts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1.25rem;
  margin: 0.25rem 0 0.5rem;
  font-size: 0.95rem;
}

.facts > * {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}

.facts i {
  color: var(--p-text-muted-color);
}

.facts.extra {
  margin-top: -0.25rem;
}

.link {
  border: none;
  background: none;
  padding: 0;
  color: var(--p-primary-color);
  cursor: pointer;
  font: inherit;
}

.description {
  max-width: 900px;
}

.description.clamped {
  max-height: 6.5em;
  overflow: hidden;
  mask-image: linear-gradient(to bottom, #000 60%, transparent);
}

.more {
  padding-left: 0;
}

.overview {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(215px, 1fr));
  gap: 0.75rem;
  margin: 0.75rem 0 0.25rem;
}

.kpi {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  text-align: left;
  font: inherit;
  color: inherit;
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  border-radius: 14px;
  cursor: pointer;
  transition: border-color 0.15s, transform 0.15s;
}

.kpi:hover,
.kpi:focus-visible {
  border-color: var(--p-primary-color);
  transform: translateY(-1px);
}

.kpi-icon {
  --accent: var(--p-primary-color);
  display: grid;
  place-items: center;
  width: 2.4rem;
  height: 2.4rem;
  flex-shrink: 0;
  border-radius: 12px;
  background: color-mix(in srgb, var(--accent) 14%, transparent);
  color: var(--accent);
  font-size: 1.05rem;
}

.kpi-icon--blue {
  --accent: var(--p-sky-700);
}

.kpi-icon--gold {
  --accent: var(--tyto-gold-text);
}

.kpi-icon--orange {
  --accent: var(--p-orange-600);
}

:root.app-dark .kpi-icon--blue {
  --accent: var(--p-sky-400);
}

:root.app-dark .kpi-icon--orange {
  --accent: var(--p-orange-400);
}

.kpi-value {
  font-size: 1.6rem;
  font-weight: 800;
  line-height: 1;
}

.kpi-label {
  font-size: 0.85rem;
  color: var(--p-text-muted-color);
  line-height: 1.3;
}

.kpi-label strong {
  color: var(--p-text-color);
}

.kpi.alert {
  border-color: var(--p-red-300);
}

.kpi.attention .kpi-value {
  color: var(--warning-text);
}

.late {
  color: var(--danger-text);
  font-weight: 600;
}

.client-tabs {
  margin-top: 0.75rem;
  scroll-margin-top: 1rem;
}

.client-tabs :deep(.p-tab) {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}

.tab-intro {
  margin: 0 0 0.75rem;
  font-size: 0.9rem;
}

.tab-toolbar {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-bottom: 0.75rem;
}

.tab-toolbar .grow {
  flex: 1;
}

.row-link {
  font-weight: 600;
  color: inherit;
  text-decoration: none;
}

.row-link:hover {
  color: var(--p-primary-color);
  text-decoration: underline;
}

.small {
  font-size: 0.85rem;
}

.hint {
  margin: 0.5rem 0 0;
}

.name {
  display: flex;
  flex-direction: column;
}

a {
  color: var(--p-primary-color);
}
</style>
