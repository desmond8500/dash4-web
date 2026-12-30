<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import type { ClientPortalAccount, ClientPortalInvitation, ClientPortalSettings } from '@dash4/shared'
import { api } from '@/services/api'
import { apiErrorMessage } from '@/utils/errors'
import { formatDateTime } from '@/utils/clientRequests'

/** Accès du client à son espace : inviter, renvoyer un lien, désactiver, supprimer. */
const props = defineProps<{ clientId: number; contacts: { name: string; email: string | null }[] }>()
const toast = useToast()
const confirm = useConfirm()
const settings = ref<ClientPortalSettings | null>(null)
const error = ref<string | null>(null)
const busy = ref(false)
const form = reactive({ name: '', email: '' })
const invitation = ref<ClientPortalInvitation | null>(null)

async function load(): Promise<void> {
  error.value = null
  try {
    settings.value = await api.clientPortal.get(props.clientId)
  } catch (e) {
    error.value = apiErrorMessage(e)
  }
}
watch(() => props.clientId, () => {
  settings.value = null
  invitation.value = null
  void load()
}, { immediate: true })

async function run(action: () => Promise<void>, summary: string): Promise<void> {
  busy.value = true
  try {
    await action()
    await load()
  } catch (e) {
    toast.add({ severity: 'error', summary, detail: apiErrorMessage(e), life: 6000 })
  } finally {
    busy.value = false
  }
}

const invite = () => run(async () => {
  invitation.value = await api.clientPortal.invite(props.clientId, { name: form.name.trim(), email: form.email.trim() })
  form.name = ''
  form.email = ''
}, 'Invitation impossible')
const reinvite = (a: ClientPortalAccount) => run(async () => {
  invitation.value = await api.clientPortal.reinvite(a.id)
}, 'Invitation impossible')
const setActive = (a: ClientPortalAccount) => run(async () => {
  await api.clientPortal.update(a.id, { is_active: !a.is_active })
}, 'Modification impossible')

function remove(a: ClientPortalAccount): void {
  confirm.require({
    header: "Supprimer l'accès",
    message: `Supprimer l'accès de ${a.name} (${a.email}) à l'espace client ?`,
    icon: 'pi pi-exclamation-triangle',
    acceptProps: { label: 'Supprimer', severity: 'danger' },
    rejectProps: { label: 'Annuler', severity: 'secondary', text: true },
    accept: () => void run(() => api.clientPortal.remove(a.id), 'Suppression impossible'),
  })
}

async function copyLink(): Promise<void> {
  try {
    await navigator.clipboard.writeText(invitation.value?.invite_url ?? '')
    toast.add({ severity: 'success', summary: 'Lien copié', life: 2500 })
  } catch {
    toast.add({ severity: 'warn', summary: 'Copie impossible', detail: 'Sélectionnez le lien et copiez-le.', life: 4000 })
  }
}

const suggestions = () => props.contacts.filter((c) => c.email && !settings.value?.accounts.some((a) => a.email.toLowerCase() === c.email!.toLowerCase())).slice(0, 6)
</script>

<template>
  <Message v-if="error" severity="warn" :closable="false">{{ error }}</Message>
  <div v-else-if="settings" class="portal-panel">
    <p class="muted">
      Le client voit ses devis envoyés, acceptés ou refusés ({{ settings.visible.quotes }}), et ce que vous choisissez de lui montrer :
      {{ settings.visible.projects }} projet(s), {{ settings.visible.invoices }} facture(s). Bouton <strong>Montrer au client</strong> sur chaque fiche.
      Adresse : <a :href="settings.url" target="_blank" rel="noopener">{{ settings.url }}</a>
    </p>

    <Message v-if="invitation" :severity="invitation.email_sent ? 'success' : 'warn'" :closable="false">
      <div class="invited">
        <span>{{ invitation.email_sent ? `Invitation envoyée à ${invitation.email}.` : `L'e-mail à ${invitation.email} n'est pas parti : transmettez-lui ce lien vous-même.` }} Lien personnel, valable 7 jours :</span>
        <code>{{ invitation.invite_url }}</code>
        <Button label="Copier le lien" icon="pi pi-copy" size="small" severity="secondary" @click="copyLink" />
      </div>
    </Message>

    <ul class="accounts">
      <li v-for="a in settings.accounts" :key="a.id">
        <div class="grow">
          <strong>{{ a.name }}</strong> <span class="muted">{{ a.email }}</span>
          <div class="muted small">{{ a.last_login_at ? `Dernière connexion : ${formatDateTime(a.last_login_at)}` : `Invité le ${formatDateTime(a.invited_at)}` }}</div>
        </div>
        <Tag v-bind="!a.is_active ? { value: 'Désactivé', severity: 'secondary' } : a.activated ? { value: 'Actif', severity: 'success' } : { value: 'Invité', severity: 'info' }" />
        <Button v-if="a.is_active" :label="a.activated ? 'Nouveau mot de passe' : 'Renvoyer l\'invitation'" icon="pi pi-envelope" size="small" text :disabled="busy" @click="reinvite(a)" />
        <Button :label="a.is_active ? 'Désactiver' : 'Réactiver'" size="small" text severity="secondary" :disabled="busy" @click="setActive(a)" />
        <Button icon="pi pi-trash" size="small" text rounded severity="danger" :aria-label="`Supprimer l'accès de ${a.name}`" :disabled="busy" @click="remove(a)" />
      </li>
    </ul>
    <p v-if="!settings.accounts.length" class="muted">Personne n'a encore accès à l'espace de ce client.</p>

    <form class="invite" @submit.prevent="invite">
      <div class="form-field"><label for="cp-name">Nom</label><InputText id="cp-name" v-model="form.name" required /></div>
      <div class="form-field"><label for="cp-email">Adresse e-mail</label><InputText id="cp-email" v-model="form.email" type="email" required /></div>
      <Button type="submit" label="Inviter" icon="pi pi-user-plus" :loading="busy" :disabled="!form.name.trim() || !form.email.trim()" />
    </form>
    <div v-if="suggestions().length" class="suggest">
      <span class="muted small">Contacts :</span>
      <Button v-for="c in suggestions()" :key="c.email!" :label="c.name" size="small" severity="secondary" outlined @click="Object.assign(form, { name: c.name, email: c.email })" />
    </div>
  </div>
  <p v-else class="muted">Chargement…</p>
</template>

<style scoped>
.portal-panel,
.invited {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.invited {
  gap: 0.5rem;
  align-items: flex-start;
}

.portal-panel p {
  margin: 0;
}

code {
  overflow-wrap: anywhere;
  user-select: all;
}

.accounts {
  margin: 0;
  padding: 0;
  list-style: none;
}

.accounts li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 0;
  border-bottom: 1px solid var(--p-content-border-color);
}

.grow {
  flex: 1 1 14rem;
  min-width: 0;
  overflow-wrap: anywhere;
}

.small {
  font-size: 0.8125rem;
}

.invite,
.suggest {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.75rem;
}

.suggest {
  align-items: center;
  gap: 0.5rem;
}
</style>
