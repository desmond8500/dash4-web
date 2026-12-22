# dash4-web — consignes

- Front web Vue 3.5 + Vite 8 + TypeScript + Pinia + Vue Router 5 + PrimeVue 4 (Aura). Interface en français, code en anglais.
- Réservé aux comptes gestionnaires ; les techniciens sont renvoyés vers l'application mobile.
- Appels API uniquement via `api` (`src/services/api.ts`, client de `@dash4/shared`) ; types de `@dash4/shared`.
- Chaque page déclare ses permissions dans `meta.permissions` ; chaque entrée de menu dans `src/menu.ts`. L'interface cache, l'API vérifie.
- Composants PrimeVue importés un par un ; styles communs dans `src/style.css`.
- Erreurs d'API : toujours un `try/catch` (jamais un `try/finally` sans `catch`) autour d'un appel `api.*`, message via `toast.add({ severity: 'error', summary: '…', detail: apiErrorMessage(e), life: 5000 })` (`src/utils/errors.ts`). Un formulaire mappe en plus `ApiError.errors` sur ses champs.
- Push direct sur `main` (déployé par Netlify) ; tests Vitest pour la logique (gardes, menu, stores).
- Documentation (guide utilisateur, page /documentation, réservée aux administrateurs) : un fichier Markdown par page dans `src/docs/` (`NN-slug.md`, `# Titre`, sections `## `, ligne `<!-- mots-clés : … -->` pour la recherche ; pas de tableaux). **Toute fonction ajoutée ou modifiée met à jour la page concernée dans le même commit.**
- Listes : `useListQuery(filters, load)` garde les filtres dans l'adresse, `latest()` écarte les réponses en retard ; `:first` sur les tableaux paginés. Nom d'une fiche dans un tableau : `RowLink` (vrai lien, clavier).
- Choisir un client, un projet ou un fournisseur : `ClientPicker`, `RecordPicker` (recherche serveur). Jamais une liste chargée en une page de 100.
- Fenêtre avec une saisie : `FormDialog` à la place de `Dialog` ; éditeur en pleine page : `useUnsaved(dirty)`. Questions : `askConfirm`, `askText` (`src/utils/ask.ts`), jamais `window.confirm` ni `window.prompt`.
- Texte coloré : `--danger-text`, `--warning-text`, `--success-text` (lisibles en clair et en sombre). Rien sous 12 px.
- `npm run lint`, `npm test`, `npm run test:e2e` (parcours et accessibilité dans Chrome : `CHROME_PATH=/usr/bin/google-chrome`).
- `@dash4/shared` est épinglé sur un commit : voir le CLAUDE.md de dash4-shared pour changer de version.
