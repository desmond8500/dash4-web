import { createRouter, createWebHistory, type RouteLocationNormalized } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { onUnauthorized } from '@/services/api'
import { resolveNavigation } from './guard'
import { clearUnsaved, confirmLeave, hasUnsaved } from '@/utils/unsaved'
import AppLayout from '@/layouts/AppLayout.vue'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/connexion',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { public: true, title: 'Connexion' },
    },
    {
      path: '/mot-de-passe',
      name: 'password-forgot',
      component: () => import('@/views/PasswordResetView.vue'),
      meta: { public: true, title: 'Mot de passe oublié' },
    },
    {
      path: '/mot-de-passe/nouveau',
      name: 'password-reset',
      component: () => import('@/views/PasswordResetView.vue'),
      meta: { public: true, title: 'Nouveau mot de passe' },
    },
    // Espace client : connexion, jeton et pages à part de l'ERP
    {
      path: '/client/connexion',
      name: 'portal-login',
      component: () => import('@/portal/PortalLoginView.vue'),
      meta: { portal: true, public: true, title: 'Espace client' },
    },
    {
      path: '/client/mot-de-passe',
      name: 'portal-password',
      component: () => import('@/portal/PortalPasswordView.vue'),
      meta: { portal: true, public: true, title: 'Mot de passe' },
    },
    {
      path: '/client',
      component: () => import('@/portal/PortalLayout.vue'),
      meta: { portal: true },
      children: [
        { path: '', name: 'portal-home', component: () => import('@/portal/PortalHomeView.vue'), meta: { title: 'Mon espace' } },
        { path: 'projets/:id(\\d+)', name: 'portal-project', component: () => import('@/portal/PortalProjectView.vue'), props: true, meta: { title: 'Mon projet' } },
        { path: 'devis/:id(\\d+)', name: 'portal-quote', component: () => import('@/portal/PortalQuoteView.vue'), props: true, meta: { title: 'Mon devis' } },
      ],
    },
    {
      path: '/technicien',
      name: 'technician',
      component: () => import('@/views/TechnicianView.vue'),
      meta: { title: 'Application mobile' },
    },
    {
      path: '/',
      component: AppLayout,
      children: [
        {
          path: '',
          name: 'home',
          component: () => import('@/views/DashboardView.vue'),
          meta: { title: 'Tableau de bord' },
        },
        {
          path: 'clients',
          name: 'clients',
          component: () => import('@/views/ClientsView.vue'),
          meta: { title: 'Clients', permissions: ['clients.view', 'clients.view.own'] },
        },
        {
          path: 'clients/:id(\\d+)',
          name: 'client',
          component: () => import('@/views/ClientDetailView.vue'),
          props: true,
          meta: { title: 'Fiche client', permissions: ['clients.view', 'clients.view.own'] },
        },
        {
          path: 'demandes',
          name: 'client-requests',
          component: () => import('@/views/ClientRequestsView.vue'),
          meta: { title: 'Demandes clients', permissions: ['client_requests.view', 'client_requests.view.own'] },
        },
        {
          path: 'projets',
          name: 'projects',
          component: () => import('@/views/ProjectsView.vue'),
          meta: { title: 'Projets', permissions: ['projects.view', 'projects.view.own'] },
        },
        {
          path: 'projets/:id(\\d+)',
          name: 'project',
          component: () => import('@/views/ProjectDetailView.vue'),
          props: true,
          meta: { title: 'Projet', permissions: ['projects.view', 'projects.view.own'] },
        },
        {
          path: 'devis',
          name: 'quotes',
          component: () => import('@/views/QuotesView.vue'),
          meta: { title: 'Devis', permissions: ['quotes.view', 'quotes.view.own'] },
        },
        {
          path: 'devis/modeles',
          name: 'quote-templates',
          component: () => import('@/views/QuoteTemplatesView.vue'),
          meta: { title: 'Modèles de devis', permissions: ['quotes.create', 'quotes.update', 'quotes.update.own'] },
        },
        {
          path: 'devis/:id(\\d+)',
          name: 'quote',
          component: () => import('@/views/QuoteDetailView.vue'),
          props: true,
          meta: { title: 'Devis', permissions: ['quotes.view', 'quotes.view.own'] },
        },
        {
          path: 'echeancier',
          name: 'schedule',
          component: () => import('@/views/ScheduleView.vue'),
          meta: { title: 'Échéancier', permissions: ['invoices.view'] },
        },
        {
          path: 'factures',
          name: 'invoices',
          component: () => import('@/views/InvoicesView.vue'),
          meta: { title: 'Factures', permissions: ['invoices.view'] },
        },
        {
          path: 'factures/releves',
          name: 'invoice-statements',
          component: () => import('@/views/InvoiceStatementsView.vue'),
          meta: { title: 'Relevés de factures', permissions: ['invoices.view'] },
        },
        {
          path: 'factures/releves/:id(\\d+)',
          name: 'invoice-statement',
          component: () => import('@/views/InvoiceStatementDetailView.vue'),
          props: true,
          meta: { title: 'Relevé de factures', permissions: ['invoices.view'] },
        },
        {
          path: 'factures/:id(\\d+)',
          name: 'invoice',
          component: () => import('@/views/InvoiceDetailView.vue'),
          props: true,
          meta: { title: 'Facture', permissions: ['invoices.view'] },
        },
        {
          path: 'stock',
          name: 'stock',
          component: () => import('@/views/StockView.vue'),
          meta: { title: 'Stock', permissions: ['stock.view'] },
        },
        {
          path: 'stock/articles/:id(\\d+)',
          name: 'article',
          component: () => import('@/views/ArticleDetailView.vue'),
          props: true,
          meta: { title: 'Article', permissions: ['stock.view'] },
        },
        {
          path: 'stock/emplacements',
          name: 'storage-locations',
          component: () => import('@/views/StorageLocationsView.vue'),
          meta: { title: 'Emplacements', permissions: ['stock.view'] },
        },
        {
          path: 'stock/emplacements/:id(\\d+)',
          name: 'storage-location',
          component: () => import('@/views/StorageLocationView.vue'),
          props: true,
          meta: { title: 'Emplacement', permissions: ['stock.view'] },
        },
        {
          path: 'visites',
          name: 'site-surveys',
          component: () => import('@/views/SiteSurveysView.vue'),
          meta: { title: 'Visites de chantier', permissions: ['site_surveys.view', 'site_surveys.view.own'] },
        },
        {
          path: 'visites/:uuid',
          name: 'site-survey',
          component: () => import('@/views/SiteSurveyView.vue'),
          meta: { title: 'Visite de chantier', permissions: ['site_surveys.view', 'site_surveys.view.own'] },
        },
        {
          path: 'stagiaires',
          name: 'interns',
          component: () => import('@/views/InternsView.vue'),
          meta: { title: 'Stagiaires', permissions: ['interns.view'] },
        },
        {
          path: 'stagiaires/:id(\\d+)',
          name: 'intern',
          component: () => import('@/views/InternDetailView.vue'),
          meta: { title: 'Stagiaire', permissions: ['interns.view'] },
        },
        {
          path: 'badges',
          name: 'badges',
          component: () => import('@/views/BadgesView.vue'),
          meta: { title: 'Badges', permissions: ['badges.view'] },
        },
        {
          path: 'badges/modeles/:id(\\d+)',
          name: 'badge-template',
          component: () => import('@/views/BadgeTemplateView.vue'),
          meta: { title: 'Modèle de badge', permissions: ['badges.view'] },
        },
        {
          path: 'scans',
          name: 'scans',
          component: () => import('@/views/ScansView.vue'),
          meta: { title: 'Scans', permissions: ['printing.scan'] },
        },
        {
          path: 'imprimantes',
          name: 'printers',
          component: () => import('@/views/PrintersView.vue'),
          meta: { title: 'Imprimantes', permissions: ['printing.manage'] },
        },
        {
          path: 'demandes/boite-mail',
          name: 'inbox',
          component: () => import('@/views/InboxView.vue'),
          meta: { title: 'Boîte mail des demandes', permissions: ['client_requests.update'] },
        },
        {
          path: 'stock/mouvements',
          name: 'stock-movements',
          component: () => import('@/views/StockMovementsView.vue'),
          meta: { title: 'Mouvements de stock', permissions: ['stock.view'] },
        },
        {
          path: 'stock/fournisseurs',
          name: 'providers',
          component: () => import('@/views/ProvidersView.vue'),
          meta: { title: 'Fournisseurs et marques', permissions: ['stock.view', 'purchases.view', 'purchases.view.own'] },
        },
        {
          path: 'stock/fournisseurs/:id(\\d+)',
          name: 'provider',
          component: () => import('@/views/ProviderDetailView.vue'),
          props: true,
          meta: { title: 'Fournisseur', permissions: ['stock.view', 'purchases.view', 'purchases.view.own'] },
        },
        {
          path: 'stock/marques/:id(\\d+)',
          name: 'brand',
          component: () => import('@/views/BrandDetailView.vue'),
          props: true,
          meta: { title: 'Marque', permissions: ['stock.view', 'purchases.view', 'purchases.view.own'] },
        },
        {
          path: 'achats',
          name: 'purchases',
          component: () => import('@/views/PurchasesView.vue'),
          meta: { title: 'Achats', permissions: ['purchases.view', 'purchases.view.own'] },
        },
        {
          path: 'achats/:id(\\d+)',
          name: 'purchase',
          component: () => import('@/views/PurchaseDetailView.vue'),
          props: true,
          meta: { title: 'Achat', permissions: ['purchases.view', 'purchases.view.own'] },
        },
        {
          path: 'depenses',
          name: 'expenses',
          component: () => import('@/views/ExpensesView.vue'),
          meta: { title: 'Dépenses', permissions: ['accounting.view', 'accounting.view.own'] },
        },
        {
          path: 'depenses/caisses/:id(\\d+)',
          name: 'expense-space',
          component: () => import('@/views/ExpenseSpaceView.vue'),
          props: true,
          meta: { title: 'Caisse', permissions: ['accounting.view', 'accounting.view.own'] },
        },
        {
          path: 'comptabilite',
          name: 'accounting',
          component: () => import('@/views/AccountingView.vue'),
          meta: { title: 'Comptabilité', permissions: ['accounting.view'] },
        },
        {
          path: 'taches',
          name: 'tasks',
          component: () => import('@/views/TasksView.vue'),
          meta: { title: 'Tâches', permissions: ['tasks.view', 'tasks.view.own'] },
        },
        {
          path: 'taches/:id(\\d+)',
          name: 'task',
          component: () => import('@/views/TaskDetailView.vue'),
          props: true,
          meta: { title: 'Tâche', permissions: ['tasks.view', 'tasks.view.own'] },
        },
        {
          // Plan DashCAD en pleine page
          path: 'projets/:projectId(\\d+)/plans/:planId(\\d+)/dashcad',
          name: 'plan-cad',
          component: () => import('@/views/PlanCadView.vue'),
          props: true,
          meta: { title: 'Plan DashCAD', permissions: ['sites.view', 'sites.view.own'] },
        },
        {
          // Ancien éditeur de plans (remplacé par DashCAD) : vers les plans du chantier
          path: 'projets/:projectId(\\d+)/plans/:planId(\\d+)?',
          name: 'plan-editor',
          redirect: (to) => ({ name: 'project', params: { id: to.params.projectId }, query: { onglet: 'chantier', vue: 'plans' } }),
        },
        {
          path: 'stock/icones',
          name: 'plan-icons',
          component: () => import('@/views/PlanIconsView.vue'),
          meta: { title: 'Icônes des plans', permissions: ['stock.view', 'sites.view', 'sites.view.own'] },
        },
        {
          path: 'stock/outillage',
          name: 'tools',
          component: () => import('@/views/ToolsView.vue'),
          meta: { title: 'Outillage', permissions: ['tools.view', 'tools.view.own'] },
        },
        {
          path: 'stock/outillage/:id(\\d+)',
          name: 'tool',
          component: () => import('@/views/ToolDetailView.vue'),
          props: true,
          meta: { title: 'Outil', permissions: ['tools.view', 'tools.view.own'] },
        },
        {
          path: 'outils-pratiques',
          name: 'practical-tools',
          component: () => import('@/views/PracticalToolsView.vue'),
          meta: { title: 'Outils pratiques', permissions: [] },
        },
        {
          path: 'outils-pratiques/:slug',
          name: 'practical-tool',
          component: () => import('@/views/PracticalToolView.vue'),
          meta: { title: 'Outil pratique', permissions: [] },
        },
        {
          path: 'parc',
          name: 'vehicles',
          component: () => import('@/views/VehiclesView.vue'),
          meta: { title: 'Parc automobile', permissions: ['vehicles.view', 'vehicles.view.own'] },
        },
        {
          path: 'parc/:id(\\d+)',
          name: 'vehicle',
          component: () => import('@/views/VehicleDetailView.vue'),
          props: true,
          meta: { title: 'Véhicule', permissions: ['vehicles.view', 'vehicles.view.own'] },
        },
        {
          path: 'contrats',
          name: 'contracts',
          component: () => import('@/views/ContractsView.vue'),
          meta: { title: 'Contrats', permissions: ['contracts.view'] },
        },
        {
          path: 'contrats/:id(\\d+)',
          name: 'contract',
          component: () => import('@/views/ContractDetailView.vue'),
          props: true,
          meta: { title: 'Contrat', permissions: ['contracts.view'] },
        },
        {
          path: 'journaux',
          name: 'journals',
          component: () => import('@/views/JournalsView.vue'),
          meta: { title: 'Journaux', permissions: ['journals.view', 'journals.view.own'] },
        },
        {
          path: 'journaux/:id(\\d+)',
          name: 'journal',
          component: () => import('@/views/JournalDetailView.vue'),
          props: true,
          meta: { title: 'Journal', permissions: ['journals.view', 'journals.view.own'] },
        },
        {
          path: 'espace-technicien',
          name: 'tech-space',
          component: () => import('@/views/TechSpaceView.vue'),
          meta: { title: 'Espace technicien', permissions: ['tech_shares.view', 'tech_shares.view.own', 'tech_access_requests.view', 'tech_access_requests.view.own'] },
        },
        {
          path: 'planning',
          name: 'planning',
          component: () => import('@/views/PlanningView.vue'),
          meta: { title: 'Planning', permissions: ['tasks.view', 'tasks.view.own'] },
        },
        {
          path: 'contacts',
          name: 'contacts',
          component: () => import('@/views/ContactsView.vue'),
          meta: { title: 'Contacts', permissions: ['clients.view', 'clients.view.own'] },
        },
        {
          path: 'utilisateurs',
          name: 'users',
          component: () => import('@/views/UsersView.vue'),
          meta: { title: 'Utilisateurs', permissions: ['users.view'] },
        },
        {
          path: 'exports',
          name: 'exports',
          component: () => import('@/views/ExportsView.vue'),
          meta: { title: 'Exports comptables', permissions: ['exports.run'] },
        },
        {
          path: 'sauvegardes',
          name: 'backups',
          component: () => import('@/views/BackupsView.vue'),
          meta: { title: 'Sauvegardes', permissions: ['backups.manage'] },
        },
        {
          path: 'entreprise',
          name: 'company',
          component: () => import('@/views/CompanyView.vue'),
          meta: { title: 'Entreprise et paramètres', permissions: ['company.view', 'bank.view', 'signature.manage', 'settings.view'] },
        },
        {
          path: 'credits',
          name: 'credits',
          component: () => import('@/views/CreditsView.vue'),
          meta: { title: 'Crédits' },
        },
        {
          path: 'profil',
          name: 'profile',
          component: () => import('@/views/ProfileView.vue'),
          meta: { title: 'Mon profil' },
        },
        {
          path: 'messages/:id?',
          name: 'messages',
          component: () => import('@/views/MessagesView.vue'),
          meta: { title: 'Messages' },
        },
        {
          path: 'profil/cv/:id',
          name: 'cv',
          component: () => import('@/views/CvEditorView.vue'),
          meta: { title: 'CV' },
        },
        {
          path: 'documentation',
          name: 'documentation',
          component: () => import('@/views/DocumentationView.vue'),
          meta: { title: 'Documentation', adminOnly: true },
        },
        {
          path: 'acces-refuse',
          name: 'forbidden',
          component: () => import('@/views/ForbiddenView.vue'),
          meta: { title: 'Accès refusé' },
        },
        {
          path: ':pathMatch(.*)*',
          name: 'not-found',
          component: () => import('@/views/NotFoundView.vue'),
          meta: { title: 'Page introuvable' },
        },
      ],
    },
  ],
})

async function resolvePortal(to: RouteLocationNormalized) {
  const session = await import('@/portal/session')
  session.onPortalExpired(() => {
    const current = router.currentRoute.value
    if (current.meta.portal && !current.meta.public) void router.push({ name: 'portal-login', query: { redirect: current.fullPath } })
  })
  if (to.meta.public) return true
  try {
    return (await session.ensurePortalSession()) || { name: 'portal-login', query: to.path === '/client' ? {} : { redirect: to.fullPath } }
  } catch {
    // Serveur injoignable : la page s'ouvre et affiche l'erreur
    return true
  }
}

router.beforeEach(async (to, from) => {
  // Espace client : sa propre session ; celle de l'ERP n'est ni lue ni demandée
  if (to.meta.portal) return resolvePortal(to)
  const auth = useAuthStore()
  await auth.init()
  // Serveur injoignable au démarrage : l'adresse reste, App.vue affiche « Réessayer »
  if (auth.unreachable && !to.meta.public) return false
  if (to.name !== 'login' && hasUnsaved() && (to.path !== from.path || to.name !== from.name)) {
    if (!(await confirmLeave())) return false
    clearUnsaved()
  }

  return resolveNavigation(to, {
    isAuthenticated: auth.isAuthenticated,
    isTechnician: auth.isTechnician,
    canAny: auth.canAny,
    isAdmin: auth.isAdmin,
  })
})

router.afterEach((to) => {
  if (to.meta.portal) {
    document.title = `${to.meta.title ?? 'Espace client'} · TYTO Services`
    return
  }
  document.title = to.meta.title ? `${to.meta.title} · Dash4` : 'Dash4'
})

// Jeton expiré ou compte désactivé : retour à la connexion
onUnauthorized(() => {
  useAuthStore().clear()
  clearUnsaved()
  const current = router.currentRoute.value
  if (!current.meta.public) {
    void router.push({ name: 'login', query: { redirect: current.fullPath } })
  }
})
