import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

/**
 * Thèmes TYTO (charte TYTO Services : vert pour l'interface, or pour la marque, police Montserrat).
 * - Mineral (clair, par défaut) : cartes blanches sur un fond gris-vert très léger, menu vert foncé.
 * - Paper (clair) : blancs cassés et gris chauds, moins d'éblouissement en pleine lumière.
 * - Tabler (clair et sombre) : couleurs du kit Tabler (bleu, gris bleutés, menu bleu nuit, police Inter).
 * - Sombre : gris verts très foncés.
 * Les thèmes clairs diffèrent par leurs gris (`surface`), changés à la volée par `applyLightStyle` ;
 * Tabler change aussi la couleur principale, la police et les arrondis (`html.theme-tabler` dans `style.css`).
 * Texte à 10:1, texte secondaire à 7:1, blanc sur le vert des boutons à plus de 6:1.
 */

/** Vert TYTO (boutons, liens, sélection). */
export const tytoGreen = {
  50: '#effaf3',
  100: '#d8f2e1',
  200: '#b3e4c6',
  300: '#80cfa2',
  400: '#4bb37a',
  500: '#27975c',
  600: '#1a7c4a',
  700: '#146a3f',
  800: '#125535',
  900: '#10462d',
  950: '#072818',
}

/** Or de la charte TYTO (#C9A227) : marque et mises en avant. */
export const tytoGold = {
  50: '#fcf8ea',
  100: '#f7eecb',
  200: '#efdc95',
  300: '#e4c65a',
  400: '#d8b136',
  500: '#c9a227',
  600: '#a9831c',
  700: '#86641a',
  800: '#6f521c',
  900: '#5e451c',
  950: '#36250c',
}

/** Gris du thème Mineral (0 = cartes et champs, 50 = fond de page). */
export const mineralSurface = {
  0: '#ffffff',
  50: '#f3f6f4',
  100: '#e8edea',
  200: '#d8dfdb',
  300: '#c0c9c4',
  400: '#96a29c',
  500: '#68756f',
  600: '#4f5b56',
  700: '#36403c',
  800: '#242c29',
  900: '#171e1b',
  950: '#0d1311',
}

/** Gris chauds du thème Paper (0 = cartes et champs, 50 = fond de page). */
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
export const paperSurface = lightSurface

/** Gris bleutés du thème Tabler (0 = cartes et champs, 50 = fond de page). */
export const tablerSurface = {
  0: '#ffffff',
  50: '#f6f8fb',
  100: '#eef1f5',
  200: '#dce1e7',
  300: '#c8d0d9',
  400: '#929dab',
  500: '#667382',
  600: '#435066',
  700: '#2c3a4d',
  800: '#182433',
  900: '#111b27',
  950: '#0a121b',
}

/** Gris bleu nuit de Tabler sombre (900 = cartes, 950 = fond de page). */
export const tablerDarkSurface = {
  0: '#ffffff',
  50: '#f1f4f8',
  100: '#dfe5ec',
  200: '#c8d0d9',
  300: '#a9b4c1',
  400: '#8e9bab',
  500: '#667382',
  600: '#465468',
  700: '#2c3c51',
  800: '#213044',
  900: '#182433',
  950: '#111a26',
}

/** Gris verts du thème sombre (900 = cartes, 950 = fond de page). */
export const darkSurface = {
  0: '#ffffff',
  50: '#f1f4f2',
  100: '#dfe5e2',
  200: '#c2ccc7',
  300: '#9eaaa4',
  400: '#7d8a84',
  500: '#5e6b66',
  600: '#44514c',
  700: '#2f3a36',
  800: '#212b27',
  900: '#161e1b',
  950: '#0d1311',
}

export const Dash4Preset = definePreset(Aura, {
  primitive: {
    tyto: tytoGreen,
    gold: tytoGold,
  },
  components: {
    // Boutons de choix (« En cours », « Acceptés »…) : texte assez foncé sur leur fond gris (7:1)
    togglebutton: {
      colorScheme: {
        light: { root: { color: '{surface.700}', hoverColor: '{surface.800}' }, icon: { color: '{surface.700}', hoverColor: '{surface.800}' } },
        dark: { root: { color: '{surface.200}', hoverColor: '{surface.50}' }, icon: { color: '{surface.200}', hoverColor: '{surface.50}' } },
      },
    },
  },
  semantic: {
    primary: tytoGreen,
    colorScheme: {
      light: {
        surface: mineralSurface,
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
      dark: {
        surface: darkSurface,
        primary: {
          color: '{primary.400}',
          contrastColor: '{surface.950}',
          hoverColor: '{primary.300}',
          activeColor: '{primary.200}',
        },
        highlight: {
          background: 'color-mix(in srgb, {primary.400}, transparent 84%)',
          focusBackground: 'color-mix(in srgb, {primary.400}, transparent 76%)',
          color: '{primary.200}',
          focusColor: '{primary.100}',
        },
      },
    },
  },
})
