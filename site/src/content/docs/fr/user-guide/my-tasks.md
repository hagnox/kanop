---
title: Mes tâches
description: Les tâches dont vous êtes responsable dans tous vos projets, et vos tâches du sprint classées pour la mêlée quotidienne.
---

**Mes tâches**, première entrée du menu sous votre avatar, liste les tâches dont vous êtes responsable dans tous vos
projets. Ouvrez-la pour voir ce qui vous attend avant la mêlée quotidienne ou à votre retour. La page a deux
onglets.

## Tâches ouvertes

Cet onglet liste vos tâches à faire ou en cours, regroupées par projet. Dans un projet Scrum, ce sont les tâches
des sprints non terminés, le sprint en cours comme les sprints planifiés. Dans un projet Kanban, ce sont toutes
vos tâches non terminées. Les tâches en cours viennent en premier.

Chaque ligne montre le numéro de la tâche, son nom, son état, un cadenas si elle est bloquée, et son temps restant.
Le nom ouvre la tâche sur son tableau, le nom du projet ouvre le projet. Un projet archivé porte la mention **Archivé**.

![Mes tâches : quatre tâches du projet Boutique en ligne et une du projet Application mobile](../../../../assets/screenshots/fr/light/my-tasks.png)

## Mêlée quotidienne

Choisissez un projet Scrum : l'onglet liste vos tâches de son sprint en cours dans l'ordre où vous en parlez en
mêlée quotidienne, soit en cours, bloquées, terminées, puis à faire. **Terminées depuis** règle jusqu'où remontent
les tâches terminées : 1, 2, 3 ou 7 jours.

L'onglet s'ouvre sur le dernier projet où vous avez travaillé, sinon sur le premier où vous avez des tâches. Les
projets Kanban et les projets archivés ne sont pas proposés, et un projet sans sprint en cours le signale.

![Onglet Mêlée quotidienne du projet Boutique en ligne, avec une tâche dans chaque partie](../../../../assets/screenshots/fr/light/my-tasks-daily.png)

Les mêmes listes sont dans l'API REST, `GET /api/v1/me/tasks` et `GET /api/v1/projects/{id}/daily-tasks?days=1`
(`days` de 1 à 30), dans les outils MCP `list_my_tasks` et `get_my_daily_tasks`, et dans la CLI avec
`kanop my-task list` et `kanop my-daily-task get`.
