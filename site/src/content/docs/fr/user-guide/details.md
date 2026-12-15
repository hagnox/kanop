---
title: Panneau de détail, tags et historique
description: Le panneau de détail des stories, tâches, features, sprints et releases, la recherche de la barre du haut, les tags et l'historique d'un élément.
---

Un clic sur une story, une tâche ou une feature l'ouvre dans le panneau de détail, à droite de la page.
**Précédent** et **Suivant** parcourent les éléments de la page, **Mode focus** donne au panneau toute la largeur, et le
menu regroupe les actions sur l'élément. Échap ou le bouton de fermeture ferme le panneau, après confirmation
si vous avez des modifications non enregistrées.

Tant qu'une story ou une tâche est ouverte, sa carte est entourée sur chaque page qui l'affiche et les autres
cartes passent en gris : vous la retrouvez d'un coup d'œil sur le tableau.

| Élément | Onglets |
| --- | --- |
| Story | Détails, Commentaires, Pièces jointes, Tests, Tâches, Historique, Développement, Documentation, et Planning poker quand son app est active |
| Tâche | Détails, Commentaires, Pièces jointes, Historique, Développement, Documentation |
| Feature | Détails, Commentaires, Pièces jointes, Stories, Historique, Documentation |
| Release, sprint | Détails, Notes, Pièces jointes |

Quand le panneau est trop étroit pour tous les onglets, les derniers passent dans Plus. Les flèches du clavier
parcourent sa liste et Entrée ouvre l'onglet.

L'onglet **Tâches** d'une story peut [générer des tâches à partir d'un modèle](/fr/user-guide/story-templates/).
L'onglet **Développement** liste les commits, branches et revues des [dépôts liés](/fr/user-guide/repositories/).
L'onglet **Documentation** liste les pages qui citent l'élément, voir [Documentation](#documentation) plus bas. Les
sprints et les releases s'ouvrent dans le même panneau depuis **Releases**, voir
[Planification](/fr/user-guide/planning/).

Le panneau affiche au fur et à mesure les modifications que d'autres font sur son élément, voir
[Mises à jour en direct](/fr/user-guide/live-updates/).

## Liens vers un élément

L'élément ouvert et son onglet sont dans l'adresse de la page : un lien copié ouvre la même vue pour quelqu'un
d'autre.

```text
https://kanop.example.org/projects/SHOP/backlog?story=42&tab=comments
https://kanop.example.org/projects/SHOP/features?feature=7
https://kanop.example.org/projects/SHOP/planning?sprint=12
https://kanop.example.org/projects/SHOP/kanban?task=88
```

Chaque page garde ainsi son élément ouvert : `?story=` sur le backlog, `?feature=` sur Features, `?story=`,
`?release=` ou `?sprint=` sur Releases, `?story=` ou `?task=` sur le [tableau des tâches](/fr/user-guide/board/)
et sur le tableau Kanban, où `?task=` ouvre la story de cette tâche. Une story ouverte par un lien arrive dans
la vue qui la contient : Bac à sable, Backlog ou Terminées.

Une story a aussi une adresse courte, construite sur son numéro : `/projects/SHOP/stories/12` ouvre SHOP-12.
**Copier le lien permanent**, dans le menu de la story, la copie.

Le bouton Retour du navigateur ferme le panneau ou revient à l'élément d'avant, et le bouton Avancer le
rouvre. Un lien vers un élément qui n'existe pas, ou que vous ne pouvez pas lire, indique que l'élément est
introuvable.

## Recherche

Le champ de recherche de la barre du haut trouve les stories, tâches, features et pages de documentation de
tous les projets que vous pouvez lire : les vôtres et les projets publics, ou tous pour un administrateur.
Appuyez sur `/` hors d'un champ de saisie pour y aller.

- Une référence trouve un élément : `SHOP-12` est la story 12 du projet SHOP, `SHOP-T12` sa tâche 12, `SHOP-F3` sa
  feature 3 et `SHOP-D4` sa page 4.
- Un numéro, `12` ou `#12`, trouve les éléments qui portent ce numéro dans tous vos projets.
- Un autre texte trouve les éléments qui contiennent tous les mots, dans n'importe quel ordre, sans tenir compte
  des majuscules ni des accents, dans le nom ou la description (le titre ou le texte d'une page).
  `page connexion` trouve « Page de connexion ».

Les résultats arrivent dès deux caractères, groupés par type : la référence exacte d'abord, puis les noms qui
commencent par le texte, puis les autres, les plus récents en premier. Un résultat trouvé dans une description
montre les mots autour. Au-dessus des résultats, vous pouvez garder un seul type, ou **Seulement SHOP** pour rester
dans le projet courant. Chaque groupe montre cinq éléments, et **Plus de stories** (ou de tâches, de features, de
pages) en montre cinq de plus. Une recherche qui dure plus de cinq secondes est arrêtée : ajoutez des mots, ou
gardez **Seulement SHOP**.

Les flèches du clavier entrent dans les résultats et Entrée en ouvre un. Échap ferme la liste, un second Échap
vide le champ. Une story s'ouvre dans le backlog, une feature dans Features, une page dans la
[documentation](/fr/user-guide/docs/) du projet. Une tâche s'ouvre sur le tableau des tâches ou le tableau
Kanban, ou dans l'onglet Tâches de sa story quand celle-ci n'est dans aucun sprint.

## Documentation

L'onglet **Documentation** d'une story, d'une tâche ou d'une feature liste les
[pages de documentation](/fr/user-guide/docs/) qui la citent. Une page cite un élément quand son texte contient
sa référence, comme `SHOP-12`, `SHOP-T7` ou `SHOP-F3`. Une référence dans un bloc de code ou du code en ligne ne
compte pas.

Chaque entrée donne le titre de la page, sa référence, et qui l'a modifiée en dernier et quand. Les pages
d'autres projets que vous pouvez lire figurent aussi, marquées de leur projet, par exemple « Dans le projet
OPS ». Sans page qui le cite, l'onglet donne la référence à écrire et un lien vers la documentation du projet.

## Tags

Les stories, les tâches et les features portent jusqu'à 20 tags, modifiés dans l'onglet **Détails**. Le champ **Tags**
ouvre le catalogue : cochez les tags à ajouter, décochez ceux à retirer. Vous pouvez aussi taper pour filtrer
la liste et appuyer sur Entrée pour ajouter le tag qui correspond ; quand plusieurs correspondent encore, Entrée
n'en ajoute aucun. Changer les tags d'un élément demande le droit de le modifier.

![Champ Tags d'une story ouvert sur le catalogue, avec deux tags cochés](../../../../assets/screenshots/fr/light/tag-picker.png)

Les tags viennent d'un catalogue fermé : les tags globaux, gérés par les administrateurs, et les tags du
projet, gérés par le Product Owner et le Scrum Master (voir [Tags](/fr/user-guide/tags/)). Un nom hors du
catalogue ne peut pas être ajouté. Quand rien ne correspond, la liste le dit et renvoie le Product Owner et le
Scrum Master vers les tags du projet.

Un tag garde la couleur du catalogue partout : dans le champ, sur les cartes de tous les tableaux et dans les
résultats de recherche. Sur une carte, les tags qui tiennent s'affichent sur une ligne sous la feature, et
« +n » remplace les autres ; survolez-le, ou atteignez la carte au clavier, pour les lire.

![Carte de story avec sa feature sur une ligne et ses tags sur la ligne du dessous, « +1 » pour le tag qui ne tient pas](../../../../assets/screenshots/fr/light/note-tags.png)

Renommer un tag ou changer sa couleur le change sur tous les éléments qui le portent. Un tag archivé reste sur
ses éléments, barré dans le champ, mais ne peut plus être ajouté. Supprimer un tag le retire de tous les
éléments.

Dans le backlog, avec plusieurs stories sélectionnées, **Ajouter le tag** ajoute un tag à chacune.

## Historique

L'onglet **Historique** liste ce qui est arrivé à l'élément, du plus récent au plus ancien : sa création, chaque
champ modifié avec l'ancienne et la nouvelle valeur, les changements d'état et les commentaires, chacun avec
son auteur et sa date. Un changement d'état dû à un sprint, à une release ou à un événement de forge en donne la
cause, par exemple « Sprint 3 démarré » ou « Automatique : revue fusionnée, acme/payments #12 » (voir
[transitions automatiques](/fr/user-guide/repositories/#transitions-automatiques)).
