---
title: Historique des pages
description: "Lister les versions d'une page, en lire une ancienne, en comparer deux et restaurer une version antérieure."
---

Ouvrez **Historique** en haut à droite d'une page pour consulter ses versions précédentes. Toute personne
qui peut lire la page a accès à son historique. La première version date de la création de la page.
Kanop ajoute une version quand vous enregistrez une modification du titre ou du contenu. Par défaut,
Kanop conserve les 100 dernières versions. Une fois la limite atteinte, chaque nouvelle version remplace
la plus ancienne. Un administrateur peut modifier cette limite.

![L'historique d'une page : les versions à gauche, les changements entre deux versions à droite](../../../../../assets/screenshots/fr/light/docs-history.png)

## Lire une ancienne version

La liste de gauche montre les versions de la plus récente à la plus ancienne, avec leur titre, leur auteur et leur
date ; la plus récente porte la mention **Actuelle**. Cliquez sur une version et choisissez **Lire** pour voir son titre et
son corps tels qu'ils étaient. L'adresse garde la version et la vue : vous pouvez envoyer un lien vers elle.

## Comparer deux versions

**Modifications** compare la version choisie avec la précédente, et **Comparée avec** en choisit une autre. La version la
plus ancienne sert toujours de point de départ. Les lignes retirées et ajoutées sont marquées, et un changement de
titre montre l'ancien et le nouveau titre au-dessus du texte. Deux versions qui ne diffèrent que par leurs fins de
ligne affichent **Aucun changement visible**. Une comparaison s'arrête après 5 000 lignes et indique combien de lignes
de plus ne sont pas affichées.

## Restaurer une version

Le Product Owner, le Scrum Master et les membres de l'équipe peuvent revenir à une ancienne version : choisissez-la,
cliquez sur **Restaurer cette version** et confirmez. Son titre et son corps sont enregistrés comme une nouvelle version,
si bien que rien ne se perd : restaurer la version 2 d'une page en version 5 crée la version 6, et les versions 3 à 5
restent. Restaurer une version identique à la version actuelle ne change rien.

Si quelqu'un enregistre la page pendant que vous restaurez, la restauration est refusée et la liste montre sa
version : choisissez de nouveau. Les parties prenantes et les lecteurs d'un projet public n'ont pas le bouton
**Restaurer**, et un projet archivé est en lecture seule.

## API, MCP et CLI

| Action | REST | Outil MCP | CLI |
| --- | --- | --- | --- |
| Lister les versions | `GET /api/v1/projects/{id}/docs/pages/{pageId}/versions` | `list_doc_page_versions` | `kanop doc-page-version list` |
| Lire une version | `GET .../docs/pages/{pageId}/versions/{n}` | `get_doc_page_version` | `kanop doc-page-version get` |
| Comparer deux versions | `GET .../docs/pages/{pageId}/diff?from=1&to=3` | `compare_doc_page_versions` | `kanop doc-page-version compare` |
| Restaurer une version | `POST .../docs/pages/{pageId}/versions/{n}/restore` avec `{"baseVersion": 5}` | `restore_doc_page_version` | `kanop doc-page-version restore` |

`baseVersion` est la version actuelle de la page : si la page a été enregistrée entre-temps, le serveur répond 409
et n'écrit rien. Voir [API REST](/fr/api/rest/), [Serveur MCP](/fr/api/mcp/) et [CLI](/fr/api/cli/).
