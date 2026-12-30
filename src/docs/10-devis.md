# Devis

Menu **Ventes › Devis**. Du brouillon à l'acceptation, avec PDF et envoi par e-mail.

<!-- mots-clés : proposition, section, ligne, remise, acompte, bordereau, bon de livraison, pdf, signature, envoyer, pièce jointe, document, fichier, accepter, refuser, dupliquer, quantitatif, commander, achat, commander une section, devis groupé, coefficient -->

## Statuts

*Brouillon* → *Envoyé* → *Accepté* ou *Refusé* ; un devis peut aussi être *Annulé*. Passer un devis en accepté ou refusé demande la permission de validation.

Filtres de la liste : **Brouillons**, **Envoyés**, **Acceptés**, **Refusés et annulés**.

## Créer un devis

**Nouveau devis** (ou depuis une fiche client, un projet, une visite de chantier). Choisissez le client, le projet et éventuellement un modèle.

Le devis est organisé en **sections**, chacune contenant des **lignes** (désignation, référence, quantité, unité, prix).

- **Ajouter la section**, **Insérer un modèle** (section ou système prêt à l'emploi).
- Ligne libre (sans article) : coefficient proposé **1,2**, modifiable ; même valeur pour une ligne libre d'un modèle de devis.
- Lignes liées aux **articles du stock** : photo, prix et coût repris. **Lier aux articles du stock** rattache automatiquement les lignes sans article à l'article de même référence ou désignation.
- **Tout réduire / Tout agrandir** : chaque section en carte résumé.
- **Enregistrer la section comme modèle** pour la réutiliser.
- **Changer le client** (ou seulement son nom sur le devis).

Les totaux (HT, taxes, total) sont recalculés à chaque modification. Les prix d'achat et marges ne sont visibles qu'avec la permission correspondante.

## PDF et envoi

- **PDF** : devis mis en page, avec signature et cachet de l'entreprise. Options : sans le tableau des totaux, devis neutre, feuille de suivi « Déposé / Payé » (jamais jointe aux e-mails).
- **Quantitatif** : matériel et quantités, sans prix ni forfaits.
- **Envoyer** : e-mail au client ; l'historique est dans l'onglet **Envois**. L'objet et le texte proposés citent le projet du devis (tous les projets d'un devis groupé) ; ils restent modifiables avant l'envoi.
- **Pièces jointes** : dans la fenêtre d'envoi (devis ou proposition technique), cochez les documents du devis à joindre, ou **Joindre un fichier** depuis l'ordinateur. **Garder aussi ces fichiers dans les documents du devis** les associe au devis ; décochez pour les joindre seulement à cet e-mail. 18 Mo au total, PDF compris.
- **Documents** (onglet du devis) : associer des fichiers au devis sans les envoyer (PDF, images, Office, DWG/DXF, ZIP).
- **Joindre la copie signée** par le client.

## Après l'acceptation

- **Facturer** : crée une facture depuis le devis (onglet **Factures**).
- **Acomptes** : demandes et paiements d'acompte.
- **Bordereaux** : bons de livraison du matériel.
- **Dépenses** liées au devis.
- **Commander** : crée un achat avec les articles du devis (un brouillon par fournisseur). Pour une seule section : bouton **chariot** dans l'en-tête de la section, ou choix de la section en haut de la fenêtre ; cochez les articles voulus (**Tout cocher**, **Tout décocher**) et ajustez les quantités.
- **Vers le chantier** : crée les appareils du chantier du projet.
- **Proposition technique** : texte de présentation joint au devis. Toutes les sections visibles y figurent, chacune sur sa page, avec leur texte et leurs équipements : lignes **Centrale**, **Organe** et **Autre** (photo, description, fiche technique). Les câbles, accessoires et la main-d'œuvre n'y sont pas ; une section qui n'a que cela garde son titre, son texte et une mention. Pour qu'une ligne y apparaisse, choisissez sa catégorie dans le devis.

**Dupliquer** crée une copie en brouillon.

## Devis groupés

Depuis une fiche client, **Nouveau devis groupé** réunit plusieurs devis du client dans un seul document récapitulatif.

## Modèles de devis

Menu **Ventes › Modèles de devis** : sections et **systèmes** prêts à insérer dans un devis.

- **Nouveau modèle**, **Nouveau système**.
- Le tableau d'un modèle est en lecture ; **Ajouter une ligne** ou le crayon ouvrent une fenêtre pour saisir la ligne ou la lier à un article du stock (désignation, catégorie, unité, coût repris).
- **Trier par catégorie**, **Mettre à jour coûts et coef. depuis le stock**.
