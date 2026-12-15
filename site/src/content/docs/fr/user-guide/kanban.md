---
title: Tableau Kanban et colonnes
description: Faire avancer les stories hors sprint dans les colonnes Kanban, fixer des limites WIP et personnaliser les colonnes des deux tableaux.
---

Un [projet Kanban](/fr/user-guide/projects-and-roles/#type-de-projet) n'a pas de sprints : ses stories avancent
dans les colonnes de l'onglet **Kanban**, d'Acceptée à Terminée. Une carte montre les mêmes éléments que dans le
backlog, avec sa feature en puce colorée et sur son bord gauche. Un clic sur une story l'ouvre dans le panneau
de détail.

![Onglet Kanban du projet Support client : deux stories à faire, deux en cours et une terminée](../../../../assets/screenshots/fr/light/kanban.png)

**Nouvelle story**, dans l'en-tête de la page, ajoute une story suggérée au bac à sable, comme le menu **Créer**. Elle
arrive sur le tableau une fois acceptée. Les membres de l'équipe, le Product Owner et le Scrum Master déplacent
les stories par glisser-déposer, ou au clavier avec le menu **...** de la carte.

Cliquez sur des avatars, sous le titre, pour ne garder que les stories créées par ces personnes ; celles qui ont quitté le
projet sont dans le menu `+N`, sous **Anciens membres**. Tant qu'un filtre est actif, les nombres des colonnes et les
limites WIP comptent toujours toutes les stories, et les stories ne se déplacent que par leur menu **...** : une
position parmi les cartes affichées ne donnerait pas leur place dans la colonne.

## Ce que fait un déplacement

La catégorie de la colonne d'arrivée décide du nouvel état de la story :

| Catégorie | État de la story après le déplacement |
| --- | --- |
| À faire | Estimée si elle a un effort, Acceptée sinon |
| En cours | En cours, sans sprint |
| Terminé | Terminée ; ses tests d'acceptation passent à Réussi |

Une colonne peut avoir une limite WIP. Son en-tête affiche le nombre de stories et la limite, et prévient
quand elle est atteinte. Un déplacement vers une colonne pleine est refusé ; déplacer une story dans sa propre
colonne reste toujours possible.

L'onglet **Rapports** mesure le flux du tableau : débit et temps de cycle hebdomadaires des stories terminées, voir
[Indicateurs Kanban](/fr/user-guide/charts/#indicateurs-kanban).

## Colonnes des tableaux

Chaque projet a ses propres colonnes pour le tableau des tâches et pour le tableau Kanban. **Paramètres du projet**
montre celles du type de projet : **Colonnes du tableau** dans un projet Scrum, **Colonnes du Kanban** dans un
projet Kanban. Un nouveau projet démarre avec À faire, En cours et Terminé sur les deux tableaux. Le Scrum Master les
modifie ; le propriétaire de l'équipe du projet aussi.

Une colonne a un nom, une catégorie (À faire, En cours ou Terminé) et une **Limite WIP** facultative. La catégorie
fixe l'état des éléments de la colonne. Par exemple, une colonne Test dans la catégorie En cours, placée entre En cours et
Terminé, garde le travail réalisé mais pas encore vérifié : ses tâches comptent comme en cours dans les graphiques.

- Les colonnes sont rangées par catégorie : toutes les colonnes À faire, puis En cours, puis Terminé. Dans une
  catégorie, déplacez-les vers la gauche ou la droite.
- Chaque catégorie garde au moins une colonne, et les noms sont uniques sur un tableau.
- Supprimer une colonne déplace ses éléments dans la première colonne de la même catégorie.

Sur le [tableau des tâches](/fr/user-guide/board/), une tâche déplacée entre deux colonnes de la même catégorie
garde son état.
