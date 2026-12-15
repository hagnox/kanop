---
title: Tags
description: Le catalogue de tags d'un projet et de l'instance, leurs couleurs, et ce que font l'archivage et la suppression d'un tag.
---

Les stories, tâches et features prennent leurs tags dans un catalogue en deux parties : les tags globaux, que tous
les projets peuvent utiliser et que les administrateurs gèrent, et les tags propres à chaque projet, que son Product
Owner et son Scrum Master gèrent. Pour ajouter des tags à un élément, voir
[Panneau de détail](/fr/user-guide/details/#tags).

## Tags du projet

Les tags du projet se trouvent dans **Paramètres du projet → Tags**. Seuls le Product Owner et le Scrum Master
voient cette section. Les tags globaux sont listés sous ceux du projet, sans boutons : le projet les utilise mais ne
peut pas les modifier.

![Section Tags des paramètres du projet : quatre tags de projet, dont un archivé, et deux tags globaux en dessous](../../../../assets/screenshots/fr/light/tags.png)

**Nouveau tag** demande un nom, l'une des douze couleurs de la palette et, au besoin, une description. Le nom doit
être unique dans le projet et ne peut pas reprendre celui d'un tag global, sans tenir compte des majuscules.

Le bouton crayon modifie un tag. Le renommer ou changer sa couleur le change partout d'un coup. Le formulaire a
aussi un interrupteur **Archivé** : un tag archivé reste sur les éléments qui le portent, barré dans la liste, mais
n'est plus proposé quand vous ajoutez des tags. Désactivez l'interrupteur pour le proposer de nouveau.

## Supprimer un tag

Le bouton corbeille supprime un tag après une confirmation, qui indique le nombre de stories, de tâches et de
features qui le portent. La suppression le retire de tous ces éléments et ne peut pas être annulée.

:::tip
Pour ne plus proposer un tag sans toucher aux éléments qui le portent déjà, archivez-le au lieu de le supprimer.
:::

![Confirmation avant de supprimer un tag : 7 stories, 3 tâches et 1 feature le perdront](../../../../assets/screenshots/fr/light/tags-delete.png)

## Tags globaux

Les administrateurs gèrent les tags globaux dans **Paramètres → Instance → Tags**. La page fonctionne comme la
section du projet : création, modification, archivage et suppression, avec la même confirmation. Un tag global ne
peut pas prendre le nom d'un tag qu'un projet a déjà ; le message d'erreur indique combien de projets utilisent ce
nom.

Les tags, les acteurs et les modèles de story se gèrent aussi par l'[API REST](/fr/api/rest/), les
[outils MCP](/fr/api/mcp/#outils) et la [ligne de commande](/fr/api/cli/).
