---
title: Le sprint d'une équipe Scrum
description: Le travail quotidien d'une équipe sur le tableau des tâches, et le burndown avant le daily.
---

Sofia et Daniel sont membres de l'équipe du projet Paiements, dont Julien est le Scrum Master. Le sprint 2,
« Virements SEPA et premiers remboursements », est en cours : la Product Owner et Julien l'ont planifié et activé
dans l'onglet **Releases**, voir [Planification](/fr/user-guide/planning/). Les membres de l'équipe, le Product
Owner et le Scrum Master modifient les tâches ; une partie prenante voit le tableau en lecture seule.

![Tableau des tâches du sprint 2 avec une tâche bloquée, des tâches en cours et des tâches terminées](../../../../assets/screenshots/fr/light/board.png)

## Chaque jour

1. Ouvrez le projet, puis **Tableau des tâches**. Le tableau s'ouvre sur le sprint en cours, avec ses dates, les
   jours restants, l'objectif et le temps restant, par exemple « 24,5 h restantes, 36 h au départ ».
2. Cliquez sur **Prendre** sur une tâche de **À faire**, ou glissez-la dans **En cours**. Une tâche sans
   responsable devient la vôtre, et votre avatar apparaît sur la carte.
3. Tenez à jour le temps restant de vos tâches. Une tâche en cours dont le temps restant tombe à 0 est
   terminée.
4. Quand vous êtes bloqué, choisissez **Bloquer** dans le menu de la tâche. La carte affiche **Bloquée** jusqu'à
   ce que quelqu'un la débloque.

Le travail qui ne relève d'aucune story, comme un correctif en production, va dans la ligne **Tâches urgentes**.
Celui qui revient à chaque sprint va dans la ligne **Tâches récurrentes**.

## Avant le daily

Julien clique sur **Graphiques** dans le tableau. Le graphique **Temps restant** compare les heures restantes à la
ligne idéale, qui descend du temps restant au départ jusqu'à zéro le dernier jour.

![Temps restant du sprint 2 comparé à la ligne idéale](../../../../assets/screenshots/fr/light/sprint-burndown.png)

Un point au-dessus de la ligne idéale veut dire que l'équipe est en retard, ou que des tâches ont été ajoutées
après le démarrage. Les onglets **Tâches** et **Points** montrent le même sprint en tâches et en points terminés.
**Afficher les données** donne les valeurs sous forme de tableau.

## Fin du sprint

Une story est terminée quand sa dernière tâche l'est, ou quand quelqu'un la marque terminée depuis le tableau.
Le dernier jour, le Scrum Master ou la Product Owner ouvre le sprint dans l'onglet **Releases** et clique sur
**Clore**. La confirmation indique où ira le travail non terminé : les stories non terminées, avec leurs tâches
ouvertes, passent en tête du sprint suivant de la release, ou retournent au backlog s'il s'agissait du dernier.
La vélocité du sprint est la somme des points de ses stories terminées. Un sprint clos trop tôt peut être
rouvert tant que le sprint suivant n'a pas démarré.

Détails : [Tableau des tâches](/fr/user-guide/board/), [Graphiques](/fr/user-guide/charts/).
