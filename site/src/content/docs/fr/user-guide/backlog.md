---
title: Backlog
description: Proposer, accepter, classer et découper les stories, et suivre leurs tests d'acceptation.
---

L'onglet **Backlog** rassemble les stories du projet. Choisissez une vue dans la barre d'outils : **Bac à sable**
pour les stories suggérées, **Backlog** pour les stories acceptées et estimées, **Terminées** ou **Toutes**. Un
nouveau projet démarre vide : ajoutez ses premières stories avec **Nouvelle story**, voir [Stories](#stories).

Vous pouvez filtrer par clé ou par nom, par feature, par type, par tag ou par [acteur](/fr/user-guide/actors/).
Pour ne garder que les stories créées par certaines personnes, cliquez sur leur avatar ; un second clic retire
le filtre. Les personnes qui ont quitté le projet sont sous **Anciens membres**. Un clic sur un tag d'une carte
filtre aussi sur ce tag.

La vue et les filtres sont dans l'adresse de la page : un rechargement les garde, et l'adresse copiée ouvre le
même backlog filtré pour quelqu'un d'autre. L'affichage, en liste ou en post-its, est gardé pour chaque vue.

Pour garder un jeu de filtres, choisissez **Filtres enregistrés**, puis **Enregistrer les filtres actuels**, et
donnez-lui un nom. Un filtre enregistré n'est qu'à vous. Un Product Owner ou un Scrum Master peut cocher
**Partager avec le projet** : chaque membre le trouve alors sous **Partagés avec le projet** et voit les mêmes
stories. Choisir un filtre enregistré remet ses filtres et affiche son nom sur le bouton ; à côté, vous renommez
ou supprimez votre propre filtre, et un Product Owner ou un Scrum Master peut aussi renommer ou supprimer un
filtre partagé. Supprimer un filtre ne change aucune story. Deux filtres que vous voyez ne peuvent pas porter le
même nom.

![Menu des filtres enregistrés du backlog : un filtre partagé avec le projet et deux filtres privés](../../../../assets/screenshots/fr/light/saved-filters.png)

![Onglet Backlog du projet Paiements : stories classées avec la couleur de leur feature](../../../../assets/screenshots/fr/light/backlog.png)

Le bord gauche d'une carte prend la couleur de sa feature. Les features ont leur propre onglet, voir
[Features](/fr/user-guide/features/). Pour passer d'un onglet à l'autre, voir
[Navigation](/fr/user-guide/projects-and-roles/#navigation).

Une story peut aussi avoir sa propre couleur, choisie dans son champ **Couleur** et retirée avec **Aucune**. Les
équipes s'en servent par convention, par exemple le rose pour les stories techniques. La carte est alors remplie
de cette couleur, comme une carte de feature, avec un texte noir ou blanc pour rester lisible. Sa feature reste
indiquée par sa puce.

![Cartes de story remplies de leur couleur rose, la feature indiquée par sa puce](../../../../assets/screenshots/fr/light/backlog-story-colour.png)

Le champ **Couleur** fonctionne de la même façon pour les features, les stories, les tâches et les modèles de
story : choisissez une pastille de la palette, **Aucune** quand la couleur est facultative, ou **Autre couleur**
pour prendre n'importe quelle couleur ou taper son code, par exemple `#0a7d4f`. Les tags gardent leur propre
palette.

![Champ Couleur d'une story : les pastilles de la palette, Aucune, et le panneau Autre couleur avec sa zone de couleur, son curseur de teinte et son champ de code](../../../../assets/screenshots/fr/light/color-picker.png)

## Stories

Une story est une user story, un défaut ou un élément technique. Elle a un nom, une description, des notes et
jusqu'à 20 tags. Elle peut appartenir à une feature et dépendre d'une autre story.

Tout membre du projet peut proposer une story avec **Nouvelle story** : elle arrive dans le bac à sable. Son
créateur peut encore la modifier tant qu'elle est suggérée, et la supprimer tant qu'elle n'est pas planifiée,
sans être Product Owner. Le Product Owner et le Scrum Master peuvent aussi
[importer les tickets](/fr/user-guide/repositories/#importer-des-tickets) d'un dépôt GitHub, GitLab, Gitea ou
Forgejo lié au projet.

| État | Quand |
| --- | --- |
| Suggérée | à la création |
| Acceptée | le Product Owner l'accepte dans le backlog |
| Estimée | l'équipe lui donne un effort en points |
| Planifiée | elle est placée dans un sprint |
| En cours | son sprint démarre, ou elle entre dans une colonne en cours du [tableau Kanban](/fr/user-guide/kanban/) |
| Terminée | elle est marquée terminée |

Dans le projet d'exemple Peetic, la vue **Bac à sable** contient quatre suggestions, comme « Détecter la position
automatiquement ». La vue **Backlog** contient trois stories estimées, dont le défaut « Redimensionner le profil
casse sa mise en page », et trois stories acceptées qui attendent encore un effort, comme « Recherche
géographique ».

Un clic sur une story l'ouvre dans le panneau de détail, voir
[Panneau de détail, tags et historique](/fr/user-guide/details/).

Dans le panneau de détail, l'effort est enregistré dès que vous le choisissez, et une story acceptée devient
Estimée ; un effort saisi au clavier est enregistré avec Entrée ou en quittant le champ. La gomme à côté efface
l'estimation. Choisir un effort ne touche pas aux autres champs : enregistrez-les avec **Enregistrer**, comme
d'habitude.

## Classer le backlog

Le Product Owner classe le bac à sable et le backlog par glisser-déposer, ou au clavier avec **Monter** et
**Descendre**. Effacez d'abord les filtres : le classement est désactivé tant qu'un filtre est actif.

Une story acceptée se place en bas du backlog. Une story retirée d'un sprint revient en haut.

## Dépendances

Une story peut dépendre d'une autre story du projet, jamais d'elle-même ni d'une story qui dépend d'elle. La
dépendance garde le plan dans l'ordre :

- une story reste après sa dépendance, dans le backlog comme dans un sprint ;
- une story acceptée ne peut pas dépendre d'une story suggérée, et une story ne peut pas être acceptée avant sa
  dépendance ;
- une story n'est planifiée que dans le sprint de sa dépendance ou un sprint suivant, sauf si la dépendance est
  terminée ; la règle vaut aussi quand vous choisissez la dépendance d'une story déjà dans un sprint ;
- une story ne peut pas être déplanifiée tant qu'une story qui dépend d'elle est planifiée dans le même sprint
  ou un sprint suivant ;
- supprimer une story la retire des stories qui en dépendent.

## Menu d'une story

Le menu du panneau de détail propose ce que votre rôle permet selon l'état de la story :

- **Accepter**, **Renvoyer au bac à sable**, **Supprimer**. Une story renvoyée au bac à sable perd son effort.
  Le renvoi est refusé si une story qui en dépend est déjà acceptée. Supprimer une story supprime aussi ses tâches,
  ses tests d'acceptation et ses commentaires, sans retour possible.
- **Transformer en feature** (Product Owner, stories suggérées) : la story devient une feature, qui reprend ses
  textes, sa valeur, ses tags et ses commentaires.
- **Transformer en tâche urgente** (Product Owner, stories suggérées) : la story devient une tâche urgente du
  sprint, avec ses commentaires. Il faut un sprint en cours.
- **Découper** (Product Owner, jusqu'à l'état Estimée) : saisissez de 2 à 10 noms. La story garde le premier,
  les autres deviennent de nouvelles stories placées juste après elle, et l'effort et la valeur sont répartis.
- **Copier** (équipe) : crée une story avec les mêmes champs, tags et tests d'acceptation, au nom de l'originale
  suivi de `_1`, `_2`… Les commentaires et les tâches ne sont pas copiés.

## Agir sur plusieurs stories

Ctrl+clic (Cmd+clic sur macOS) ajoute une story à la sélection ou l'en retire, Maj+clic ajoute une plage. Dès deux
stories sélectionnées, le panneau de détail permet de toutes les accepter, de leur donner une feature, d'ajouter un
tag ou de les supprimer. Seules les actions permises pour toutes les stories sélectionnées sont proposées.

## Tests d'acceptation

Les tests d'acceptation sont dans l'onglet **Tests** d'une story. Un test est À vérifier, Échoué ou Réussi. Vous ne
pouvez le marquer Échoué ou Réussi que pendant que la story est en cours, et terminer la story passe tous ses
tests à Réussi.
