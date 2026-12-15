---
title: Modèles de story
description: Des modèles qui portent des valeurs par défaut de story et une liste de tâches, et créent les tâches d'une story en un clic.
---

Si chaque défaut exige les mêmes tâches, ajoutez « Reproduire », « Corriger » et « Ajouter un test de
non-régression » à un modèle de story. Le modèle conserve les tâches dans l'ordre, ainsi que le type,
la description et la couleur de la story. Vous pouvez ensuite générer ces tâches sur d'autres stories
du même projet Scrum ou Kanban.

## Modifier les modèles

Les modèles sont dans **Paramètres du projet → Modèles**. Le Product Owner et le Scrum Master les créent, les
modifient et les suppriment ; les autres membres peuvent les lire et déplier leurs tâches.

**Nouveau modèle** ouvre le formulaire :

- **Nom** : 100 caractères au plus, unique dans le projet sans tenir compte des majuscules.
- **Type de story**, **Description de la story** et **Couleur des stories** : facultatifs, donnés aux stories
  créées à partir du modèle. Une couleur choisie dans le formulaire de la story l'emporte sur celle du modèle.
- **Tâches**, 50 au plus : un nom, et au besoin une estimation en heures, une couleur qui remplit les cartes de la
  tâche et une description. Quand le projet a des [dépôts liés](/fr/user-guide/repositories/), une tâche peut
  aussi désigner le dépôt où **Créer les branches** place la branche de la story.

Réordonnez les tâches en les glissant ou avec leurs boutons monter et descendre. Supprimer un modèle garde les
stories créées à partir de lui et leurs tâches.

## Créer une story à partir d'un modèle

Quand le projet a des modèles, la fenêtre **Nouvelle story** a un champ **Modèle de story**. En choisir un fixe le
type de la story, remplit la description si elle est vide et liste les tâches à venir. La story est créée avec ces
tâches et garde la trace de son modèle. Une partie prenante ne peut pas créer de tâches : sa story arrive sans
elles.

## Générer les tâches d'une story

L'onglet **Tâches** d'une story a un champ **Modèle de story** et un bouton **Générer les tâches**. Le champ part
du modèle qui a servi à créer la story. **Générer les tâches...**, dans le menu de la story, ouvre le même onglet.

Kanop crée les tâches dans l'ordre du modèle. Il ignore les tâches dont le nom existe déjà sur la story,
même si les majuscules ou les espaces en début et en fin de nom diffèrent : générer deux fois n'ajoute donc rien. Un message indique le résultat,
par exemple « 4 tâches créées, 1 ignorée ».

Toute personne qui peut créer des tâches sur la story peut les générer : le Product Owner, le Scrum Master et
les membres de l'équipe. Dans un projet Scrum, les tâches d'une story planifiée rejoignent son sprint ; dans un
projet Kanban, elles appartiennent à la story seulement.

Les tags, les acteurs et les modèles de story se gèrent aussi par l'[API REST](/fr/api/rest/), les
[outils MCP](/fr/api/mcp/#outils) et la [ligne de commande](/fr/api/cli/).
