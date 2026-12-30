# Achats

Menu **Stock et achats › Achats**. Demandes de prix, bons de commande, réceptions et paiements des fournisseurs.

<!-- mots-clés : commande, bon de commande, fournisseur, réception, réceptionner, fusionner, demande de prix, devis fournisseur, DP, paiement, payer, dernier prix payé, prix fournisseur, règlement, reste à payer, purchase -->

## Créer un achat

- **Nouvel achat** : fournisseur, puis lignes (articles du stock ou lignes libres). Une ligne d'article reprend la **référence et le prix de ce fournisseur** (onglet Fournisseurs de la fiche article), sinon la référence et le coût de l'article.
- Depuis un article : **Commander** ; depuis un devis : **Commander** (articles du devis).
- **Fusionner** réunit plusieurs achats brouillons du même fournisseur.
- Sur une petite fenêtre, le tableau des lignes défile horizontalement dans sa carte.

## Demander les prix

Avant de commander, on peut demander ses prix au fournisseur :

1. Sur un brouillon, **Demander les prix** : l'achat passe en « Demande de prix » et reçoit un numéro DP-AAAA-NNNN.
2. **Envoyer** envoie la demande par e-mail au fournisseur, avec le PDF **Demande de prix** (articles et quantités, sans prix, colonnes prix et délai à remplir).
3. À la réponse du fournisseur, saisissez les prix reçus dans les lignes (elles restent modifiables), puis **Commander**.

L'onglet **Demandes de prix** de la liste regroupe celles qui attendent une réponse.

## Commander et réceptionner

1. **Commander** : l'achat passe en commandé ; **Bon de commande** génère le PDF, **Envoyer** l'envoie par e-mail au fournisseur. L'objet et le texte proposés citent le projet de l'achat.
2. À l'arrivée du matériel : **Réceptionner**, saisir les quantités reçues, **Enregistrer la réception**. Les quantités entrent en stock.

**Pièces jointes** : dans la fenêtre d'envoi (demande de prix ou bon de commande), cochez les documents de l'achat à joindre, ou **Joindre un fichier** depuis l'ordinateur ; **Garder aussi ces fichiers** les range dans l'onglet **Documents**. 18 Mo au total, PDF compris.

Une réception peut être partielle ; le reste attend une prochaine réception.

À la réception, le prix payé est enregistré comme **dernier prix payé** à ce fournisseur et devient le prix de son offre. Le **coût de l'article** ne change que si ce fournisseur est son **fournisseur principal** ; un article sans fournisseur prend celui de l'achat comme principal. Décocher la mise à jour des coûts garde les prix et le coût tels quels (seul le dernier prix payé est noté). L'onglet **Envois** garde la trace des e-mails envoyés au fournisseur.

## Payer le fournisseur

Onglet **Paiements** d'un achat commandé (comptable) :

- Saisissez le montant, la date, le mode (Wave, Orange Money, Free Money, virement, chèque, espèces, carte) et une référence, puis **Enregistrer le paiement**. Plusieurs paiements sont possibles jusqu'au solde.
- Le statut de paiement suit : **Non payé**, **Payé en partie**, **Payé** ; la carte des totaux affiche le payé et le reste à payer.
- L'onglet **À payer** de la liste montre les achats commandés pas encore soldés.
- Les paiements fournisseurs comptent en sortie dans le bilan de la comptabilité (et non plus les réceptions). Les réceptions enregistrées avant cette fonction ont été reprises comme paiements à leur date.
- Un achat qui a des paiements ne s'annule pas : retirez d'abord ses paiements.
