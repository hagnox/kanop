---
title: Planifier une release
description: Une Product Owner transforme les suggestions en backlog classé et estimé, puis planifie une release.
---

Claire est la Product Owner de Paiements : c'est elle qui tient le backlog. Julien, le Scrum Master, et l'équipe
estiment les stories. Claire et Julien planifient la release ensemble.

## Trier le bac à sable

Tout membre du projet peut proposer une story, qui arrive dans la vue **Bac à sable** de l'onglet **Backlog**.
Claire ouvre chaque proposition et choisit **Accepter** dans son menu pour la faire entrer dans le backlog, ou la
laisse dans le bac à sable. Hannah, partie prenante, a
proposé « Apple Pay et Google Pay » et « Export des remboursements en compta ».

## Classer et estimer

Dans la vue **Backlog**, Claire glisse les stories dans l'ordre de priorité ; au clavier, **Monter** et
**Descendre** font la même chose. Les features regroupent les stories sous un objectif plus large et leur donnent leur couleur
dans toutes les listes.

![Backlog de Paiements, classé, avec les couleurs des features](../../../../assets/screenshots/fr/light/backlog.png)

L'équipe estime en points les stories acceptées, sur l'échelle de planning poker du projet (Fibonacci ou
entiers) : ouvrez une story et choisissez une valeur dans son champ **Effort**, ou lancez un tour avec
l'[app de planning poker](/fr/user-guide/apps/#planning-poker). La story passe Estimée. Seules les stories
estimées peuvent être planifiées.

## Planifier la release

1. Dans l'onglet **Releases**, créez la release avec **Nouvelle release** et donnez-lui ses dates, ici
   « Checkout 1.0 ».
2. Créez le premier sprint avec **Nouveau sprint**, ou cliquez sur **Générer des sprints** pour remplir la release de
   sprints consécutifs de la durée de sprint du projet, 14 jours sauf réglage contraire (1 à 60 jours).
3. Glissez les stories estimées du backlog dans chaque sprint. Chaque sprint affiche ses points planifiés et
   sa capacité.
4. Quand l'équipe démarre, cliquez sur le titre du premier sprint, puis sur **Activer**. Ses stories planifiées
   passent En cours, et l'équipe prend le relais sur le [tableau des tâches](/fr/user-guide/board/).

![Planification de Checkout 1.0 avec un sprint terminé, un sprint en cours et un sprint en attente](../../../../assets/screenshots/fr/light/planning.png)

## Faire le point après chaque sprint

Le bouton **Graphiques** de la release ouvre quatre onglets : **Burnup**, **Vélocité / capacité**,
**Flux cumulé** et **Parking lot**. Burnup compare le périmètre de la release aux points terminés, sprint après
sprint. Quand la ligne du périmètre monte, des stories ont été ajoutées à la release.

![Burnup de la release Checkout 1.0](../../../../assets/screenshots/fr/light/release-burnup.png)

Vélocité / capacité compare, pour chaque sprint, les points planifiés à son démarrage et les points terminés
à sa clôture. Le sprint en cours montre où il en est.

![Vélocité des sprints de Checkout 1.0](../../../../assets/screenshots/fr/light/velocity.png)

Le sprint 1 s'est clôturé à 16 points et le sprint 2 en compte 18. Claire garde les dernières stories du sprint 2
prêtes à retourner au backlog si l'équipe prend du retard.

Flux cumulé montre combien de stories du projet sont dans chaque état au fil des sprints, et Parking lot où en
est chaque feature. Voir [Graphiques](/fr/user-guide/charts/#graphiques-de-la-release).

Un script ou un assistant lit les mêmes chiffres avec `GET /api/v1/projects/{id}/releases/{releaseId}/report`
ou avec l'outil MCP `get_release_report`.
