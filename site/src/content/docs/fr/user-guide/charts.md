---
title: Graphiques
description: Burndown et burnup du sprint, burnup, vélocité et parking lot de la release, vélocité du projet, débit et temps de cycle Kanban.
---

Pour suivre l'avancement d'une release ou d'un sprint Scrum, ouvrez son panneau de détail dans l'onglet
**Releases**. Sur le tableau des tâches, le bouton des graphiques donne accès aux graphiques du sprint
affiché. L'onglet **Rapports** présente les résultats de l'ensemble du projet. En Kanban, il montre
la progression des stories entre les colonnes du tableau.

Chaque graphique a un bouton **Afficher les données** qui liste ses valeurs dans un tableau, sauf le parking lot,
qui écrit ses chiffres à côté de chaque barre.

## Graphiques du sprint

- **Temps restant** : les heures restantes chaque jour face à la ligne idéale qui descend jusqu'à zéro
  le dernier jour. Son point de départ correspond au total des estimations à l'activation du sprint ou,
  si ce total est nul, au premier relevé positif du temps restant.
- **Tâches** : le nombre total de tâches et de tâches terminées, jour après jour.
- **Points** : le total des points et les points terminés des stories planifiées dans le sprint.

Les graphiques démarrent avec le sprint. Kanop enregistre les valeurs du jour à chaque changement dans le sprint ;
un jour sans activité reprend les valeurs de la veille.

![Graphique du temps restant du sprint : ligne idéale depuis la référence de 36 h et temps restant du jour](../../../../assets/screenshots/fr/light/sprint-burndown.png)

## Graphiques de la release

- **Burnup** : le périmètre de la release en points face aux points terminés, sprint après sprint.
- **Vélocité / capacité** : pour chaque sprint, sa capacité (les points planifiés à son démarrage) face à sa
  vélocité (les points terminés à sa clôture).
- **Parking lot** : une barre par feature, à sa couleur, remplie de la part de ses stories terminées. Seules
  comptent les stories planifiées dans un sprint de la release, et une feature qui n'en a aucune n'apparaît pas.
  Les features les moins avancées viennent d'abord.
- **Flux cumulé** : le nombre de stories dans chaque état, empilées avec les terminées en bas. Le graphique a un
  point au démarrage du premier sprint de la release, un à chaque clôture de sprint, et un pour le sprint en
  cours, qui suit le tableau en direct.

Le flux cumulé compte toutes les stories du projet, pas seulement celles de la release. Les sprints clos avant
que Kanop enregistre ce graphique n'ont pas de point : dans une release ancienne, il commence au premier sprint
démarré depuis.

![Burnup de la release : périmètre de la release face aux points terminés par sprint](../../../../assets/screenshots/fr/light/release-burnup.png)

![Graphique de vélocité : capacité et vélocité du sprint 1, capacité et vélocité actuelle du sprint 2](../../../../assets/screenshots/fr/light/velocity.png)

![Parking lot de la release : une barre par feature, à sa couleur, avec la part de ses stories terminées](../../../../assets/screenshots/fr/light/parking-lot.png)

![Flux cumulé : stories du projet dans chaque état au départ, à la clôture du sprint 1 et pour le sprint 2 en cours](../../../../assets/screenshots/fr/light/cumulative-flow.png)

## Graphiques du projet

L'onglet **Rapports** d'un projet Scrum couvre toutes les releases :

- **Vélocité / capacité** : la capacité face à la vélocité de chaque sprint clos, release après release, chacun avec
  le nom de sa release. Une barre apparaît à la clôture d'un sprint.
- **Parking lot** : les barres du graphique de la release, en comptant toutes les stories de chaque feature, quels
  que soient leur état ou leur release. Une feature à 100 % a toutes ses stories terminées.
- **Flux cumulé** : le graphique de la release, avec les points de toutes les releases à la suite.

![Vélocité du projet : capacité et vélocité de chaque sprint clos](../../../../assets/screenshots/fr/light/project-velocity.png)

## Indicateurs Kanban

L'onglet **Rapports** d'un [projet Kanban](/fr/user-guide/kanban/) mesure les stories terminées semaine par
semaine, du lundi au dimanche :

- **Débit** : le nombre de stories terminées chaque semaine.
- **Temps de cycle** : pour chaque story, le nombre de jours entre son premier passage en cours et sa fin. Le
  graphique montre la médiane et le 85e centile de chaque semaine : la moitié des stories ont pris la médiane ou
  moins, 85 % ont pris le 85e centile ou moins. Ce sont des durées réellement observées, pas des moyennes.

Au-dessus des graphiques, le débit, la médiane et le 85e centile sont donnés pour toute la période. Le tableau en dessous liste les
stories terminées avec leurs dates ; une clé ouvre la story dans le backlog.

![Débit Kanban : stories terminées par semaine sur les 12 dernières semaines](../../../../assets/screenshots/fr/light/kanban-throughput.png)

![Temps de cycle Kanban : médiane et 85e centile par semaine](../../../../assets/screenshots/fr/light/kanban-cycle-time.png)

Le champ **Période** fixe le premier et le dernier jour, sur un an au plus, avec des raccourcis pour les 4, 12, 26
et 52 dernières semaines. Il montre les 12 dernières semaines par défaut. La période est dans l'adresse de la
page : un lien ou un rechargement montre les mêmes semaines.

Les chiffres viennent de l'historique de chaque story :

- Une story compte si elle est terminée aujourd'hui, dans la semaine de son dernier passage à terminé. Une story
  rouverte puis terminée de nouveau compte une fois, à la fin.
- Une story passée directement de À faire à Terminé compte dans le débit mais n'a pas de temps de cycle.
- Les colonnes de la catégorie En cours, comme une colonne Test, font partie du cycle.
- Les jours suivent le **Fuseau horaire** des [préférences](/fr/user-guide/projects-and-roles/#préférences) du projet ;
  à défaut, celui des rapports du serveur (`KANOP_REPORTS_TIME_ZONE`).

Les mêmes données sont disponibles en JSON par l'API REST et le serveur MCP, voir les
[exemples d'intégration](/fr/integrations/rest-recipes/).
