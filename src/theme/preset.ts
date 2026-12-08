import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

/**
 * Thème clair « papier » : moins d'éblouissement en pleine lumière.
 * - Plus de blanc pur : cartes et champs en blanc cassé chaud, fond de page un ton plus soutenu,
 *   pour que les blocs restent bien séparés sans reflet.
 * - Gris chauds (légèrement beiges) au lieu des gris bleutés d'Aura, plus doux pour les yeux.
 * - Texte plus foncé (contraste 10:1) et texte secondaire relevé (7:1), lisibles même sous un soleil vif ;
 *   indications des champs à 4,7:1.
 * - Couleur principale plus profonde (vert 700 au lieu de 500) : moins « fluo », et le texte blanc
 *   des boutons passe de 2,5:1 à 5,5:1 ; liens à 5,3:1.
 * Le thème sombre n'est pas modifié.
 */

/** Gris chauds du thème clair (0 = cartes et champs, 50 = fond de page). */
export const lightSurface = {
  0: '#fbfaf7',
  50: '#f3f1ec',
  100: '#ebe8e2',
  200: '#dedad2',
  300: '#cac5bc',
  400: '#a29c92',
  500: '#75706a',
  600: '#5a554d',
  700: '#3f3b35',
  800: '#2b2824',
  900: '#1d1b18',
  950: '#121110',
}

export const Dash4Preset = definePreset(Aura, {
  semantic: {
    colorScheme: {
      light: {
        surface: lightSurface,
        primary: {
          color: '{primary.700}',
          contrastColor: '#ffffff',
          hoverColor: '{primary.800}',
          activeColor: '{primary.900}',
        },
        highlight: {
          background: '{primary.100}',
          focusBackground: '{primary.200}',
          color: '{primary.800}',
          focusColor: '{primary.900}',
        },
        text: {
          color: '{surface.700}',
          hoverColor: '{surface.800}',
          mutedColor: '{surface.600}',
          hoverMutedColor: '{surface.700}',
        },
        formField: {
          background: '{surface.0}',
          filledBackground: '{surface.50}',
          borderColor: '{surface.300}',
          hoverBorderColor: '{surface.400}',
          color: '{surface.800}',
          placeholderColor: '{surface.500}',
        },
        content: {
          background: '{surface.0}',
          hoverBackground: '{surface.100}',
          borderColor: '{surface.200}',
        },
      },
    },
  },
})
