---
title: Planification
description: Releases, sprints, génération de sprints, planification des stories, et activation, clôture et réouverture des sprints.
---

Un projet Scrum planifie ses releases et ses sprints dans l'onglet **Releases** (voir [type de
projet](/fr/user-guide/projects-and-roles/#type-de-projet)). Le Product Owner et le Scrum Master planifient ; les
autres membres suivent. L'onglet montre une release à la fois : à gauche, une colonne avec les stories estimées du
backlog, puis une colonne par sprint de la release. La frise chronologique, en bas, montre toutes les releases avec
leurs sprints et une ligne pour aujourd'hui ; un clic sur une release l'ouvre. Sur téléphone, la page montre une
colonne à la fois : passez de **Sprints** à **Backlog** dans la barre.

![Page de planification : release Checkout 1.0 avec un sprint terminé, un sprint en cours et un sprint en attente](../../../../assets/screenshots/fr/light/planning.png)

## Releases et sprints

Une release a un nom et une période. Elle est En attente, En cours ou Terminé. Une seule release est en cours à la
fois : vous activez une release quand la précédente est terminée, et vous la fermez avec **Clore** quand ses
sprints sont terminés. La première release d'un projet démarre En cours, et activer un sprint d'une release en
attente active aussi la release. **Nouvelle release** se trouve dans le menu « ... » de l'en-tête de la page, ou
devient son bouton principal tant que le projet n'a pas de release.

Un sprint appartient à une release et a une date de début et une date de fin. **Nouveau sprint** est le bouton
principal de l'en-tête. **Générer des sprints**, dans le menu « ... » de l'en-tête, remplit le reste de la release
avec des sprints consécutifs de la durée choisie, de 1 à 60 jours. La [durée des
sprints](/fr/user-guide/projects-and-roles/#préférences) du projet est proposée, 14 jours par défaut.

Les sprints sont numérotés dans tout le projet, quelle que soit leur release : Sprint 7, ou S7 dans l'API et la
ligne de commande. Le numéro d'un sprint supprimé n'est pas réutilisé.

Les graphiques couvrent la période comprise entre le début et la fin du sprint. Une fois le sprint
activé, vous pouvez encore modifier sa date de fin. La date de début est fixe. Après la clôture,
les deux dates sont définitives.

## Planifier les stories

Faites glisser une story estimée de la colonne du backlog vers un sprint. Une story planifiée ou démarrée peut
aussi passer d'un sprint à un autre, sprint en cours compris. Elle se place là où vous la déposez et devient En
cours dans un sprint en cours, Planifiée dans un sprint en attente. Un sprint terminé ne prend aucune story.

Pour planifier plusieurs stories d'un coup, choisissez **Planifier des stories** dans le menu du sprint. La
fenêtre liste les stories estimées du backlog et fait le total des points cochés ; le bouton **Planifier** met les
stories cochées dans le sprint. L'entrée est proposée sur tout sprint qui n'est pas terminé.

Chaque sprint affiche ses points planifiés et sa capacité. Déplanifier une story la renvoie au backlog.
**Décaler au sprint suivant**, dans le menu de la story, place une story planifiée ou démarrée en tête du sprint
suivant.

Le menu du sprint propose deux raccourcis :

- **Planification automatique**, sur un sprint en attente, demande une vélocité planifiée et prend les stories
  estimées du backlog dans l'ordre jusqu'à ce que la suivante la dépasse. Une story dont la dépendance n'est pas
  planifiée est sautée. Le champ part de la vélocité du dernier sprint clos et indique lequel ; une fois les
  stories planifiées, le message dit combien de stories estimées restent dans le backlog. Quand rien n'est
  planifié, il dit pourquoi : le backlog n'a aucune story estimée, ou le sprint est déjà plein à cette vélocité.
- **Déplanifier tout** renvoie en tête du backlog toutes les stories non terminées du sprint. Les stories
  terminées restent.

Le menu de la release, comme le menu « ... » de l'en-tête, propose les mêmes entrées pour toute la release.
**Planification automatique** remplit les sprints en attente dans l'ordre, chacun jusqu'à la vélocité planifiée,
et s'arrête quand il n'en reste plus ; le sprint en cours ne change pas. **Déplanifier tout** vide les sprints en
attente en partant du dernier : leurs stories reviennent en tête du backlog dans l'ordre de la release. Sur un
téléphone, le menu de la release s'ouvre dans une boîte de dialogue.

## Détail d'un sprint ou d'une release

Un clic sur le titre d'un sprint, ou sur le nom de la release en haut de la page, l'ouvre dans le panneau de
détail. Le bouton principal est l'étape suivante : **Activer**, **Clore** ou **Rouvrir**. **Modifier** ouvre le
formulaire, **Graphiques** ouvre les [graphiques](/fr/user-guide/charts/) et **Supprimer** l'efface. **Précédent**
et **Suivant** passent d'un sprint à l'autre de la release, ou d'une release à l'autre.

L'onglet **Détails** montre l'objectif, les dates, la vélocité et la capacité d'un sprint, ou les dates, les
sprints et l'effort d'une release. Les membres du projet y voient aussi les tags Git liés, voir
[tags de release](/fr/user-guide/repositories/#tags-de-release). L'onglet **Notes** contient la vision d'une
release, que le Product Owner et le Scrum Master y modifient, ou la version livrée, la Definition of done et la
rétrospective d'un sprint. **Pièces jointes** contient les fichiers du sprint ou de la release. Quand
l'[app de rétrospective](/fr/user-guide/apps/) est activée, **Tableau de rétrospective** ouvre le tableau du
sprint.

## Activer, clore, rouvrir

Chacune de ces actions demande confirmation et indique où ira le travail non terminé. Un seul sprint du projet
est en cours à la fois.

- **Activer** demande que le sprint précédent de la release soit terminé. Un sprint sans Definition of done
  reprend celle du sprint précédent.
- **Rouvrir** demande que la release soit en cours, qu'aucun autre sprint ne soit en cours et que le sprint
  suivant de la release, s'il existe, soit encore en attente. C'est le moyen de revenir sur un sprint clos trop
  tôt.

Avant d'activer le sprint, créez et estimez ses tâches sur le [tableau des tâches](/fr/user-guide/board/).
Si le total des estimations est nul à l'activation, Kanop prend comme référence du burndown le premier
total de temps restant supérieur à zéro. Les tâches ajoutées ensuite modifient le temps restant sans
déplacer cette référence.

| Action | Effet |
| --- | --- |
| Activer | Le sprint passe en cours et ses stories planifiées deviennent En cours. La somme des estimations des tâches à ce moment sert de référence au burndown. |
| Clore | Les stories non terminées passent en tête du sprint suivant de la release, ou reviennent au backlog à l'état Estimée s'il n'y en a pas ; leurs tâches non terminées les suivent et repartent À faire. Les tâches urgentes non terminées repartent À faire dans le sprint suivant, ou passent à Terminé s'il n'y en a pas. La vélocité du sprint est la somme des points de ses stories terminées. |
| Rouvrir | Le sprint repasse en cours. Sa vélocité est recalculée à sa clôture. |

L'impression des cartes d'un sprint et ses notes de version ont leur propre page :
[Imprimer les cartes](/fr/user-guide/print-cards/) et [Notes de version](/fr/user-guide/release-notes/).
