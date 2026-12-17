# Profils et droits

Ce que chaque profil peut faire. Un utilisateur peut cumuler plusieurs profils ; l'interface cache ce qu'il ne peut pas faire et le serveur le vérifie toujours.

<!-- mots-clés : rôle, permission, accès, administrateur, manager, chef de projet, commercial, comptable, magasinier, technicien, prix, marge, coût -->

## Type de compte

- **Gestionnaire** : front web et application mobile.
- **Technicien** : application mobile uniquement, sans aucun prix.

## Profils

- **Administrateur** (gérant, responsable informatique) : tout.
- **Manager** (direction) : tout, sauf gérer les administrateurs.
- **Chef de projet** : ses projets, leurs devis, tâches et chantiers.
- **Commercial** : clients, demandes, devis.
- **Comptable** : factures, paiements, achats, dépenses, banque.
- **Magasinier** : stock, réceptions, bons de livraison.
- **Technicien** : interventions sur le terrain (mobile).

## Voir tout ou seulement ses éléments

Pour chaque module, un profil voit **tout**, ou seulement **ses éléments** (créés par lui, qui lui sont affectés, ou liés à ses projets). Par exemple, un Chef de projet ne voit que les devis de ses projets.

## Permissions sensibles

- **Voir les prix de vente** : sans elle, aucun prix, total ni remise n'est envoyé, PDF et exports compris.
- **Voir les coûts et marges** : prix d'achat, coefficients, marges.
- **Valider les devis** (accepté / envoyé), **émettre les factures**.
- **Banque**, **signature et cachet**, **exports**, **suppression définitive**, **journal d'audit**.

Un technicien ne peut jamais recevoir les prix ni les coûts.
