---
title: Acteurs
description: Les personnes pour qui les stories d'un projet sont écrites, comment une story les nomme, et le filtre du backlog par acteur.
---

Un acteur représente une personne qui utilise le produit. Dans le projet d'exemple Peetic, les deux acteurs
sont Propriétaire d'animal et Administrateur. En associant les stories à leurs acteurs, vous pouvez filtrer
le backlog pour retrouver, par exemple, toutes les stories qui concernent les propriétaires d'animaux.

## Gérer les acteurs

Les acteurs se trouvent dans **Paramètres du projet → Acteurs**. Tous les membres voient la liste et, pour
chaque acteur, le nombre de stories qui le nomment. Le Product Owner et le Scrum Master les ajoutent, les renomment
et les suppriment.

![Section Acteurs des paramètres du projet : trois acteurs avec leur nombre de stories](../../../../assets/screenshots/fr/light/actors.png)

Le nom d'un acteur est unique dans le projet, sans tenir compte des majuscules : Administrateur et administrateur
sont le même acteur. Renommer un acteur le renomme partout d'un coup, car une story garde un lien vers l'acteur et
non son nom. Avant de supprimer un acteur, Kanop demande confirmation et indique combien de stories le nomment. Ces
stories restent et perdent seulement le lien ; leur description ne change pas.

## Nommer les acteurs d'une story

Le détail d'une story et la fenêtre **Nouvelle story** ont un champ **Acteurs** sous la description. Il ne propose
que les acteurs du projet. Une story nomme au plus 20 acteurs.

Le bouton **Commencer par « En tant que … »**, au-dessus du champ, affiche la liste des acteurs. Choisissez-en un :
Kanop écrit « En tant que Propriétaire d'animal, je veux » dans la description, sur une nouvelle ligne si elle
contient déjà du texte, et ajoute l'acteur au champ. Terminez la phrase, puis enregistrez.

Un membre qui ne peut pas modifier la story voit ses acteurs sans pouvoir les changer.

## Filtrer le backlog par acteur

Quand le projet a des acteurs, la barre du backlog propose un filtre **Acteur**. Il garde les stories qui nomment
l'acteur choisi et se combine avec les autres filtres. Un [filtre enregistré](/fr/user-guide/backlog/) garde aussi
l'acteur.

Dans les paramètres du projet, le nombre de stories d'un acteur est un lien : il ouvre le backlog sur la vue
**Toutes**, filtré sur cet acteur.

Les tags, les acteurs et les modèles de story se gèrent aussi par l'[API REST](/fr/api/rest/), les
[outils MCP](/fr/api/mcp/#outils) et la [ligne de commande](/fr/api/cli/).
