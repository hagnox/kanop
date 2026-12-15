---
title: Pages de documentation
description: "Tenir la documentation d'un projet sous forme d'arbre de pages Markdown, à côté de son backlog."
---

L'onglet **Docs** d'un projet, Scrum ou Kanban, rassemble les pages que l'équipe veut garder à côté de son backlog :
spécifications, décisions, guides. Une page a un titre, un corps en Markdown et une référence comme `PAY-D4`. Elle
peut avoir des sous-pages, sur autant de niveaux que nécessaire.

![Onglet Docs : l'arbre des pages à gauche, la page ouverte et ses sections à droite](../../../../../assets/screenshots/fr/light/docs.png)

L'onglet s'ouvre sur la première page de l'arbre. Une documentation qui n'appartient à aucun projet, comme un manuel
commun à plusieurs équipes, a sa place dans un [espace de documentation](/fr/user-guide/docs/spaces/).

## Se repérer dans l'arbre

L'arbre, à gauche, liste les pages de premier niveau. La flèche devant une page affiche ou masque ses sous-pages, et
Kanop retient ce que vous avez déplié, par projet, dans ce navigateur. Sur un écran étroit, le bouton **Pages** fait
revenir l'arbre dans un panneau latéral.

Une page d'au moins deux sections liste ses titres `##` et `###` sous **Sur cette page**, à droite, et signale celui que
vous lisez. Un clic sur un titre y fait défiler la page et ajoute son ancre à l'adresse, par exemple
`.../docs/12#install` : envoyée à quelqu'un, cette adresse ouvre la même section. Sur un écran étroit, la liste
s'ouvre avec le bouton **Sur cette page**.

Pour atteindre une page depuis n'importe où, tapez sa référence (`PAY-D4`) ou des mots de son titre ou de son texte
dans le [champ de recherche](/fr/user-guide/details/#recherche) de la barre du haut. La recherche couvre tous les
projets que vous pouvez lire.

## Qui peut écrire

Le Product Owner, le Scrum Master et les membres de l'équipe créent, modifient, déplacent et suppriment les pages.
Les parties prenantes et les lecteurs d'un projet public les lisent seulement. Dans un projet archivé, les pages sont
en lecture seule, sauf pour les administrateurs.

## Créer, renommer, déplacer et supprimer

| Action | Comment |
| --- | --- |
| Nouvelle page de premier niveau | **Nouvelle page**, en haut à droite ; **Créer la première page** dans un projet sans pages |
| Nouvelle sous-page | **Nouvelle sous-page** dans le menu de la page (les trois points sur sa ligne) |
| Renommer | **Renommer** dans le menu de la page. Le nouveau titre est enregistré comme une nouvelle version de la page. |
| Déplacer | Glissez la page dans l'arbre, ou **Déplacer vers...** dans son menu |
| Supprimer | **Supprimer** dans le menu de la page, puis confirmez |

Pendant que vous glissez une page, un trait au-dessus ou au-dessous d'une ligne la place avant ou après cette page,
et une ligne en surbrillance la range dedans, en dernière sous-page. Une page ne peut pas aller dans l'une de ses
propres sous-pages. **Déplacer vers...** fait la même chose au clavier : choisissez la **Page parente**, ou **Premier niveau**,
puis la **Position**.

Supprimer une page supprime aussi ses sous-pages, avec leur historique, leurs commentaires et leurs pièces jointes.
La confirmation indique combien de sous-pages partent avec elle. Il n'y a pas de corbeille : une page supprimée ne
se restaure pas.

Un projet contient au plus 2 000 pages, un nombre que l'administrateur peut changer. Une fois ce nombre atteint,
**Nouvelle page** le signale ; supprimez les pages devenues inutiles pour faire de la place.

L'arbre suit les changements des autres membres sans rechargement, voir
[Mises à jour en direct](/fr/user-guide/live-updates/).

## API, MCP et CLI

Les scripts et les clients MCP travaillent sur les pages avec les mêmes droits que dans le navigateur :

| Action | REST | Outil MCP | CLI |
| --- | --- | --- | --- |
| Lister les pages | `GET /api/v1/projects/{id}/docs/pages` | `list_doc_pages` | `kanop doc-page list` |
| Créer | `POST .../docs/pages` | `create_doc_page` | `kanop doc-page create` |
| Renommer ou modifier | `PUT .../docs/pages/{pageId}` | `update_doc_page` | `kanop doc-page update` |
| Déplacer | `POST .../docs/pages/{pageId}/move` | `move_doc_page` | `kanop doc-page move` |
| Supprimer | `DELETE .../docs/pages/{pageId}` | `delete_doc_page` | `kanop doc-page delete` |

Voir [API REST](/fr/api/rest/), [Serveur MCP](/fr/api/mcp/) et [CLI](/fr/api/cli/).
