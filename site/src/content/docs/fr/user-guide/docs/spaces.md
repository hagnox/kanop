---
title: Espaces de documentation
description: "Ranger une documentation qui n'appartient à aucun projet, comme un manuel ou des décisions communes, dans un espace qui a ses propres membres."
---

Un espace de documentation contient des pages qui n'appartiennent à aucun projet : un manuel d'ingénierie, des
guides d'accueil, des décisions communes à plusieurs équipes. Ses pages fonctionnent comme celles de l'onglet **Docs**
d'un projet, avec le même arbre, le même éditeur, les sections, l'historique, les pièces jointes et les
commentaires. **Espaces**, dans la barre du haut, liste les espaces dont vous êtes membre ; un administrateur
voit tous les espaces.

![Espaces : les espaces dont vous êtes membre, avec votre rôle dans chacun](../../../../../assets/screenshots/fr/light/spaces.png)

## Créer un espace

Les administrateurs créent les espaces avec **Nouvel espace**. Un espace a une **Clé** et un **Nom**. La clé fonctionne comme
celle d'un projet : au plus 10 lettres et chiffres, dont au moins une lettre, mis en majuscules pendant la saisie.
Elle commence les références de ses pages, par exemple `MANUEL-D4`. Un espace et un projet ne peuvent pas avoir la
même clé, et la clé ne se change plus ensuite.

L'administrateur qui crée l'espace en devient le premier gestionnaire et y ajoute les autres membres.

## Membres et rôles

Chaque espace a ses propres membres, en dehors de tout projet et de toute équipe. **Membres**, dans l'espace, ouvre la
liste.

| Rôle | Peut |
| --- | --- |
| Lecteur | lire les pages et les commenter |
| Rédacteur | aussi créer, modifier, déplacer et supprimer des pages |
| Gestionnaire | aussi ajouter et retirer des membres, changer leur rôle, renommer et supprimer l'espace |

Les administrateurs gèrent tous les espaces, qu'ils en soient membres ou non. Un espace garde toujours un
gestionnaire : donnez le rôle Gestionnaire à un autre membre avant de retirer le dernier ou de changer son rôle.

![Membres d'un espace : le rôle de chacun et le champ pour ajouter un utilisateur](../../../../../assets/screenshots/fr/light/space-members.png)

## Pages d'un espace

Ouvrir un espace ouvre sa première page. L'arbre, l'éditeur et les autres outils des pages sont décrits dans
[Pages de documentation](/fr/user-guide/docs/) et les pages qui suivent.

![Une page d'un espace, son arbre à gauche](../../../../../assets/screenshots/fr/light/space-docs.png)

Un espace n'a pas de backlog. Ses pages renvoient à d'autres pages par leur référence, dans l'espace, dans un autre
espace ou dans un projet que vous pouvez lire, et une page de projet cite une page d'espace de la même façon. Les
[diagrammes](/fr/user-guide/docs/drawio/) et les [liens vers le code](/fr/user-guide/docs/code-links/) ne sont pas
proposés dans un espace.

Les gestionnaires trouvent **Renommer** et **Supprimer l'espace** dans le menu à côté de **Membres**. Supprimer un espace
supprime toutes ses pages, avec leur historique, leurs pièces jointes et leurs commentaires.

## API, MCP et CLI

| Action | REST | Outil MCP | CLI |
| --- | --- | --- | --- |
| Lister les espaces | `GET /api/v1/doc-spaces` | `list_doc_spaces` | `kanop doc-space list` |
| Créer | `POST /api/v1/doc-spaces` | `create_doc_space` | `kanop doc-space create` |
| Renommer | `PUT /api/v1/doc-spaces/{id}` | `update_doc_space` | `kanop doc-space update` |
| Supprimer | `DELETE /api/v1/doc-spaces/{id}` | `delete_doc_space` | `kanop doc-space delete` |
| Membres | `GET /api/v1/doc-spaces/{id}/members`, `PUT` et `DELETE` sur `/members/{userId}` | `list_doc_space_members`, `set_doc_space_member`, `remove_doc_space_member` | `kanop doc-space-member list\|set\|remove` |

Les outils des pages prennent un espace à la place d'un projet : `spaceId` pour les outils MCP, `--space` avec la
clé ou l'id pour la CLI, et en REST les chemins des pages de projet sans `/docs`, sous `/api/v1/doc-spaces/{id}`.
Un jeton limité à certains projets ne voit aucun espace. Voir [API REST](/fr/api/rest/), [Serveur MCP](/fr/api/mcp/)
et [CLI](/fr/api/cli/).
