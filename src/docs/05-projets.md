# Projets et chantiers

Menu **Projets › Projets**. Un projet suit une affaire de la demande à la réception : devis, tâches, rapports, chantier technique, PV et badges.

<!-- mots-clés : affaire, chantier, bâtiment, niveau, pièce, local, locaux, générer des locaux, ajouter des locaux, local technique, numérotation, équipement, baie, rack, quantitatif, quantitatif pdf, systèmes pdf, fusionné, par niveau, plusieurs emplacements, plusieurs niveaux, plusieurs locaux, pv de réception, synoptique, synoptique anonyme, synoptique imagé, synoptique vertical, schéma, boucle, étoile, photo article, avancement, résumé pdf, sous-projet, projet parent, basculer, rattacher, documents au nom du client, marque blanche -->

## Liste des projets

Filtres : **Mes projets**, **En cours**, **À venir**, **En pause**, **Terminés**, **Favoris**. La recherche porte sur le nom, le client et le chef de projet.

Statuts : *À venir*, *En cours*, *En pause*, *Terminé*, *Annulé*.

**Nouveau projet** : nom, client, chef de projet, adresse du chantier, période.

## Fiche projet

Onglets (selon vos droits) :

- **Résumé** : informations, avancement, chiffres clés ;
- **Devis**, **Tâches**, **Journaux** du projet ;
- **Chantier** : suivi technique (voir plus bas), avec le pourcentage d'avancement ;
- **PV de réception** ;
- **Badges** du projet ;
- **Notes**, **Documents**, **Liens**, **Contacts**, **Commentaires**.

Le bouton **Nouveau** crée un devis, une tâche, un rapport d'intervention, une visite de chantier, une note, un document ou un lien.

**Autres actions** : photo et logo du chantier, **Discussion du projet** (messagerie), **Résumé PDF**, suppression.

## Sous-projets

Un projet peut avoir des **sous-projets** (un seul niveau : un sous-projet n'en a pas d'autres).

- **Créer** : sur la fiche d'un projet principal, **Nouveau › Sous-projet**. Le client du projet parent est repris (modifiable, par exemple pour le client final).
- **Basculer un projet existant** : **⋮ › Basculer en sous-projet…** (ou **Modifier**), puis choisir le **Projet parent**. Un projet qui a déjà des sous-projets ne peut pas devenir un sous-projet.
- **Redevenir un projet principal** : **⋮ › Redevenir un projet principal** sur la fiche du sous-projet.
- **Liste des projets** : les sous-projets sont listés dans leur projet parent (sous son nom, avec leur statut, du même onglet *En cours*, *Terminés*…). Pendant une recherche, ou avec **Mes projets** ou **Favoris**, la liste est à plat et la carte de chaque sous-projet affiche son **projet parent** (pastille cliquable, aussi sur l'onglet Projets d'un client).
- **Fiche du parent** : l'onglet **Résumé** liste ses sous-projets (client, chef de projet, période, statut) ; la fiche d'un sous-projet affiche son projet parent.

**Documents au nom du client** : dans le formulaire d'un sous-projet, l'option **Documents au nom du client du projet parent** remplace l'entreprise par ce client sur tous les documents du sous-projet : devis, proposition technique, quantitatifs, factures, avoirs, bons de livraison, PV de réception, contrats, rapports d'intervention, fiches, plans, baies, synoptique, DOE, résumé du projet et liste de remise des badges. L'en-tête et le pied de page montrent le nom, l'adresse, le premier téléphone, le premier e-mail et le logo du client ; la signature, le cachet, les coordonnées bancaires, les mentions légales et les conditions générales de l'entreprise n'apparaissent pas. Les bons de commande et demandes de prix aux fournisseurs restent au nom de l'entreprise.

## Chantier

L'onglet **Chantier** décrit l'installation : bâtiments, niveaux, pièces, fiches, quantitatifs, baies (racks), plans et équipements installés.

- Les niveaux peuvent être générés d'un coup.
- **Ajouter des locaux** (icône de grille sur le bâtiment, ou sur un niveau) : crée d'un coup les pièces des niveaux cochés.
  - **Locaux non numérotés** : touchez les noms de la liste (Hall, Local technique, Sanitaires, Parking…) ou saisissez-en un autre avec **Ajouter** ; ils sont créés tels quels sur chaque niveau coché.
  - **Locaux numérotés** (interrupteur) : nom (Bureau, Chambre… ou vide pour le numéro seul), nombre par niveau, premier numéro et numérotation **par niveau** (001, 002 au RDC ; 101, 102 au R+1 ; S101 au SS1 ; M01 en mezzanine ; T01 en terrasse) ou **simple** (1, 2, 3).
  - L'aperçu montre les locaux de chaque niveau ; ceux qui existent déjà sont gardés.
- Les équipements se rattachent à un emplacement et, s'il existe, à l'article du stock (documentation de l'article accessible). La **photo de l'article** s'affiche dans la liste des équipements, en grand sur la fiche de l'équipement, et à côté des articles choisis dans un quantitatif.
- **Plusieurs emplacements d'un coup** : dans **Nouvel équipement**, le champ **Emplacements** accepte plusieurs niveaux ou pièces ; un équipement est créé par emplacement, avec la même fiche (sans n° de série, propre à un seul appareil). Dans un **quantitatif**, la colonne **Emplacement(s)** d'une ligne accepte aussi plusieurs niveaux ou pièces : à l'enregistrement, la ligne devient une ligne par emplacement, avec la même quantité ; le total en tient compte.
- **Quantitatif en PDF** : bouton **PDF** d'un quantitatif, au choix **Fusionné (total par article)** (une ligne par article, quantités de tous les emplacements additionnées), **Détaillé par niveau** (bâtiment › niveau, chaque ligne avec sa pièce ou « Sur le niveau », puis le total du niveau ; les lignes sans emplacement à la fin) ou **les deux**. Aucun prix.
- **Systèmes en PDF** : bouton **PDF** à côté de *Systèmes installés* (tous les systèmes) ou icône PDF d'un système (lui seul). Au choix **Fusionné** (par système, une ligne par article avec la quantité totale), **Détaillé par niveau** (bâtiment › niveau, chaque équipement avec sa pièce ou « Sur le niveau », son système, son état et son n° de série, puis le total du niveau ; les équipements sans emplacement à la fin) ou **les deux**. Sans les équipements retirés, aucun prix.
- Depuis un devis accepté, **Vers le chantier** crée les appareils du chantier à partir des lignes du devis.
- **Synoptique (PDF)** (en haut de l'onglet, ou icône sur un bâtiment) : niveaux du plus haut au plus bas, pièces de chaque niveau, avec ou sans les équipements, sans aucun prix. L'option **Anonyme** enlève toutes les informations de l'entreprise (en-tête avec logo, nom et coordonnées, pied de page avec les mentions légales) ; le projet, le client, l'adresse, les bâtiments et les équipements restent.
- **Synoptique** (vue du chantier, à côté d'*Installation*) : schéma vertical imagé d'un système dans un bâtiment. Un étage par bande, une vignette dessinée par genre d'appareil avec sa quantité (« Dôme x2 »), l'appareil central (enregistreur, centrale…) et les liaisons entre les étages. Il se dessine tout seul à partir des niveaux et des équipements du chantier.
  - **Liaisons** : **Étoile** (chaque étage relié à l'appareil central), **Boucle** (proposée pour la détection incendie : les détecteurs en boucle, les sirènes sur leur propre ligne) ou **Aucune**. Le câblage n'est pas saisi dans Dash4 : c'est un tracé de principe, à contrôler avant de le remettre.
  - **Nom des liaisons** : ce qui s'affiche dans la légende, par exemple *Fibre optique* et *Cat 6*. Ce choix, comme le format et l'indice, est gardé sur cet ordinateur.
  - **Imprimer / PDF** : feuille A4 ou A3, en portrait ou en paysage selon le bâtiment ; choisissez *Enregistrer au format PDF* dans la fenêtre d'impression. **Image** enregistre un PNG, **SVG** un dessin modifiable dans un logiciel vectoriel.
  - Le dessin est choisi d'après le **nom**, puis le **type** de l'équipement (dôme, tube, PTZ, switch, NVR, sirène, déclencheur, lecteur…) ; un appareil non reconnu garde son type et une vignette neutre. Les sous-équipements et les appareils déposés n'y figurent pas ; ceux sans niveau sont signalés au-dessus du dessin.
- Les plans se dessinent dans DashCAD, depuis l'onglet *Chantier › Plans* (voir la page *Plans*).

## PV de réception

L'onglet **PV de réception** prépare les procès-verbaux de fin de travaux du projet, à imprimer ou envoyer en PDF.
