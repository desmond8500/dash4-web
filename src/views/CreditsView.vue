<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { FLATICON_URL, planIconCredits } from '@dash4/shared'
import Card from 'primevue/card'
import PageHero from '@/components/PageHero.vue'
import { api } from '@/services/api'
import { useAuthStore } from '@/stores/auth'

/**
 * Crédits de l'application : auteurs des icônes sous licence (Flaticon), lus sur la bibliothèque des icônes des plans.
 * Visible par tous les comptes, la mention devant rester facile à trouver.
 */
const auth = useAuthStore()
const credits = ref<ReturnType<typeof planIconCredits>>([])
const loaded = ref(false)

onMounted(async () => {
  if (auth.canAny(['sites.view', 'sites.view.own', 'stock.view'])) {
    try {
      credits.value = planIconCredits(await api.planIcons.list())
    } catch {
      // Liste indisponible : la mention générale reste affichée
    }
  }
  loaded.value = true
})
</script>

<template>
  <div class="page credits">
    <PageHero title="Crédits" subtitle="Ressources graphiques utilisées dans Dash4" icon="pi pi-heart" />

    <Card class="credits-card">
      <template #title>Icônes des plans</template>
      <template #content>
      <p>
        Certaines icônes des plans viennent de
        <a :href="FLATICON_URL" target="_blank" rel="noopener noreferrer">Flaticon</a>
        (www.flaticon.com). Elles sont utilisées avec l'autorisation de leurs auteurs, cités ci-dessous.
      </p>
      <ul v-if="credits.length" class="list">
        <li v-for="c in credits" :key="c.credit">
          Icônes conçues par <strong>{{ c.credit }}</strong> pour
          <a :href="FLATICON_URL" target="_blank" rel="noopener noreferrer">Flaticon</a>
          <span class="muted"> — {{ c.icons.join(', ') }}</span>
        </li>
      </ul>
      <p v-else-if="loaded" class="muted small">Aucun auteur renseigné pour le moment (champ « Crédit » des icônes des plans).</p>
      <p class="muted small">Les symboles intégrés et les pictogrammes en couleurs de la bibliothèque standard sont dessinés pour Dash4.</p>
      </template>
    </Card>
  </div>
</template>

<style scoped>
.credits-card {
  max-width: 52rem;
}

.list {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding-left: 1.2rem;
}
</style>
