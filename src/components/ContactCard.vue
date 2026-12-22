<script setup lang="ts">
import { computed, ref } from 'vue'
import Button from 'primevue/button'
import Menu from 'primevue/menu'
import type { MenuItem } from 'primevue/menuitem'
import type { Contact } from '@dash4/shared'
import { initials } from '@/utils/clients'
import { telHref } from '@/utils/contactLists'

/**
 * Contenu d'une carte contact (à placer dans une `CardGrid` avec `card-class="contact-card"`) :
 * initiales à gauche, nom, fonction, société et coordonnées à droite, actions dans le menu ⋮.
 */
const props = withDefaults(
  defineProps<{
    contact: Contact
    /** Affiche le client (ou la société) du contact ; inutile sur la fiche du client. */
    showCompany?: boolean
    canEdit?: boolean
    canDelete?: boolean
  }>(),
  { showCompany: false, canEdit: false, canDelete: false },
)
const emit = defineEmits<{ edit: [contact: Contact]; delete: [contact: Contact] }>()

const phones = computed(() =>
  [...new Set([props.contact.phone, ...(props.contact.phones ?? []).map((p) => p.number)].filter((v): v is string => !!v))],
)
const emails = computed(() =>
  [...new Set([props.contact.email, ...(props.contact.emails ?? []).map((e) => e.address)].filter((v): v is string => !!v))],
)

const menu = ref<InstanceType<typeof Menu> | null>(null)
const items = computed<MenuItem[]>(() =>
  [
    props.canEdit && { label: 'Modifier', icon: 'pi pi-pencil', command: () => emit('edit', props.contact) },
    props.canEdit && props.canDelete && { separator: true },
    props.canDelete && { label: 'Supprimer', icon: 'pi pi-trash', class: 'danger-item', command: () => emit('delete', props.contact) },
  ].filter(Boolean) as MenuItem[],
)
</script>

<template>
  <div class="contact-avatar" aria-hidden="true">{{ initials(props.contact.full_name) }}</div>
  <div class="contact-body">
    <span class="contact-name">{{ props.contact.civility ? `${props.contact.civility.label} ` : '' }}{{ props.contact.full_name }}</span>
    <span v-if="props.contact.job_title" class="contact-job">{{ props.contact.job_title }}</span>
    <template v-if="props.showCompany">
      <RouterLink v-if="props.contact.client" class="contact-company" :to="{ name: 'client', params: { id: props.contact.client.id } }">
        <i class="pi pi-building" aria-hidden="true" /> {{ props.contact.client.name }}
      </RouterLink>
      <span v-else-if="props.contact.company" class="contact-company"><i class="pi pi-building" aria-hidden="true" /> {{ props.contact.company }}</span>
    </template>
    <div v-if="emails.length || phones.length" class="contact-channels">
      <a v-for="address in emails" :key="`e${address}`" :href="`mailto:${address}`" :title="address"><i class="pi pi-envelope" aria-hidden="true" /> {{ address }}</a>
      <a v-for="number in phones" :key="`p${number}`" :href="telHref(number)"><i class="pi pi-phone" aria-hidden="true" /> {{ number }}</a>
    </div>
  </div>
  <template v-if="items.length">
    <Button
      icon="pi pi-ellipsis-v"
      text
      rounded
      size="small"
      severity="secondary"
      class="contact-more"
      :aria-label="`Actions pour ${props.contact.full_name}`"
      aria-haspopup="true"
      @click.stop="menu?.toggle($event)"
    />
    <Menu ref="menu" :model="items" popup />
  </template>
</template>
