---
title: Pièces jointes
description: Joindre maquettes, captures d'écran et documents aux stories, tâches, features, releases et sprints.
---

Joignez la maquette, la capture d'écran d'un défaut ou la spécification là où l'équipe en a besoin. Les stories,
tâches, features, releases et sprints ont un onglet **Pièces jointes** dans leur
[panneau de détail](/fr/user-guide/details/) ; pour les releases et les sprints, il s'ouvre depuis l'onglet
[**Releases**](/fr/user-guide/planning/). L'onglet indique le nombre de fichiers joints, et les cartes de story et de
tâche affichent un trombone avec le même nombre.

![Onglet Pièces jointes d'une story avec trois fichiers et le champ pour en ajouter un](../../../../assets/screenshots/fr/light/story-attachments.png)

## Joindre et télécharger un fichier

Déposez un fichier sur le champ en haut de l'onglet, ou cliquez sur le champ pour le choisir. Tous les types de
fichiers sont acceptés.

| Limite | Valeur |
| --- | --- |
| Taille d'un fichier | 4 Mo |
| Fichiers par élément | 200 |
| Par projet | 500 Mo, partagés avec les [pièces jointes des pages de documentation](/fr/user-guide/docs/attachments/) |
| Par utilisateur | 1 Go pour les fichiers que vous avez ajoutés, tous projets et espaces confondus |

Cliquez sur le nom d'un fichier ou sur **Télécharger** pour l'enregistrer. Les fichiers sont toujours téléchargés, jamais
ouverts dans le navigateur : un document ne peut donc rien exécuter dans Kanop. **Supprimer** demande confirmation, et
un fichier supprimé ne peut pas être récupéré. Supprimer un élément supprime ses pièces jointes.

![Onglet Pièces jointes d'un sprint dans le panneau de détail de la planification](../../../../assets/screenshots/fr/light/sprint-attachments.png)

## Qui peut faire quoi

| Action | Qui |
| --- | --- |
| Voir et télécharger les pièces jointes | toute personne qui peut lire le projet |
| Joindre et supprimer des fichiers | le Product Owner, le Scrum Master et les membres de l'équipe |

Dans un projet archivé, les pièces jointes sont en lecture seule. Les fichiers ajoutés ou supprimés par quelqu'un
d'autre apparaissent dans l'onglet ouvert et sur les cartes sans recharger la page.

Le [serveur MCP](/fr/api/mcp/) et la [CLI](/fr/api/cli/) listent, lisent, ajoutent et suppriment aussi les pièces
jointes (`kanop attachment list|get|add|delete`).
