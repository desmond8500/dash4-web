<script setup lang="ts">
/**
 * Logo officiel TYTO Services (redessiné en SVG d'après le fichier de la marque) :
 * cercle et tête de chouette en or, nom « TYTO » au Y en forme de U, « SERVICES » entre deux traits dorés.
 * - `emblem` : cercle et chouette seuls (menu réduit, favicon) ;
 * - `wordmark` : symbole + « TYTO » (menu latéral), avec un sous-titre facultatif ;
 * - `full` : le logo complet, nom dans le cercle (écran de connexion).
 * Les lettres prennent la couleur du texte (`currentColor`) : noir sur fond clair, blanc sur le menu vert.
 */
const props = withDefaults(defineProps<{ variant?: 'emblem' | 'wordmark' | 'full'; subtitle?: string }>(), {
  variant: 'wordmark',
  subtitle: '',
})
</script>

<template>
  <span class="tyto-logo" :class="`tyto-logo--${props.variant}`" role="img" aria-label="TYTO Services">
    <!-- Logo complet : tout tient dans le cercle -->
    <svg v-if="props.variant === 'full'" class="full" viewBox="40 40 1170 1170" aria-hidden="true" focusable="false">
      <g class="gold" fill="none" stroke-width="24">
        <circle cx="625" cy="622" r="550" />
        <path d="M180 336 C 290 245, 500 210, 625 394 C 750 210, 960 245, 1070 336" stroke-width="30" stroke-linejoin="round" />
      </g>
      <g fill="currentColor">
        <path d="M207 490 H395 V520 H313 V708 H282 V520 H207 Z" />
        <path d="M415 490 H446 V512 C446 556 476 582 512 582 C548 582 579 556 579 512 V490 H610 V512 C610 566 575 604 528 610 V708 H497 V610 C450 604 415 566 415 512 Z" />
        <path d="M625 490 H801 V520 H726 V710 H695 V520 H625 Z" />
        <path d="M917 486 C985 486 1037 538 1037 602 C1037 666 985 718 917 718 C849 718 797 666 797 602 C797 538 849 486 917 486 Z M917 514 C866 514 826 553 826 602 C826 651 866 690 917 690 C968 690 1008 651 1008 602 C1008 553 968 514 917 514 Z" fill-rule="evenodd" />
      </g>
      <g class="gold">
        <rect x="213" y="804" width="114" height="12" />
        <rect x="927" y="804" width="114" height="12" />
      </g>
      <text x="628" y="845" text-anchor="middle" class="services" fill="currentColor">SERVICES</text>
    </svg>

    <template v-else>
      <svg class="emblem" viewBox="62 60 1126 1126" aria-hidden="true" focusable="false">
        <g class="gold" fill="none">
          <circle cx="625" cy="622" r="550" stroke-width="44" />
          <path d="M180 336 C 290 245, 500 210, 625 394 C 750 210, 960 245, 1070 336" stroke-width="52" stroke-linejoin="round" />
        </g>
      </svg>
      <span v-if="props.variant === 'wordmark'" class="words">
        <svg class="name" viewBox="200 484 842 236" aria-hidden="true" focusable="false">
          <g fill="currentColor">
            <path d="M207 490 H395 V520 H313 V708 H282 V520 H207 Z" />
            <path d="M415 490 H446 V512 C446 556 476 582 512 582 C548 582 579 556 579 512 V490 H610 V512 C610 566 575 604 528 610 V708 H497 V610 C450 604 415 566 415 512 Z" />
            <path d="M625 490 H801 V520 H726 V710 H695 V520 H625 Z" />
            <path d="M917 486 C985 486 1037 538 1037 602 C1037 666 985 718 917 718 C849 718 797 666 797 602 C797 538 849 486 917 486 Z M917 514 C866 514 826 553 826 602 C826 651 866 690 917 690 C968 690 1008 651 1008 602 C1008 553 968 514 917 514 Z" fill-rule="evenodd" />
          </g>
        </svg>
        <span v-if="props.subtitle" class="subtitle">{{ props.subtitle }}</span>
      </span>
    </template>
  </span>
</template>

<style scoped>
.tyto-logo {
  display: inline-flex;
  align-items: center;
  gap: 0.65rem;
  color: inherit;
  line-height: 1;
}

.gold {
  stroke: var(--tyto-gold, #c9a227);
  fill: none;
}

rect.gold,
.gold rect {
  fill: var(--tyto-gold, #c9a227);
  stroke: none;
}

.emblem {
  width: 2.4rem;
  height: 2.4rem;
  flex-shrink: 0;
}

.words {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.name {
  height: 1.3rem;
  width: auto;
  aspect-ratio: 842 / 236;
}

.subtitle {
  font-size: 0.72rem;
  font-weight: 500;
  opacity: 0.8;
}

.full {
  width: 11rem;
  height: 11rem;
}

.services {
  font-family: 'Montserrat Variable', Montserrat, sans-serif;
  font-size: 84px;
  font-weight: 500;
  letter-spacing: 14px;
}
</style>
