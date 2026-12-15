---
title: Forges et apps
description: Endpoints REST, outils MCP et commandes pour les connexions de forge, la synchronisation des tickets, les apps d'un projet, les tableaux de rétrospective et le planning poker, avec leurs réponses et leurs erreurs.
---

Ce que vous faites dans l'interface depuis les pages [Code](/fr/user-guide/repositories/) et
[Apps](/fr/user-guide/apps/) se fait aussi par l'[API REST](/fr/api/rest/), les [outils MCP](/fr/api/mcp/#outils)
et la [ligne de commande](/fr/api/cli/). Cette page donne, pour chaque action, l'endpoint, l'outil et la
commande, avec les réponses et les erreurs. Les appels se font avec les droits de l'appelant, comme dans
l'interface.

## Forges

Les endpoints REST sont sous `/api/v1/projects/{projectId}/scm` (`connections`, `repositories`, `settings`,
`rules`, `release-tags`, `stories/{id}/dev-links`, `tasks/{id}/dev-links`, `repositories/{id}/issues`,
`repositories/{id}/issues/import`, `repositories/{id}/issue-sync`), plus
`POST /api/v1/projects/{projectId}/stories/{id}/scm/branches`. Les outils MCP du groupe Forges couvrent
tout sauf la création d'une connexion et la saisie de ses secrets, qui restent dans l'interface et l'API REST.

Activer la règle des branches dans un projet Scrum répond `409 PROJECT_TYPE_MISMATCH`. Activer une règle sans
l'app d'automatisation des forges répond `409 APP_DISABLED` ; désactiver une règle fonctionne toujours.

### Synchronisation des tickets

| Action | REST | MCP | Ligne de commande |
| --- | --- | --- | --- |
| Activer la synchronisation | `PUT /api/v1/projects/{id}/scm/repositories/{repositoryId}/issue-sync` | `start_issue_sync` | `kanop issue-sync start --project KEY --repository 4` |
| La couper | `DELETE .../repositories/{repositoryId}/issue-sync` | `stop_issue_sync` | `kanop issue-sync stop --project KEY --repository 4` |

Les deux renvoient le dépôt, dont `issueSync` vaut `{"by", "since"}` quand la synchronisation est activée et
`null` sinon. Activer une synchronisation déjà active garde son utilisateur. Sans l'app, l'activer répond
`409 APP_DISABLED` ; un dépôt Bitbucket Cloud répond `409 ISSUE_SYNC_UNSUPPORTED`.

## Apps

| Action | REST | MCP | Ligne de commande |
| --- | --- | --- | --- |
| Lister les apps d'un projet | `GET /api/v1/projects/{id}/apps` | `list_apps` | `kanop app list --project CLE` |
| Activer une app | `POST /api/v1/projects/{id}/apps/{appId}/enable` | `enable_app` | `kanop app enable --project CLE --app forge-automation` |
| Désactiver une app | `POST /api/v1/projects/{id}/apps/{appId}/disable` | `disable_app` | `kanop app disable --project CLE --app forge-automation` |

Chaque app est renvoyée en JSON :

```json
{
  "id": "forge-automation",
  "name": "Forge automation",
  "description": "Moves stories and tasks from forge events...",
  "docsPath": "user-guide/apps/",
  "enabled": true,
  "active": true,
  "updatedAt": "2026-11-18T10:00:00Z",
  "updatedBy": { "id": 3, "username": "pauline", "firstName": "Pauline", "lastName": "Martin", "photoUrl": null }
}
```

`name` et `description` sont en anglais pour les clients de l'API ; l'interface les traduit. Les liens
Documentation des apps pointent vers `KANOP_DOCS_URL`, voir [Configuration](/fr/administration/configuration/).

`active` vaut toujours `enabled` : une app activée agit. Activer une app inconnue répond
`404 APP_NOT_FOUND`, un membre qui n'est ni Product Owner ni Scrum Master `403`. Les écritures d'une app qui
exigent qu'elle soit activée (activer une règle de forge ou une synchronisation de tickets, poser le lien d'une
page vers le code, ajouter un diagramme draw.io) répondent `409 APP_DISABLED` tant qu'elle est désactivée.

Le projet lui-même (`GET /api/v1/projects/{id}`, `get_project`) liste ses apps activées dans `apps`, chacune avec
`active`. Un lecteur d'un projet public qui n'en est pas membre reçoit l'entrée du catalogue et `active`
seulement : `enabled`, `updatedAt` et `updatedBy` valent `null`.

## Tableaux de rétrospective

Chaque réponse est le tableau tel que l'appelant le voit. Une carte n'a pas de champ auteur : `mine` dit si vous
l'avez écrite, `voted` si vous avez voté pour elle, et une carte modifiée donne `edited: true`, jamais une heure
de modification. Les mises à jour en direct arrivent en événements `retrospective.created`,
`retrospective.updated` et `retrospective.closed`, aux seuls membres, avec l'identifiant du tableau et rien sur
qui a agi ; la page relit alors le tableau.

| Action | REST | MCP | Ligne de commande |
| --- | --- | --- | --- |
| Lister les tableaux | `GET /api/v1/projects/{id}/retrospectives[?sprintId=]` | `list_retrospectives` | `kanop retrospective list --project KEY` |
| Lire un tableau | `GET /api/v1/projects/{id}/retrospectives/{boardId}` | `get_retrospective` | `kanop retrospective get --project KEY --retrospective 3` |
| Ouvrir le tableau d'un sprint | `POST /api/v1/projects/{id}/retrospectives` `{"sprintId", "template"}` | `open_retrospective` | `kanop retrospective open --project KEY --sprint 12` |
| Fermer un tableau | `POST .../retrospectives/{boardId}/close` | `close_retrospective` | `kanop retrospective close --project KEY --retrospective 3` |
| Ajouter une carte | `POST .../retrospectives/{boardId}/cards` `{"column", "text"}` | `add_retrospective_card` | `kanop retrospective add-card --project KEY --retrospective 3 --column keep --text "..."` |
| Modifier ou supprimer votre carte | `PUT` ou `DELETE .../cards/{cardId}` | `update_retrospective_card`, `delete_retrospective_card` | `kanop retrospective update-card`, `delete-card` |
| Voter, retirer un vote | `POST` ou `DELETE .../cards/{cardId}/vote` | `vote_retrospective_card`, `unvote_retrospective_card` | `kanop retrospective vote-card`, `unvote-card` |
| Transformer une carte en action | `POST .../retrospectives/{boardId}/cards/{cardId}/action` `{"kind": "TASK" ou "STORY", "taskType", "name"}` | `create_retrospective_action` | `kanop retrospective-action create --project KEY --retrospective 3 --card 7 --kind TASK` |

Les textes des cartes gardent les retours à la ligne et les tabulations ; les autres caractères de contrôle, de
format et de séparation de ligne sont refusés. Les erreurs sont `409 RETROSPECTIVE_CARD_LIMIT` (limites de
cartes), `RETROSPECTIVE_NO_VOTES_LEFT` (un quatrième vote), `RETROSPECTIVE_CLOSED` (une écriture sur un tableau
fermé), `RETROSPECTIVE_EXISTS` (un second tableau pour un sprint), `RETROSPECTIVE_ACTION_EXISTS` (une seconde
action pour une carte), `NO_NEXT_SPRINT` et `SPRINT_DONE` (pas de sprint pour recevoir la tâche). Tant que l'app
est désactivée, tous les appels, lectures comprises, répondent `409 APP_DISABLED`.

## Planning poker

| Action | REST | MCP | Ligne de commande |
| --- | --- | --- | --- |
| Votes ouverts d'un projet, ou tous les votes d'une story | `GET /api/v1/projects/{id}/poker-votes[?storyId=]` | `list_poker_votes` | `kanop poker-vote list --project KEY` |
| Ouvrir un vote | `POST /api/v1/projects/{id}/poker-votes?storyId=` | `open_poker_vote` | `kanop poker-vote open --project KEY --story 42` |
| Jouer une carte | `PUT .../poker-votes/{voteId}/card` `{"card": "5"}` | `play_poker_vote_card` | `kanop poker-vote play-card --project KEY --vote 7 --card 5` |
| Révéler | `POST .../poker-votes/{voteId}/reveal` | `reveal_poker_vote` | `kanop poker-vote reveal --project KEY --vote 7` |
| Nouveau tour | `POST .../poker-votes/{voteId}/rounds` | `start_poker_vote_round` | `kanop poker-vote start-round --project KEY --vote 7` |
| Retenir l'estimation | `POST .../poker-votes/{voteId}/estimate` `{"effort": 5}` | `estimate_poker_vote` | `kanop poker-vote estimate --project KEY --vote 7 --effort 5` |
| Clore sans estimation | `POST .../poker-votes/{voteId}/close` | `close_poker_vote` | `kanop poker-vote close --project KEY --vote 7` |

Un vote est renvoyé avec `state` (`OPEN`, `CLOSED`), `cards` (le jeu), `voters`, le `round` en cours et
`roundState` (`VOTING`, `REVEALED`), `rounds` (chacun avec `votes` : votant et `card`, `null` jusqu'à la
révélation du tour), `myCard` (votre carte du tour en cours) et `estimate`. Les erreurs sont
`409 POKER_VOTE_ALREADY_OPEN`, `POKER_LIMIT_REACHED` (21e tour), `INVALID_POKER_STATE` (voter après la
révélation, estimer avant), `INVALID_STORY_STATE` (une story ni acceptée ni estimée) et
`404 POKER_VOTE_NOT_FOUND`. Tant que l'app est désactivée, toute écriture répond
`409 APP_DISABLED`. L'outil `estimate_story` fonctionne quel que soit l'état de l'app.
