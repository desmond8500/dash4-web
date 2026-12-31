<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Avatar from 'primevue/avatar'
import Menu from 'primevue/menu'
import Drawer from 'primevue/drawer'
import { useAuthStore } from '@/stores/auth'
import { breadcrumb, MENU, menuTree, visibleMenu, type MenuEntry } from '@/menu'
import SidebarNav from '@/components/SidebarNav.vue'
import { useClientRequestsStore } from '@/stores/clientRequests'
import { useMessagingStore } from '@/stores/messaging'
import { api } from '@/services/api'
import { applyLightStyle, applyTheme, resolveChoice, storedLightStyle, storedTheme, THEME_CHOICES, themeChoice, type ThemeChoice } from '@/utils/theme'
import TytoLogo from '@/components/TytoLogo.vue'
import GlobalSearch from '@/components/GlobalSearch.vue'
import { useToast } from 'primevue/usetoast'
import NotificationBell from '@/components/NotificationBell.vue'
import ScrollTopButton from '@/components/ScrollTopButton.vue'

// Chargée à la première demande saisie (calendrier et sélecteurs compris), pas à la connexion
const ClientRequestDialog = defineAsyncComponent(() => import('@/components/ClientRequestDialog.vue'))

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const requests = useClientRequestsStore()
const messaging = useMessagingStore()
const toast = useToast()

function badgeFor(entry: MenuEntry): number {
  if (entry.badge === 'messages') return messaging.unread
  return entry.badge === 'client_requests' ? (requests.summary?.open ?? 0) : 0
}

function onRequestSaved(): void {
  toast.add({ severity: 'success', summary: 'Demande notée', detail: 'Elle est dans la boîte « À traiter ».', life: 3000 })
  requests.changed()
}

onMounted(() => {
  requests.start()
  messaging.start()
})
onUnmounted(() => {
  requests.stop()
  messaging.stop()
})

const requestDialogUsed = ref(false)
watch(() => requests.quickOpen, (open) => open && (requestDialogUsed.value = true))
const mobileMenuOpen = ref(false)
const userMenu = ref<InstanceType<typeof Menu> | null>(null)

// Barre latérale réduite/dépliée (desktop uniquement), mémorisée pour les prochaines visites
const SIDEBAR_KEY = 'dash4.sidebar.collapsed'
const sidebarCollapsed = ref(localStorage.getItem(SIDEBAR_KEY) === '1')
function toggleSidebar(): void {
  sidebarCollapsed.value = !sidebarCollapsed.value
  localStorage.setItem(SIDEBAR_KEY, sidebarCollapsed.value ? '1' : '0')
}

const nodes = computed(() => menuTree(visibleMenu(auth.canAny, auth.isAdmin)))
const initials = computed(() =>
  auth.user ? `${auth.user.firstname[0] ?? ''}${auth.user.lastname[0] ?? ''}`.toUpperCase() : '',
)

const lightStyle = ref(storedLightStyle())
const currentChoice = computed(() => themeChoice(auth.user?.preferences?.theme ?? storedTheme(), lightStyle.value))

const userMenuItems = computed(() => [
  { label: 'Mon profil', icon: 'pi pi-user', command: () => router.push({ name: 'profile' }) },
  { separator: true },
  {
    label: 'Thème',
    items: THEME_CHOICES.map((c) => ({
      label: c.label,
      icon: currentChoice.value === c.value ? 'pi pi-check' : c.icon,
      command: () => chooseTheme(c.value),
    })),
  },
  { separator: true },
  { label: 'Crédits', icon: 'pi pi-heart', command: () => router.push({ name: 'credits' }) },
  { label: 'Se déconnecter', icon: 'pi pi-sign-out', command: () => logout() },
])

/**
 * Thème choisi : clair / sombre / appareil enregistré dans les préférences du compte,
 * style clair (Mineral, Paper ou Tabler) gardé sur ce navigateur.
 */
function chooseTheme(choice: ThemeChoice): void {
  const { theme, style } = resolveChoice(choice, lightStyle.value)
  lightStyle.value = style
  applyLightStyle(style)
  applyTheme(theme)
  if (auth.user?.preferences) auth.user.preferences.theme = theme
  void api.profile.update({ preferences: { theme } }).catch(() => undefined)
}

const crumbs = computed(() => breadcrumb(MENU, route.path, typeof route.meta.title === 'string' ? route.meta.title : ''))
const userRole = computed(() => auth.user?.job_title || auth.user?.roles?.[0]?.label || '')

async function logout(): Promise<void> {
  requests.stop()
  await auth.logout()
  await router.push({ name: 'login' })
}


// Raccourci « N » : noter une demande, sauf pendant une saisie
function onKey(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null
  const typing = target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
  if (event.key.toLowerCase() === 'n' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
    if (auth.can('client_requests.create') && !requests.quickOpen) {
      event.preventDefault()
      requests.openQuick()
    }
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="layout">
    <aside class="sidebar" :class="{ collapsed: sidebarCollapsed }">
      <div class="brand-row">
        <RouterLink to="/" class="brand" aria-label="TYTO — tableau de bord">
          <TytoLogo :variant="sidebarCollapsed ? 'emblem' : 'wordmark'" subtitle="Dash4 · ERP" />
        </RouterLink>
        <Button
          class="sidebar-toggle"
          :icon="sidebarCollapsed ? 'pi pi-angle-double-right' : 'pi pi-angle-double-left'"
          text
          rounded
          size="small"
          :aria-label="sidebarCollapsed ? 'Déplier le menu' : 'Réduire le menu'"
          :aria-expanded="!sidebarCollapsed"
          :title="sidebarCollapsed ? 'Déplier le menu' : 'Réduire le menu'"
          @click="toggleSidebar"
        />
      </div>
      <div class="sidebar-scroll">
        <SidebarNav :nodes="nodes" :collapsed="sidebarCollapsed" :badge-for="badgeFor" />
      </div>
      <div class="sidebar-foot">
        <RouterLink :to="{ name: 'profile' }" class="foot-link" :title="sidebarCollapsed ? 'Mon profil' : undefined">
          <i class="pi pi-user" aria-hidden="true" />
          <span v-if="!sidebarCollapsed">Mon profil</span>
        </RouterLink>
        <Button
          v-if="auth.can('client_requests.create')"
          class="btn-gold foot-request"
          :label="sidebarCollapsed ? undefined : 'Demande'"
          icon="pi pi-plus"
          :aria-label="sidebarCollapsed ? 'Noter une demande client' : undefined"
          title="Noter une demande client (raccourci : N)"
          @click="requests.openQuick()"
        />
      </div>
    </aside>

    <Drawer v-model:visible="mobileMenuOpen" class="tyto-drawer">
      <template #header>
        <TytoLogo subtitle="Dash4 · ERP" />
      </template>
      <SidebarNav :nodes="nodes" :badge-for="badgeFor" @navigate="mobileMenuOpen = false" />
    </Drawer>

    <div class="main">
      <header class="topbar">
        <Button
          class="menu-button"
          icon="pi pi-bars"
          text
          rounded
          aria-label="Ouvrir le menu"
          @click="mobileMenuOpen = true"
        />
        <nav v-if="crumbs.length" class="crumbs" aria-label="Fil d'Ariane">
          <template v-for="(c, i) in crumbs" :key="i">
            <i v-if="i" class="pi pi-angle-right sep" aria-hidden="true" />
            <RouterLink v-if="c.to" :to="c.to">{{ c.label }}</RouterLink>
            <span v-else :class="{ current: i === crumbs.length - 1 }" :aria-current="i === crumbs.length - 1 ? 'page' : undefined">{{ c.label }}</span>
          </template>
        </nav>
        <GlobalSearch class="topbar-search" />
        <Button
          v-if="auth.can('client_requests.create')"
          class="btn-gold topbar-request"
          label="Demande"
          aria-label="Noter une demande client"
          icon="pi pi-plus"
          size="small"
          title="Noter une demande client (raccourci : N)"
          @click="requests.openQuick()"
        />
        <NotificationBell />
        <button type="button" class="user-button" aria-haspopup="true" @click="userMenu?.toggle($event)">
          <Avatar v-if="auth.user?.avatar_url" :image="auth.user.avatar_url" shape="circle" class="user-avatar" />
          <Avatar v-else :label="initials" shape="circle" class="user-avatar" />
          <span class="user-id">
            <span class="user-name">{{ auth.user?.full_name }}</span>
            <span v-if="userRole" class="user-role">{{ userRole }}</span>
          </span>
          <i class="pi pi-angle-down" aria-hidden="true" />
        </button>
        <Menu ref="userMenu" :model="userMenuItems" popup />
      </header>

      <main class="content">
        <RouterView />
      </main>
      <ScrollTopButton />

      <ClientRequestDialog
        v-if="requestDialogUsed"
        v-model:visible="requests.quickOpen"
        :request="null"
        :client-id="requests.quickClientId"
        @saved="onRequestSaved"
      />
    </div>
  </div>
</template>

<style scoped>
.layout {
  display: flex;
  min-height: 100vh;
}

/* Menu latéral TYTO : vert foncé (Mineral), beige (Paper), bleu nuit (Tabler) ou presque noir (Sombre) */
.sidebar {
  width: 256px;
  flex-shrink: 0;
  position: sticky;
  top: 0;
  height: 100vh;
  display: flex;
  flex-direction: column;
  padding: 1.25rem 0.75rem 1rem;
  background: linear-gradient(180deg, var(--sidebar-bg), var(--sidebar-bg-end));
  color: var(--sidebar-text);
  transition: width 0.15s ease;
}

.sidebar.collapsed {
  width: 72px;
  padding: 1.25rem 0.5rem 1rem;
}

@media (prefers-reduced-motion: reduce) {
  .sidebar {
    transition: none;
  }
}

.brand-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.25rem;
  padding: 0 0.5rem 1.25rem;
}

.sidebar.collapsed .brand-row {
  flex-direction: column;
  gap: 0.5rem;
  padding: 0 0 1rem;
}

.brand {
  color: var(--sidebar-text);
  text-decoration: none;
  border-radius: 8px;
}

.brand:focus-visible {
  outline: 2px solid var(--tyto-gold);
  outline-offset: 4px;
}

.sidebar-toggle {
  flex-shrink: 0;
  color: var(--sidebar-muted);
}

.sidebar-toggle:hover {
  background: var(--sidebar-hover);
  color: var(--sidebar-text);
}

.sidebar-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  margin: 0 -0.25rem;
  padding: 0 0.25rem;
  scrollbar-width: thin;
  scrollbar-color: var(--sidebar-border) transparent;
}

.sidebar-foot {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding-top: 0.75rem;
  margin-top: 0.5rem;
  border-top: 1px solid var(--sidebar-border);
}

.foot-link {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 0.75rem;
  padding: 0.6rem 0.75rem;
  border-radius: 10px;
  color: var(--sidebar-text);
  text-decoration: none;
}

.collapsed .foot-link {
  justify-content: center;
}

.foot-link:hover {
  background: var(--sidebar-hover);
}

.foot-link:focus-visible {
  outline: 2px solid var(--tyto-gold);
  outline-offset: -2px;
}

.foot-request {
  width: 100%;
  min-height: 46px;
  border-radius: 12px;
  font-size: 1rem;
}

.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.topbar {
  position: sticky;
  top: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 64px;
  padding: 0.5rem 1.5rem;
  background: var(--p-content-background);
  border-bottom: 1px solid var(--p-content-border-color);
}


.spacer {
  flex: 1;
}

/* Recherche au centre de la barre du haut */
.topbar-search {
  margin-inline: auto;
}

.menu-button {
  display: none;
}

/* Le bouton « Demande » est dans le menu latéral ; en haut seulement quand le menu est caché */
.topbar-request {
  display: none;
}

.user-button {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.25rem 0.5rem;
  border: none;
  border-radius: 10px;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
  text-align: left;
}

.user-button:hover {
  background: var(--p-content-hover-background);
}

.user-avatar {
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
  font-weight: 700;
}

.user-id {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
}

.user-name {
  font-weight: 600;
}

.user-role {
  font-size: 0.8rem;
  color: var(--p-text-muted-color);
}

.content {
  padding: 1.5rem;
}

@media (max-width: 900px) {
  .sidebar {
    display: none;
  }

  .crumbs {
    display: none;
  }

  .crumbs span:not(.current),
  .crumbs a,
  .crumbs .sep {
    display: none;
  }

  .menu-button,
  .topbar-request {
    display: inline-flex;
  }

  .user-id {
    display: none;
  }

  .topbar-search {
    margin-inline: 0;
  }

  .topbar {
    padding: 0.5rem 1rem;
  }

  .content {
    padding: 1rem;
  }
}

/* Téléphone : bouton « Demande » réduit à son icône, la recherche garde la place */
@media (max-width: 640px) {
  .topbar {
    gap: 0.4rem;
    padding: 0.5rem 0.75rem;
  }

  .topbar-request {
    width: 2.5rem;
    height: 2.5rem;
    padding: 0;
    justify-content: center;
    flex-shrink: 0;
  }

  .topbar-request :deep(.p-button-label) {
    display: none;
  }

  .user-button {
    padding: 0.25rem;
  }

  .user-button .pi-angle-down {
    display: none;
  }
}
</style>
