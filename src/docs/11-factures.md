# Factures et échéancier

Menus **Ventes › Factures** et **Ventes › Échéancier**.

<!-- mots-clés : facture, facture groupée, regrouper, grouper, relevé, modifier un relevé, ordre des factures, règlement global, paiement, encaissement, avoir, relance, pièce jointe, impayé, retard, émettre, échéance -->

## Liste des factures

Filtres : **Brouillons**, **À encaisser**, **En retard**. Le total **Encaissé ce mois-ci** s'affiche en haut.

## Créer une facture

- Depuis un devis accepté : **Facturer**.
- **Facture groupée** (liste des factures, ou onglet **Factures** d'un client) : une seule facture pour plusieurs devis **acceptés** du même client. Cochez les devis : chacun a une ligne, à son reste à facturer hors taxes ; le PDF liste les devis, puis donne le détail de chacun. Les devis doivent avoir la même taxe. Chaque devis compte ensuite comme facturé pour sa part ; supprimer le brouillon ou annuler la facture le rend de nouveau facturable.
- **Facture libre** : sans devis, lignes saisies à la main.
- Depuis un contrat : **Facturer la période**.

Une facture reste en **brouillon** (modifiable) tant qu'elle n'est pas **émise**. **Émettre la facture** lui donne son numéro définitif.

## Acomptes déjà payés

Un acompte coché **payé** sur un devis est déduit de la facture de ce devis **à l'émission**, y compris d'une **facture groupée** (chaque devis avec ses acomptes). Il apparaît dans les paiements de la facture (mode *Acompte*, à la date où il a été payé) et sur le PDF ; le reste à payer en tient compte.

- Facture déjà émise, ou acompte payé après l'émission : bouton **Déduire de la facture** dans l'onglet **Paiements**.
- Un acompte n'est jamais déduit deux fois : celui qui a sa propre facture d'acompte, ou déjà saisi comme paiement du même montant, n'est pas repris.
- Devis facturé seulement en partie : l'acompte est déduit quand le reste du devis est facturé, pas avant.
- Pour annuler, retirez le paiement de la facture. Un acompte déduit ne peut être ni supprimé ni modifié (montant, payé) avant cela.

## Paiements, relances, avoirs

- **Enregistrer le paiement** : montant, date, mode. La facture passe à *Réglée* quand tout est payé.
- **Relancer** : e-mail de relance au client. Comme pour l'envoi, l'objet et le texte citent le projet de la facture.
- **Pièces jointes** : dans la fenêtre d'envoi ou de relance, cochez les documents de la facture à joindre, ou **Joindre un fichier** depuis l'ordinateur ; **Garder aussi ces fichiers** les range dans l'onglet **Documents**. 18 Mo au total, PDF compris.
- **Envoyer** : envoi de la facture par e-mail ; **PDF** pour la télécharger.
- Nom du fichier PDF : date, « Facture » et sa référence, puis le projet (à défaut, le client), par exemple `2026-12-04 - Facture FAC-2026-0001 - Hôtel Teranga.pdf`.
- **Créer un avoir** : annule tout ou partie d'une facture émise.

## Grouper des factures déjà émises (relevé)

**Grouper des factures** (liste des factures, ou onglet **Factures** d'un client) réunit dans un **relevé** des factures émises et non soldées du même client. Chaque facture garde son numéro ; le relevé a le sien (REL-AAAA-NNNN) et ne compte pas en comptabilité. Les **acomptes déjà payés** sur les devis sont déduits des factures à la création du relevé (case à décocher au besoin) ; sur un relevé existant, bouton **Déduire des factures**.

- **Modifier** : titre, date, texte imprimé et factures du relevé. Cochez une facture émise et non soldée du client pour l'ajouter, décochez-la pour la retirer (deux factures au moins). Le numéro ne change pas ; une facture retirée garde ses paiements et les acomptes déjà déduits. Un relevé déjà envoyé est à renvoyer.
- **Ajouter des factures** : au-dessus de la liste, propose les factures émises et non soldées du client qui ne sont pas encore dans le relevé.
- **Ordonner** : glissez une facture par sa poignée, ou utilisez les flèches. Le PDF et l'e-mail suivent cet ordre ; une facture ajoutée ensuite se met à la fin. **Remettre dans l'ordre des dates** annule l'ordre manuel. Un règlement global va toujours d'abord à la facture la plus ancienne.
- **PDF** : la liste des factures avec le reste à payer, puis chaque facture en détail (option : la liste seule).
- **Envoyer** : par e-mail au client, avec d'autres pièces jointes au choix.
- **Enregistrer un règlement** : un seul montant pour tout le relevé, réparti sur les factures, de la plus ancienne à la plus récente. Pour corriger, retirez le paiement sur la facture.
- Supprimer un relevé ne change ni ses factures, ni leurs paiements.

Bouton **Relevés** de la liste des factures : tous les relevés.

## Échéancier

L'échéancier montre ce qu'il reste **à encaisser**, par période, **dont en retard**.
