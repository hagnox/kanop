---
title: Images et pièces jointes
description: "Ajouter des images à une page, les afficher dans son corps, et les limites de type et de taille."
---

Une page garde ses propres fichiers dans la section **Pièces jointes**, sous son corps : des images PNG et JPEG, et les
[diagrammes draw.io](/fr/user-guide/docs/drawio/) dessinés depuis l'éditeur. Chaque fichier apparaît avec son nom,
sa taille et sa dernière modification. Les ajouts et suppressions des autres membres s'affichent sans rechargement.

![Les pièces jointes d'une page sous son corps, avec une image affichée dans la page](../../../../../assets/screenshots/fr/light/docs-attachments.png)

## Ajouter une image

Le Product Owner, le Scrum Master et les membres de l'équipe ajoutent des images : déposez un fichier sur le champ de
la section **Pièces jointes**, ou cliquez dessus pour en choisir un. Le fichier est envoyé aussitôt. Les parties
prenantes et les lecteurs d'un projet public voient et ouvrent les fichiers, et un projet archivé est en lecture
seule.

| Limite | Valeur |
| --- | --- |
| Type | PNG ou JPEG, lu dans le fichier lui-même et non dans son nom |
| Poids d'un fichier | 4 Mo |
| Taille d'une image | 4096 pixels de côté au plus ; au-delà de 2048 pixels, l'image est réduite à 2048 sur son plus grand côté |
| Fichiers par page | 200 |
| Par projet | 500 Mo, partagés avec les [pièces jointes](/fr/user-guide/attachments/) des stories, tâches, features, releases et sprints |
| Par [espace](/fr/user-guide/docs/spaces/) | 500 Mo, propres à l'espace |
| Par utilisateur | 1 Go pour les fichiers que vous avez ajoutés, tous projets et espaces confondus |

Kanop réenregistre chaque image sans ses métadonnées, comme l'appareil, le lieu et la date. Un fichier refusé est
nommé sous le champ, avec la raison.

## Afficher une image dans la page

Pendant la modification de la page, **Insérer** sur une pièce jointe écrit `![nom](attachment:12)` au curseur, et
l'aperçu affiche l'image. Le texte entre crochets est celui que lisent les lecteurs d'écran et qui s'affiche quand
l'image manque : remplacez-le par ce que montre l'image, puis enregistrez la page. **Ouvrir**, sur chaque ligne, ouvre le
fichier dans un nouvel onglet.

Une page n'affiche que ses propres pièces jointes. Une image d'un autre site n'est jamais chargée, car ce site
saurait alors qui lit la page : un cadre en pointillés avec son texte alternatif la remplace.

## Supprimer une pièce jointe

**Supprimer** demande confirmation, puis retire le fichier définitivement. Là où la page l'affichait, un cadre en
pointillés « Image indisponible » reste : retirez aussi le Markdown du corps. Supprimer une page supprime ses pièces
jointes.

## API, MCP et CLI

| Action | REST | Outil MCP | CLI |
| --- | --- | --- | --- |
| Lister les pièces jointes | `GET /api/v1/projects/{id}/docs/pages/{pageId}/attachments` | `list_doc_attachments` | `kanop doc-attachment list` |
| En lire une | `GET .../docs/attachments/{attachmentId}/content` | `get_doc_attachment` | `kanop doc-attachment get` |
| Ajouter un fichier | `POST .../docs/pages/{pageId}/attachments`, multipart `file` et `kind=IMAGE` | `add_doc_attachment` | `kanop doc-attachment add` |
| Remplacer le contenu | `PUT .../docs/attachments/{attachmentId}/content`, multipart `file` | `replace_doc_attachment` | `kanop doc-attachment replace` |
| Supprimer | `DELETE .../docs/attachments/{attachmentId}` | `delete_doc_attachment` | `kanop doc-attachment delete` |

Par MCP et par la CLI, le contenu circule en base64. Voir [API REST](/fr/api/rest/), [Serveur MCP](/fr/api/mcp/) et
[CLI](/fr/api/cli/).
