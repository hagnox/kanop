---
title: API REST
description: Appeler l'API REST de Kanop avec un jeton d'accès personnel.
---

Vos scripts appellent la même API que l'interface web, sous `/api/v1`, en JSON. Chaque appel s'exécute avec
les droits de l'utilisateur authentifié : un script peut faire ce que son utilisateur fait dans l'interface,
et rien de plus.

Les chemins de cette page sont relatifs à l'adresse de Kanop. Sur une instance servie sous un sous-chemin
(`KANOP_BASE_PATH=/kanop`), l'API est à `https://example.org/kanop/api/v1`. Les adresses renvoyées dans les
réponses, comme `photoUrl`, l'`url` de la personnalisation ou le `loginUrl` d'un fournisseur, sont elles aussi
relatives à l'adresse de Kanop.

## S'authentifier avec un jeton d'accès personnel

Les jetons d'accès personnels sont désactivés sur une nouvelle installation. Un administrateur les active dans
**Paramètres → Instance → Accès** (voir [Accès](/fr/administration/access/)) ; tant qu'ils sont désactivés,
tout appel avec un jeton personnel répond 403 `PERSONAL_TOKENS_DISABLED`.

1. Connectez-vous, puis ouvrez **Paramètres → Mon compte → Jetons d'accès** depuis le menu utilisateur.
2. Cliquez sur **Nouveau jeton**, donnez-lui un nom et une durée de validité, et choisissez la portée
   **API REST** (`kanop.api`). **Accès** et **Projets** permettent de le restreindre davantage, voir
   [Niveau d'accès et projets](/fr/administration/tokens/#niveau-daccès-et-projets).
3. Cliquez sur **Créer le jeton** et copiez le jeton. Il n'est affiché qu'une fois.

Dans Bash, remplacez `https://kanop.example.org` par l'adresse de votre instance. À l'invite,
collez le jeton et appuyez sur Entrée. La saisie reste masquée.

```bash
read -rsp 'Jeton Kanop : ' TOKEN
printf '\n'
curl -sS -H "Authorization: Bearer $TOKEN" https://kanop.example.org/api/v1/projects
```

La réponse est un tableau JSON des projets accessibles. Relevez l'identifiant `id` pour les appels suivants.
Dans cet exemple, le projet `SHOP` a pour identifiant `3`.

```json
[
  { "id": 3, "pkey": "SHOP", "name": "Web shop", "privateProject": true, "archived": false,
    "myRoles": ["SCRUM_MASTER"] }
]
```

L'API n'accepte qu'un jeton porteur émis pour elle : il doit avoir la portée `kanop.api` et une audience Kanop.
C'est le cas d'un jeton d'accès personnel avec la portée API REST, ou d'un jeton d'accès OAuth qui a reçu
`kanop.api`. Tout autre jeton reçoit 401, y compris les ID tokens et les jetons limités à `kanop.mcp`. Voir
[Jetons](/fr/administration/tokens/#où-fonctionne-chaque-jeton).

Un appel avec un jeton porteur n'a pas besoin de jeton CSRF et n'ouvre pas de session.

Un jeton en lecture seule reçoit 403 `TOKEN_READ_ONLY` à chaque appel qui écrit. Un jeton limité à certains
projets reçoit 404 `PROJECT_NOT_FOUND` pour les autres projets, comme s'ils n'existaient pas, et 403
`FORBIDDEN` s'il tente de créer un projet ou une équipe.

### Ce qu'un jeton ne peut pas modifier

Un jeton ne peut pas toucher à ce qui donne accès au compte : les jetons eux-mêmes (`/api/v1/me/tokens`),
l'adresse e-mail du compte (`PUT /api/v1/me` avec une autre adresse) et les identités liées
(`/api/v1/me/identities/link/{provider}`, `DELETE /api/v1/me/identities/{id}`). Avec un jeton porteur, ces
appels répondent 403 `FORBIDDEN` ; ils ne fonctionnent que dans une session de navigateur.

Dans une session de navigateur, changer d'adresse e-mail demande aussi `currentPassword`. L'`email` ne change
pas tout de suite : `pendingEmail` contient la nouvelle adresse jusqu'à ce que quelqu'un suive le lien qui y a
été envoyé. Ce lien appelle `POST /api/v1/auth/email-change/confirm` avec `{token}`, un endpoint public qui
répond 204, 400
`INVALID_VERIFICATION_TOKEN`, ou 409 `EMAIL_TAKEN` si un autre compte a pris l'adresse entre-temps.
`POST /api/v1/me/email-change/resend` renvoie le lien (202 ; 429 `RATE_LIMITED` après trois liens en une
heure ; 404 sans changement en attente) et `DELETE /api/v1/me/email-change` l'annule (204). Les deux demandent
aussi une session de navigateur.

## Identifiants et références

Partout où un chemin prend l'identifiant d'un projet, d'une release, d'un sprint, d'une story ou d'une tâche,
il accepte aussi sa référence : `/api/v1/projects/SHOP/sprints/S7`, `/releases/R2`, `/stories/SHOP-12`,
`/tasks/SHOP-T34`. Un sprint peut aussi s'écrire `current` (en cours), `next` (le premier à venir) ou `last`
(le dernier clos). Un nombre seul est toujours un identifiant.

Une référence inconnue, ou d'un projet que vous ne pouvez pas lire, donne le code « introuvable » de l'élément
(`PROJECT_NOT_FOUND`, `SPRINT_NOT_FOUND`...) avec la référence dans le message.

## Ressources

Les chemins du tableau partent de `/api/v1/projects/{projectId}`, sauf ceux qui commencent par `/api/v1`.

| Ressource | Endpoints |
| --- | --- |
| Projets | `GET /api/v1/projects?scope=mine\|public`, `POST /api/v1/projects` (`type` `SCRUM`\|`KANBAN`, `teamId` facultatif) ; `POST /api/v1/projects/sample` (le [projet d'exemple](/fr/getting-started/#projet-dexemple), sans corps) ; `GET`, `PUT`, `DELETE /api/v1/projects/{id}` ; `POST /api/v1/projects/{id}/archive`, `/unarchive`. Seuls le propriétaire de l'équipe ou un administrateur changent `privateProject` ; un autre Scrum Master reçoit 403 `FORBIDDEN` |
| Préférences du projet | `GET`, `PUT /preferences`. Mise à jour partielle : les champs omis gardent leur valeur, et `timeZone` à `""` revient à celui du serveur. Les membres les lisent, le Product Owner et le Scrum Master les modifient. Démarrer une tâche urgente au-delà de la limite répond 409 `URGENT_TASK_LIMIT` |
| Membres | `GET /members`, `PUT /members/{userId}` avec `{"roles": [...]}`, `DELETE /members/{userId}` |
| Invitations | `GET`, `POST /invitations`, `DELETE /invitations/{invitationId}` ; les mêmes sous `/api/v1/teams/{id}/invitations`. Voir [Invitations](#invitations) |
| Équipes | `GET`, `POST /api/v1/teams` ; `GET`, `PUT`, `DELETE /api/v1/teams/{id}` ; `PUT`, `DELETE /api/v1/teams/{id}/members/{userId}` (`{"role": "SCRUM_MASTER"}`) ; `PUT /api/v1/teams/{id}/owner` (`{"userId": 7}`) ; `GET`, `PUT /team` (`{"teamId": 5}`) |
| Portefeuilles | `GET /api/v1/portfolios` (ceux de l'appelant, `?query=` sur le nom), `POST /api/v1/portfolios` ; `GET`, `PUT`, `DELETE /api/v1/portfolios/{id}` ; `GET /api/v1/portfolios/{id}/alignment`, `/progress` ; `GET /api/v1/portfolios/key-availability?key=PF&portfolioId=3` donne `{key, valid, available}` ; `GET /api/v1/admin/portfolios?query=&page=&size=` pour les administrateurs ; `GET /{id}/members`, `PUT`, `DELETE /{id}/members/{userId}` ; `GET`, `POST /{id}/invitations`, `DELETE /{id}/invitations/{invitationId}`. Voir [Portefeuilles](#portefeuilles) |
| Modèles de story | `GET`, `POST /story-templates` ; `GET`, `PUT`, `DELETE /story-templates/{id}` ; `POST /stories/{storyId}/apply-template` avec `{"templateId": 4}` renvoie les tâches créées et les noms ignorés (`{"created": [...], "skipped": ["Fix"]}`) ; `POST /stories` accepte aussi un `templateId` |
| Notes de release | `GET`, `POST /notes-templates` ; `GET`, `PUT`, `DELETE /notes-templates/{id}` ; `GET /sprints/{sprintId}/notes?templateId=4` et `GET /releases/{releaseId}/notes?templateId=4` donnent `{templateId, format, fileName, text}` |
| Filtres enregistrés | `GET`, `POST /saved-filters` ; `GET`, `PUT`, `DELETE /saved-filters/{id}` avec `{"name": "Défauts", "shared": false, "storyType": "DEFECT"}` |
| Forges | `GET`, `POST /scm/connections` ; `GET`, `PUT`, `DELETE /scm/connections/{id}` ; `GET`, `POST /scm/repositories` ; `DELETE /scm/repositories/{id}` ; `GET`, `PUT /scm/settings` ; `GET`, `PUT /scm/rules` ; `GET /scm/release-tags` ; `GET /scm/repositories/{id}/issues`, `POST /scm/repositories/{id}/issues/import` ; `GET /scm/stories/{id}/dev-links`, `/scm/tasks/{id}/dev-links` ; `POST /stories/{id}/scm/branches` |
| Features | `GET`, `POST /features` ; `GET`, `PUT`, `DELETE /features/{id}` ; `PUT /features/{id}/rank` ; `POST /features/{id}/done`, `/reopen` |
| Stories | `GET /stories?bucket=SANDBOX\|BACKLOG&sprintId=&featureId=&state=&tag=&actorId=`, `POST /stories`, `GET`, `PUT`, `DELETE /stories/{id}` |
| Actions sur les stories | `POST /stories/{id}/accept`, `/return-to-sandbox`, `/plan`, `/unplan`, `/done`, `/undone` ; `PUT /stories/{id}/estimate`, `/rank` |
| Conversions de stories | `POST /stories/{id}/copy`, `/turn-into-feature`, `/turn-into-task`, `/shift-to-next` ; `POST /stories/{id}/split` avec `{"names": ["...", "..."]}` (2 à 10) |
| Tests d'acceptation | `GET`, `POST /stories/{storyId}/acceptance-tests` ; `GET`, `PUT`, `DELETE .../{id}` ; `PUT .../{id}/state`, `.../{id}/rank` |
| Releases | `GET`, `POST /releases` ; `GET`, `PUT`, `DELETE /releases/{id}` ; `POST /releases/{id}/activate`, `/close`, `/reopen`, `/auto-plan` (`{plannedVelocity}`), `/unplan-all` |
| Sprints | `GET /sprints?state=WAIT\|IN_PROGRESS\|DONE` ; `GET`, `POST /releases/{releaseId}/sprints` ; `POST /releases/{releaseId}/sprints/generate` ; `GET`, `PUT`, `DELETE /sprints/{id}` ; `POST /sprints/{id}/activate`, `/close`, `/reopen`, `/auto-plan` (`{plannedVelocity}`), `/unplan-all` |
| Tâches | `GET`, `POST /sprints/{sprintId}/tasks` ; `POST /sprints/{sprintId}/tasks/copy-recurrent` ; `GET`, `POST /stories/{storyId}/tasks` ; `GET`, `PUT`, `DELETE /tasks/{id}` ; `PUT /tasks/{id}/state`, `/estimation`, `/rank`, `/blocked` ; `POST /tasks/{id}/take`, `/release`, `/copy`, `/turn-into-story` ; `PUT /tasks/{id}/story` avec `{"storyId": 42}` la déplace sous une autre story ouverte ; `GET /daily-tasks?days=1` (vos tâches du sprint en cours, et celles que vous avez terminées ces 1 à 30 derniers jours) |
| Tags | `GET /tags?term=&includeArchived=false`, `GET /tags/{id}` ; `POST /tags`, `PUT`, `DELETE /tags/{id}` avec `{"name": "paiements", "color": "#0a7d4f", "description": "...", "archived": false}` et `GET /tags/{id}/usage`, qui compte `stories`, `tasks` et `features` (Product Owner, Scrum Master). La liste contient les tags du projet et les tags globaux, les archivés seulement avec `includeArchived=true` ; sans projet, les outils MCP des tags agissent sur les tags globaux, pour un administrateur |
| Acteurs | `GET`, `POST /actors` ; `GET`, `PUT`, `DELETE /actors/{id}` avec `{"name": "Acheteur"}` (écritures : Product Owner, Scrum Master). La liste donne le `storyCount` de chaque acteur. Une story porte `actorIds` : une mise à jour de la story avec la liste remplace ses acteurs, sans elle les garde |
| Rétrospectives | `GET /retrospectives?sprintId=`, `GET /retrospectives/{id}` (membres) ; `POST /retrospectives` avec `{"sprintId": 7, "template": "KEEP_IMPROVE_IDEAS"}` ou `START_STOP_CONTINUE`, `POST /retrospectives/{id}/close`, `POST .../cards/{cardId}/action` avec `{"kind": "TASK", "taskType": "URGENT", "name": "..."}` ou `"kind": "STORY"` (Product Owner, Scrum Master) ; `POST .../{id}/cards` avec `{"column": "keep", "text": "..."}`, `PUT`, `DELETE .../cards/{cardId}`, `POST`, `DELETE .../cards/{cardId}/vote` (équipe). Voir [Tableau de rétrospective](/fr/user-guide/apps/#tableau-de-rétrospective) |
| Export et import | `GET /export` (zip du projet, Product Owner, Scrum Master) ; `POST /api/v1/project-imports` avec le fichier comme corps brut donne l'aperçu et son `importId` (ses `errors` et `warnings` sont des `{"code", "params", "text"}`, `text` en anglais), `POST /api/v1/project-imports/{importId}` avec `{"pkey": "SHOP", "name": "Boutique", "teamId": null, "users": [{"fileUserId": 3, "userId": 7}]}` crée le projet, `DELETE` abandonne le fichier. Voir [Exporter](/fr/user-guide/projects-and-roles/#exporter) |
| Colonnes des tableaux | `GET`, `POST /board-columns?board=SCRUM\|KANBAN` avec `{"name": "Test", "category": "IN_PROGRESS", "wipLimit": 3}` ; `PUT`, `DELETE /board-columns/{columnId}` ; `PUT /board-columns/{columnId}/position` avec `{"rank": 2}` |
| Kanban | `GET /kanban/stories` ; `PUT /kanban/stories/{storyId}` avec `{"columnId": 12, "rank": 1}` |
| Historique | `GET /stories/{id}/activities`, `/tasks/{id}/activities`, `/features/{id}/activities` |
| Rapports | `GET /sprints/{id}/report`, `GET /releases/{id}/report`, `GET /parking-lot`, `GET /releases/{id}/parking-lot`, `GET /velocity`, `GET /cumulative-flow`, `GET /releases/{id}/cumulative-flow`, `GET /kanban/metrics?from=&to=` (projets Kanban) |
| Commentaires | `GET`, `POST /stories/{id}/comments`, `/tasks/{id}/comments`, `/features/{id}/comments`, `/doc-pages/{id}/comments` avec `{"body": "..."}` ; `PUT`, `DELETE /comments/{id}` |
| Pièces jointes | `GET`, `POST /stories/{id}/attachments`, `/tasks/{id}/attachments`, `/features/{id}/attachments`, `/releases/{id}/attachments`, `/sprints/{id}/attachments` ; `GET /attachments/{id}/content` ; `DELETE /attachments/{id}`. Voir [Pièces jointes](#pièces-jointes) |
| Abonnés | `GET /stories/{id}/followers` ; `PUT`, `DELETE /stories/{id}/follow` |
| Documentation | `/docs/pages`, `/docs/attachments`, `/docs/references`, `/docs/reviews`, et `/api/v1/doc-spaces` pour les espaces. Voir [Pages de documentation](#pages-de-documentation) |
| Utilisateurs | `GET /api/v1/users?query=dur`, `GET /api/v1/users/{id}/photo`. Voir [Utilisateurs](#utilisateurs) |
| Votre compte | `GET`, `PUT /api/v1/me` (`email`, `firstName`, `lastName`, et `currentPassword` pour changer l'e-mail) ; `POST /api/v1/me/email-change/resend` renvoie le lien de confirmation d'un changement d'e-mail en attente (202), `DELETE /api/v1/me/email-change` l'annule (204) ; `PUT /api/v1/me/password` avec `{"currentPassword": ..., "newPassword": ...}` ; `PUT /api/v1/me/photo` (multipart `file`), `DELETE /api/v1/me/photo` ; `GET /api/v1/me/tasks` (vos tâches, par projet) ; `GET /api/v1/me/activities`, `/activities/unread-count`, `POST /api/v1/me/activities/read` (la cloche des notifications) ; `GET /api/v1/me/identities` (identités d'authentification unique liées) |
| Vos préférences | `GET`, `PUT /api/v1/me/preferences` avec `{"emailNotifications": true, "language": "fr"}` |
| Vos jetons | `GET /api/v1/me/tokens/current` (le jeton de l'appel), `GET /api/v1/me/tokens/access` (jetons et MCP allumés ou non). Lister, créer et révoquer des jetons sous `/api/v1/me/tokens` demande une session du navigateur, voir [Ce qu'un jeton ne peut pas modifier](#ce-quun-jeton-ne-peut-pas-modifier) |
| Vos comptes de forge | `GET /api/v1/me/forge-accounts` ; `PUT /api/v1/me/forge-accounts/{connectionId}` avec `{"login": "anne"}`, `DELETE` pour le délier |
| Pages de connexion | Sans authentification : `GET /api/v1/auth/config` ; `POST /api/v1/auth/register`, `/registration/confirm` (`{token}`), `/registration/resend` (`{email}`), `/password-reset/request` (`{email}`), `/password-reset/confirm` (`{token, newPassword}`), `/invitation`, `/email-change/confirm`. Une demande de lien répond 202 quelle que soit l'adresse |
| Assistant | `GET /api/v1/assistant/status?projectId=` ; `GET /api/v1/assistant/conversations`, `GET`, `DELETE .../{id}` ; `POST /api/v1/assistant/conversations` et `POST .../{id}/messages` avec `{"content": "...", "projectId": 3, "sprintId": null}` (4000 caractères au plus), `POST .../{id}/confirmations/{messageId}/confirm` ou `/cancel`. Ces quatre-là répondent en server-sent events. Voir [Assistant](/fr/user-guide/assistant/) |
| Personnalisation | `GET /api/v1/branding`, `GET /api/v1/branding/assets/{kind}` ; administrateurs : `GET /api/v1/admin/branding`, `GET /api/v1/admin/branding/assets/{kind}`. Voir [Personnalisation](#personnalisation) |
| Apps | `GET /apps`, `GET /apps/{appId}` (tout lecteur) ; `POST /apps/{appId}/enable`, `/disable` (Product Owner, Scrum Master). Voir [Forges et apps](/fr/api/forges-and-apps/#apps) |
| Planning poker | `GET /poker-votes` (votes ouverts, ou tous les votes d'une story avec `?storyId=`), `GET /poker-votes/{voteId}` (Product Owner, Scrum Master, membres de l'équipe) ; `POST /poker-votes?storyId=`, `POST .../{voteId}/reveal`, `/rounds`, `/estimate` (corps `{"effort": 5}`), `/close` (Product Owner, Scrum Master) ; `PUT .../{voteId}/card` (corps `{"card": "5"}`, Scrum Master, membres de l'équipe). Voir [Planning poker](/fr/user-guide/apps/#planning-poker) et [son API](/fr/api/forges-and-apps/#planning-poker) |
| Administration | Administrateurs seulement, sous `/api/v1/admin` : `users` (`GET ?query=&state=ALL&page=0&size=20`, `GET /{id}`, `POST` avec `{username, email, firstName, lastName, password}`, `PUT /{id}`, `PUT /{id}/enabled` avec `{"enabled": false}`, `PUT /{id}/admin` avec `{"admin": true}`, `POST /{id}/activation`, `PUT /{id}/password` avec `{"password": ...}`), et `DELETE /api/v1/users/{id}/tokens` pour révoquer tous les jetons d'un utilisateur ; `tags` (les tags de l'instance, mêmes opérations que ceux d'un projet) ; `assistant-settings` (`GET`, `PUT`, `DELETE /api-key`, `POST /test`, voir [Assistant](/fr/administration/assistant/)) ; `audit-events` (`GET ?from=&to=&actor=&action=&outcome=&page=&size=`, `GET /export?format=CSV\|JSON`) et `audit-settings` (`GET`, `PUT` avec `{"retentionDays": 365}`), voir [Journal d'audit](/fr/administration/audit-log/) ; `programmatic-access` (`GET`, `PUT` avec `{"personalTokensEnabled": true, "mcpEnabled": true}`, voir [Accès](/fr/administration/access/)) ; `scripting` (`GET /status`, `POST /reload`, `GET /runs`, `GET /jobs`, `POST /jobs/{id}/retry`, `POST /schedules/{name}/run`, `POST /mappings/{name}/dry-run`, `/run`, voir [Scripts](/fr/integrations/scripting/)) |
| Recherche | `GET /api/v1/search?q=KAN-12&limit=5`, voir [Recherche](#recherche) |
| Événements | `GET /api/v1/events` (server-sent events), voir [Événements en direct](#événements-en-direct) |

Le Product Owner classe les stories dans l'application web ; par l'API, les outils MCP et la ligne de
commande, le Scrum Master peut aussi les classer (`PUT /stories/{id}/rank`).

`PUT /tasks/{id}/state` prend `{"state": "IN_PROGRESS", "columnId": 12}`, et au besoin `rank`, `storyId` et
`type`. Quand une colonne est donnée, c'est sa catégorie qui fixe l'état. Déplacer une tâche dans une colonne Kanban pleine donne 409 `WIP_LIMIT_REACHED`.

Énumérations utilisées dans les corps et les filtres :

- Type de story : `USER_STORY`, `DEFECT`, `TECHNICAL`
- État de story : `SUGGESTED`, `ACCEPTED`, `ESTIMATED`, `PLANNED`, `IN_PROGRESS`, `DONE`
- État de tâche et catégorie de colonne : `TODO`, `IN_PROGRESS`, `DONE` ; tableau : `SCRUM`, `KANBAN` ; type de tâche : `STORY`, `URGENT`, `RECURRENT`
- État de release et de sprint : `WAIT`, `IN_PROGRESS`, `DONE`
- Rôle dans le projet : `PRODUCT_OWNER`, `SCRUM_MASTER`, `TEAM_MEMBER`, `STAKEHOLDER` ; rôle d'équipe : `SCRUM_MASTER`, `TEAM_MEMBER`
- Type de projet : `SCRUM`, `KANBAN` ; une opération prévue pour l'autre type donne 409 `PROJECT_TYPE_MISMATCH`
- Forge : `GITHUB`, `GITLAB`, `GITEA`, `FORGEJO`, `BITBUCKET_CLOUD` (Gitea et Forgejo demandent une `baseUrl`)

### Hors du tableau

- `/scim/v2/Users` et `/scim/v2/Groups`, avec les endpoints de découverte, servent l'annuaire de votre
  organisation et demandent le jeton d'un administrateur avec la portée `kanop.scim`, voir
  [Provisionnement](/fr/administration/provisioning/).
- `POST /api/v1/scm/webhooks/{connectionId}` reçoit les webhooks des forges ; la forge s'authentifie avec le
  secret du webhook, pas avec un jeton, voir [Configurer le webhook](/fr/user-guide/repositories/#configurer-le-webhook).
- `/api/v1/ext/...` sont les [endpoints personnalisés](/fr/integrations/scripting/#endpoints-personnalisés) des
  scripts, chacun avec l'authentification que fixe son fichier.
- `GET /api/v1/oauth/consent` donne à la page de consentement le nom du client et les portées qu'il demande,
  quand un client MCP demande l'accès ; les scripts n'en ont pas l'usage.

### Invitations

`POST /invitations` prend `{"email": "ann@example.org", "role": "STAKEHOLDER"}`, avec le rôle `PRODUCT_OWNER`,
ou `STAKEHOLDER` sur un projet privé. Sous `/api/v1/teams/{id}/invitations`, le rôle est `SCRUM_MASTER` ou
`TEAM_MEMBER`. Seuls le Scrum Master et le propriétaire de l'équipe invitent.

La réponse est 201 `{invitation, mailSent, link}`, où `link` n'est rempli que si aucun e-mail n'est parti.
Inviter de nouveau la même adresse remplace le rôle et le lien. Une personne envoie au plus 30 invitations par
heure (429 `RATE_LIMITED`).

`POST /api/v1/auth/invitation` avec `{"token": ...}` lit un lien d'invitation sans connexion, et
`POST /api/v1/auth/register` prend le même jeton sous le nom `invitationToken`. Un lien expiré, révoqué ou
destiné à une autre adresse donne 400 `INVITATION_INVALID`.

### Portefeuilles

Un portefeuille regroupe jusqu'à 20 projets ; un projet appartient à un portefeuille au plus.
`POST /api/v1/portfolios` prend
`{"fkey": "PF", "name": "Plateforme", "description": "...", "framework": "DEFAULT", "projectIds": [3, 4]}` :
la clé compte 1 à 10 lettres majuscules ou chiffres, dont au moins une lettre, et est unique parmi les
portefeuilles, `framework` vaut `DEFAULT` ou `SAFE`, et le créateur en devient le responsable métier. `PUT`
prend le même corps : sans `projectIds`, les projets restent ; avec, la liste les remplace et les projets
absents quittent le portefeuille. Supprimer un portefeuille laisse ses projets en place.

Les membres lisent un portefeuille, le responsable métier et les administrateurs le modifient et le
suppriment ; les autres reçoivent 404. Chaque réponse donne le `role` de l'appelant, `BUSINESS_OWNER` ou
`STAKEHOLDER`. Seul un Product Owner du projet peut l'ajouter à un portefeuille (403 `PORTFOLIO_PROJECT_NOT_PRODUCT_OWNER`), un
projet déjà dans un autre portefeuille donne 409 `PORTFOLIO_PROJECT_TAKEN`, un 21e projet 400
`PORTFOLIO_PROJECT_LIMIT` et une clé déjà prise 409 `PORTFOLIO_KEY_TAKEN`. Avec
`KANOP_PORTFOLIO_CREATION_ENABLED=false`, seuls les administrateurs créent des portefeuilles (403
`PORTFOLIO_CREATION_DISABLED`). Dans `GET /api/v1/projects`, `inPortfolio` indique si un projet appartient déjà
à un portefeuille, sans le nommer.

Un responsable métier agit comme Product Owner de chaque projet du portefeuille, une partie prenante du
portefeuille les lit comme partie prenante, projets privés compris. Aucun des deux n'entre dans l'équipe, et
tous deux perdent ces droits quand le projet quitte le portefeuille. Les projets apparaissent dans leur
`GET /api/v1/projects` avec ce rôle dans `myRoles`.

Tout membre peut lister les membres avec `GET /{id}/members`. `PUT /{id}/members/{userId}` avec
`{"role": "STAKEHOLDER"}` ajoute un compte actif ou change son rôle (409 `ACCOUNT_NOT_ACTIVE` sinon) ; un
utilisateur a un seul rôle. `DELETE /{id}/members/{userId}` retire un membre ; un membre peut aussi se
retirer lui-même pour partir. Sinon, les deux demandent un responsable métier ou un administrateur, et un
portefeuille garde au moins un responsable métier (409 `PORTFOLIO_LAST_BUSINESS_OWNER`).

Les invitations fonctionnent comme pour les projets (voir [Invitations](#invitations)) : les responsables
métier et les administrateurs envoient `{"email": "ann@example.org", "role": "BUSINESS_OWNER"}` à
`POST /{id}/invitations`, avec le rôle `BUSINESS_OWNER` ou `STAKEHOLDER`. Une adresse a une seule invitation
en attente par portefeuille : l'inviter de nouveau change le rôle. Quelqu'un qui est déjà membre garde son
rôle en acceptant.

`GET /api/v1/portfolios/{id}/alignment` compare les releases et les sprints des projets qui ne sont pas encore
terminés : les dates d'un projet sont le début (aujourd'hui au plus tôt) et la fin de chacun d'eux, et les
listes sont coupées à la longueur de la plus courte. La réponse est `{status, alignedUntil, misaligned}` :
`NOT_ENOUGH_DATES` quand moins de deux projets ont de telles dates, `ALIGNED` avec la dernière date commune, ou
`MISALIGNED` avec les projets hors du plus grand groupe qui partage les mêmes dates.
`GET /api/v1/portfolios/{id}/progress` donne, pour chaque projet, les points terminés de chaque sprint clos (sa
vélocité) et du sprint en cours (les stories terminées jusqu'ici), par date de début. Les deux sont ouverts aux
membres du portefeuille.

### Pièces jointes

Le `POST` est en `multipart/form-data` avec une partie `file` ; son nom de fichier est celui affiché dans
Kanop. Tous les types de fichiers sont acceptés, jusqu'à 4 Mio (413 `ATTACHMENT_TOO_LARGE`) et non vides (400
`ATTACHMENT_EMPTY`). Un élément porte au plus 200 fichiers, un projet 500 Mio avec les pièces jointes de sa
documentation, et les fichiers ajoutés par un utilisateur, tous projets et espaces confondus, 1 Gio par défaut
(409 `ATTACHMENT_QUOTA_EXCEEDED`).

`GET /attachments/{id}/content` télécharge le fichier avec `Content-Disposition: attachment`, un type lu dans
les octets, `nosniff` et une `Content-Security-Policy` qui l'isole.

Tous ceux qui lisent le projet lisent et téléchargent les pièces jointes. Le Product Owner, le Scrum Master et
les membres de l'équipe en ajoutent et en suppriment, sauf dans un projet archivé. Les stories, tâches,
features, releases et sprints portent un `attachmentCount`.

### Utilisateurs

`GET /api/v1/users?query=dur` demande au moins 2 caractères. Il renvoie les utilisateurs actifs dont le nom
d'utilisateur, le prénom ou le nom contient le texte, parmi les personnes qui partagent une équipe ou un projet
avec l'appelant, plus l'utilisateur dont le nom d'utilisateur est exactement le texte. Les administrateurs
cherchent parmi tous les utilisateurs.

`GET /api/v1/users/{id}/photo` répond à l'utilisateur lui-même, à un administrateur, ou à quelqu'un qui
partage une équipe ou un projet avec lui. Les autres reçoivent 404 `PHOTO_NOT_FOUND`, comme pour un
utilisateur sans photo.

### Personnalisation

`GET /api/v1/branding` et `GET /api/v1/branding/assets/{kind}` ne demandent pas d'authentification. `kind`
vaut `logo-dark`, `logo-light` ou `favicon`. Sans dossier de personnalisation, ils renvoient les
valeurs par défaut de Kanop.

Les administrateurs ont aussi `GET /api/v1/admin/branding`, le dossier de personnalisation tel qu'il a été lu
au démarrage (`folder`, `folderError`, `branding`, et `items` avec la `source`, le
`file` et l'`error` de chaque élément, `ignoredKeys`), et `GET /api/v1/admin/branding/assets/{kind}`, qui sert
les fichiers du dossier. L'API ne modifie pas la personnalisation : elle se règle dans le
dossier. Voir [Personnalisation](/fr/administration/branding/).

## Pages de documentation

Les pages d'un projet sont sous `/api/v1/projects/{projectId}/docs`. Tous ceux qui lisent le projet les
lisent. Le Product Owner, le Scrum Master et les membres de l'équipe écrivent les pages et leurs pièces
jointes, sauf dans un projet archivé.

| Opération | Endpoint |
| --- | --- |
| Arbre des pages, sans leur contenu | `GET /docs/pages` |
| Créer une page | `POST /docs/pages` avec `{"title": "Guide", "parentId": 4, "rank": 1, "body": "# Guide"}` |
| Lire, enregistrer, supprimer | `GET`, `PUT`, `DELETE /docs/pages/{id}` |
| Déplacer | `POST /docs/pages/{id}/move` avec `{"parentId": null, "rank": 2}` |
| Sections | `GET /docs/pages/{id}/sections`, `POST /docs/pages/{id}/sections` |
| Remplacer une partie du contenu | `PATCH /docs/pages/{id}/body` |
| Versions | `GET /docs/pages/{id}/versions`, `GET /docs/pages/{id}/versions/{n}`, `GET /docs/pages/{id}/diff?from=1&to=3`, `POST /docs/pages/{id}/versions/{n}/restore` |
| Pièces jointes | `GET`, `POST /docs/pages/{id}/attachments` ; `GET`, `PUT /docs/attachments/{id}/content` ; `DELETE /docs/attachments/{id}` |
| Références | `POST /docs/references/resolve` ; `GET /stories/{id}/doc-pages`, `/tasks/{id}/doc-pages`, `/features/{id}/doc-pages` |
| Pages liées au code | `GET`, `PUT`, `DELETE /docs/pages/{id}/code-link` ; `POST /docs/pages/{id}/reviewed` ; `GET /docs/reviews` |

### Enregistrer sans écraser le travail d'un autre

Le contenu d'une page fait au plus 512 Kio. `PUT` prend `{"title", "body", "baseVersion"}`. Si la page a été
enregistrée depuis `baseVersion`, l'appel donne 409 `DOC_PAGE_CONFLICT` avec `currentVersion`, et rien n'est
perdu. `DELETE` supprime aussi les sous-pages, et déplacer une page sous elle-même ou sous une de ses
descendantes donne 409 `DOC_PAGE_CYCLE`. Un projet ou un espace contient au plus 2000 pages : une de plus donne
409 `DOC_QUOTA_EXCEEDED`. Une page garde ses 100 dernières versions, et un enregistrement au-delà supprime les
plus anciennes. Les deux nombres sont des limites [réglables](/fr/administration/configuration/#limites-de-stockage-et-de-recherche).

Pour modifier une partie d'une longue page sans tout renvoyer, travaillez par section. `GET .../sections`
liste les sections avec leur `heading`, `level`, `anchor` et `text`. Une section va d'un titre ATX au titre
suivant de même niveau ou de niveau supérieur, sans compter les titres dans les blocs de code, et `text` est
la partie exacte du contenu. Le texte placé avant le premier titre vient en premier, comme une section de
`level` 0, au `heading` vide et à l'ancre `intro` ; une page sans titre forme une seule section de ce genre.

`PATCH .../body` avec `{"baseVersion", "original", "replacement"}` remplace une partie du contenu. Il
s'applique même si la page a été enregistrée depuis `baseVersion`, tant qu'`original` apparaît exactement une
fois dans le contenu actuel ; sinon il donne 409 `DOC_PAGE_CONFLICT`.

`POST .../sections` avec `{"baseVersion", "after", "heading", "level", "text"}` ajoute une section (un titre
de niveau 1 à 6, puis son texte). Elle se place juste après la section dont le texte exact est `after`, ou à
la fin du contenu quand `after` est vide ou absent. `after` est une section entière, telle que la renvoie
`GET .../sections`, sous-sections comprises ; il doit apparaître exactement une fois dans le contenu actuel et
y former encore une section entière, sinon 409 `DOC_PAGE_CONFLICT`. Un `text` qui laisse un bloc de code
ouvert, ou un ajout en fin de page quand la page finit dans un bloc de code, donne 400 `VALIDATION_ERROR`.

### Historique

`GET .../versions` liste les versions, de la plus récente à la plus ancienne, sans leur contenu.
`GET .../diff?from=1&to=3` compare deux versions ligne à ligne : les lignes `SAME`, `ADDED` et `REMOVED`
portent leur numéro dans chaque version. Une suite de plus de 6 lignes inchangées devient une seule ligne
`SKIPPED` avec un `count`, en gardant 3 lignes autour de chaque changement. Au-delà de 5 000 lignes, le diff
se termine par une ligne `OMITTED` dont le `count` donne le nombre de lignes laissées de côté.

`POST .../versions/{n}/restore` avec `{"baseVersion": 3}` enregistre la version n comme nouvelle version,
l'historique reste donc complet. Il donne 409 `DOC_PAGE_CONFLICT` quand `baseVersion` n'est pas la version
actuelle. Une version inconnue donne 404 `DOC_PAGE_NOT_FOUND`.

### Pièces jointes d'une page

`POST .../attachments` est en `multipart/form-data` avec une partie `file`, dont le nom de fichier est celui
affiché, et un `kind` : `IMAGE` pour un PNG ou un JPEG, `DRAWIO` pour un diagramme `.drawio.svg`. Le `PUT` de
`.../content` prend un `file` du même genre. Les images sont réencodées sans métadonnées et réduites à 2048
pixels, et le contenu est servi avec sa propre `Content-Security-Policy` qui l'isole.

Le type est lu dans les octets. Les refus :

| Statut | Code | Cause |
| --- | --- | --- |
| 415 | `DOC_ATTACHMENT_TYPE` | un autre type, ou un `kind` qui ne correspond pas |
| 400 | `DOC_ATTACHMENT_INVALID` | fichier abîmé, plus de 4096 pixels de côté, SVG au-delà de ses budgets de dessin ou en XML 1.1 |
| 413 | `DOC_ATTACHMENT_TOO_LARGE` | plus de 4 Mio |
| 409 | `DOC_QUOTA_EXCEEDED` | plus de 200 fichiers par page, de 500 Mio par projet, ou les fichiers de l'utilisateur au-delà de sa limite, 1 Gio par défaut |
| 409 | `DOC_DRAWIO_DISABLED` | un diagramme alors que draw.io est désactivé |

### Références

`GET /docs/pages/{id}` renvoie `references` : les éléments cités dans le contenu, hors code, que l'appelant
peut lire. On les écrit `KAN-12` pour une story, `KAN-T12` pour une tâche, `KAN-F3` pour une feature et
`KAN-D4` pour une page. Chacun vient avec `reference`, `type`, `id`, `projectId`, `name`, `state` et
`projectType`, plus `storyId`, `storyState` et `sprintId` pour une tâche. Une page d'un espace de
documentation (`ARCH-D1`) a un `spaceId` et un `projectId` nul, et n'est résolue que pour les lecteurs de
l'espace.

`POST /docs/references/resolve` avec `{"references": ["KAN-12", "KAN-T3"]}` (200 au plus) résout des
références telles qu'elles sont écrites ; les références inconnues ou illisibles sont omises.
`GET /stories/{id}/doc-pages`, et son équivalent pour les tâches et les features, liste les pages qui citent
l'élément et que l'appelant peut lire. Elles arrivent comme des nœuds de l'arbre avec `projectId` et
`projectKey` (`spaceId` et `spaceKey` pour une page d'un espace), le projet de l'élément en premier.

### Pages liées au code

Ces endpoints appartiennent à l'app doc-code-links. Une page est liée à un dépôt du projet et à 1 à 20 chemins
relatifs à sa racine : un fichier, un dossier, ou un motif avec `*`, `**` et `?`. Quand une pull request ou
une merge request qui modifie un de ces chemins est fusionnée dans la branche par défaut, la page est signalée
une fois, à relire.

- `GET .../code-link` renvoie `repositoryId` (nul sans lien), `paths`, `toReview` et les relectures en attente
  dans `reviews`, chacune avec le `number`, le `title`, l'`url`, le `mergedAt` et le `flaggedAt` de la
  demande.
- `PUT .../code-link` avec `{"repositoryId": 7, "paths": ["src/auth/**", "docs/setup.md"]}` pose le lien. Un
  nouveau dépôt efface les relectures en attente.
- `POST .../reviewed` marque la page comme relue. `GET /docs/reviews` liste les pages à relire avec leur dépôt,
  `repositoryPath`, `repositoryWebUrl` et leurs relectures en attente.

Quiconque lit le projet voit les liens. Le Product Owner, le Scrum Master et l'équipe les posent et
les retirent. Poser un lien demande que l'app soit activée (409 `APP_DISABLED`). Un dépôt
Bitbucket donne 409 `SCM_CHANGED_FILES_UNSUPPORTED`, et un dépôt d'un autre projet 404
`SCM_REPOSITORY_NOT_FOUND`.

### Espaces de documentation

Un espace regroupe des pages qui n'appartiennent à aucun projet. Ses pages ont des références comme
`ARCH-D1`, et il a ses propres membres :

| Rôle | Peut |
| --- | --- |
| `READER` | lire les pages et les commenter |
| `WRITER` | écrire aussi les pages |
| `MANAGER` | aussi renommer ou supprimer l'espace, choisir ses membres et gérer les commentaires |

- `GET /api/v1/doc-spaces` liste les espaces de l'appelant avec son `role` ; un administrateur les reçoit tous.
- `POST /api/v1/doc-spaces` avec `{"key": "ARCH", "name": "Architecture"}` est réservé aux administrateurs,
  et le créateur devient gestionnaire. La clé suit la règle des clés de projet et ne peut pas être une clé de
  projet (409 `DOC_SPACE_KEY_TAKEN`).
- `GET`, `PUT` (`{"name": ...}`) et `DELETE /api/v1/doc-spaces/{id}`.
- `GET /api/v1/doc-spaces/{id}/members`, `PUT /api/v1/doc-spaces/{id}/members/{userId}` avec
  `{"role": "READER"|"WRITER"|"MANAGER"}`, `DELETE /api/v1/doc-spaces/{id}/members/{userId}`. Le dernier
  gestionnaire ne peut être ni retiré ni rétrogradé (409 `DOC_SPACE_LAST_MANAGER`).

Les pages d'un espace prennent les chemins des pages de projet, avec `/api/v1/doc-spaces/{id}` à la place de
`/api/v1/projects/{id}/docs`, et les mêmes corps et réponses : `.../pages`, `.../pages/{pageId}` et ses
`/move`, `/sections`, `/body`, `/versions`, `/versions/{n}`, `/diff`, `/versions/{n}/restore` et
`/attachments` ; `.../attachments/{attachmentId}` et son `/content` ; `POST .../references/resolve`. Les
commentaires sont `GET`, `POST /api/v1/doc-spaces/{id}/doc-pages/{pageId}/comments` et `PUT`,
`DELETE /api/v1/doc-spaces/{id}/comments/{commentId}`.

Un non-membre reçoit 404 `DOC_SPACE_NOT_FOUND`, et un jeton limité à certains projets n'atteint aucun espace.
Un espace contient 500 Mio de pièces jointes.

## Recherche

`GET /api/v1/search?q=` cherche dans les stories, tâches, features et pages de documentation des projets que
l'utilisateur peut lire, et dans les pages des espaces de documentation dont il est membre. Les règles sont
celles du [champ de recherche](/fr/user-guide/details/#recherche) :

- `KAN-12` est une story, `KAN-T12` une tâche, `KAN-F3` une feature, `KAN-D4` une page ;
- un nombre trouve tout élément qui a cet uid ;
- un autre texte trouve les éléments qui contiennent tous les mots, chacun dans le nom ou la description (pour
  une page, son titre ou son contenu).

Une recherche qui dure plus de 5 secondes s'arrête en 503 `SEARCH_TIMEOUT`. Cette limite est
[réglable](/fr/administration/configuration/#limites-de-stockage-et-de-recherche).

```bash
curl -H "Authorization: Bearer $TOKEN" "https://kanop.example.org/api/v1/search?q=KAN-12"
```

```json
{
  "stories": {
    "items": [
      { "type": "STORY", "id": 42, "uid": 12, "reference": "KAN-12", "name": "Login page",
        "state": "IN_PROGRESS", "excerpt": null, "projectId": 3, "projectKey": "KAN", "projectName": "Kanop",
        "projectType": "SCRUM", "storyId": null, "storyState": null, "sprintId": null }
    ],
    "more": false
  },
  "tasks": { "items": [], "more": false },
  "features": { "items": [], "more": false }
}
```

La réponse contient les groupes `stories`, `tasks`, `features` et `pages`. Le `name` d'une page est son titre et son
`state` est nul. Une tâche porte aussi `storyId`, `storyState` et `sprintId`, qui indiquent la page où
l'afficher. Une feature n'a pas de `reference`. `excerpt` est un extrait en texte brut de la description ou
du contenu autour du premier mot trouvé, d'environ 180 caractères avec `…` aux coupures, et nul quand les mots
ne sont que dans le nom.

| Paramètre | Rôle |
| --- | --- |
| `q` | 2 à 100 caractères |
| `limit` | 1 à 20, 5 par défaut, éléments par groupe ; `more` indique que d'autres éléments suivent |
| `page` | 0 à 500, 0 par défaut ; lit les éléments à partir de `page × limit` |
| `projectId`, `projectKey` | gardent un seul projet ; `projectKey` accepte aussi une clé d'espace, `projectId` écarte les pages des espaces |
| `type` | répétable : `STORY`, `TASK`, `FEATURE`, `DOC_PAGE` ; les autres groupes reviennent vides |

`limit` et `page` hors bornes donnent 400 `VALIDATION_ERROR`. Un projet privé que l'utilisateur ne peut pas
lire n'ajoute rien à la réponse, même quand son `projectId` est donné. Un résultat dans une page d'un espace de
documentation a `spaceId`, `spaceKey` et `spaceName`, et des champs de projet nuls.

## Événements en direct

`GET /api/v1/events` diffuse les changements des projets que l'utilisateur peut lire, sous forme de
server-sent events. L'interface web s'en sert pour ses [mises à jour en direct](/fr/user-guide/live-updates/),
et un script peut suivre les mêmes changements :

```bash
curl -N -H "Authorization: Bearer $TOKEN" https://kanop.example.org/api/v1/events
```

```text
retry:3000
:connected

id:1763215200000017
event:story.moved
data:{"projectId":3,"entity":"story","id":42,"change":"moved","actorId":7,"originClientId":null,"item":{"id":42,"state":"PLANNED",...}}
```

Le nom de l'événement est `<entité>.<changement>`. `item` est ce que l'API REST renvoie pour cet élément après
le changement, et `null` pour `deleted`.

| Entités | Changements |
| --- | --- |
| `project`, `story`, `task`, `feature`, `acceptanceTest`, `sprint`, `release`, `comment`, `boardColumn`, `member`, `team`, `activity`, `docPage` (l'entrée de l'arbre, sans le contenu), `docAttachment` (sans son contenu), `attachment` (un fichier d'un élément de travail, sans son contenu) | `created`, `updated`, `deleted`, `moved` (état, sprint, story, colonne ou ligne), `ranked` (ordre seulement), `activated` et `closed` (sprints et releases), `changed` (membres) |

Le changement d'une tâche envoie aussi sa story et son sprint, et un nouvel `attachment` est suivi de son
élément avec le nouvel `attachmentCount`, pour que les compteurs restent justes. Deux événements ne
concernent que vous : `membership.changed` (vos rôles dans un projet ; `item` est nul quand vous avez perdu
l'accès) et `activity.unread` (une nouvelle entrée pour la cloche des notifications). `?watch=3,7` ajoute
jusqu'à 20 projets publics dont vous n'êtes pas membre.

### Se reconnecter

Le flux envoie le commentaire `:keep-alive` toutes les 25 secondes et se termine au bout de 30 minutes.
Reconnectez-vous avec l'en-tête `Last-Event-ID`, ou `?lastEventId=`, pour recevoir les événements qui suivent
cet identifiant. Si l'identifiant est plus ancien que les 10 dernières minutes ou les 2 000 derniers
événements, ou si les événements manqués dépassent ce qu'un client peut avoir en attente (1 000 messages ou
1 Mo), le flux envoie à la place un seul événement `reset` : relisez alors les données.

Une requête envoyée avec `X-Kanop-Client: <id>` (lettres, chiffres, `-` et `_`, 64 au plus) retrouve cet
identifiant dans `originClientId` sur les flux de son auteur ; un client peut ainsi ignorer ses propres
changements.

Un utilisateur a au plus 10 flux ; un onzième ferme le plus ancien. Quand le serveur n'ouvre pas de flux, il
répond :

| Statut | Quand |
| --- | --- |
| 401 | sans authentification |
| 400 | `watch` invalide |
| 204 | les mises à jour en direct sont désactivées, voir [Configuration](/fr/administration/configuration/#mises-à-jour-en-direct) |
| 429 | l'utilisateur a ouvert 20 flux dans la dernière minute ; attendez quelques secondes avant de vous reconnecter |
| 503 | le serveur a atteint son nombre maximal de flux |

## Erreurs

Une erreur a un code stable, un message et, pour les erreurs de validation, les champs invalides :

```json
{ "code": "VALIDATION_ERROR", "message": "Validation failed", "fields": { "name": "at most 100 characters" } }
```

Chaque champ reçoit un seul message, en anglais simple : `required`, `must not be blank`,
`at most 100 characters`, `between 12 and 128 characters`, `at most 20 items`, `at least 0`, `invalid format`.
Un élément de liste est désigné par sa position, par exemple `tags[1]`. La valeur refusée n'est jamais
répétée.

Un jeton absent ou invalide donne 401. Un utilisateur qui peut lire un projet sans pouvoir le modifier reçoit
403 `FORBIDDEN`. Un projet que l'utilisateur ne peut pas lire donne 404, pour ne pas révéler qu'il existe.

Un paramètre de requête ou un en-tête obligatoire absent, un paramètre impossible à convertir (du texte là où
un nombre ou une date est attendu) et un corps JSON mal formé donnent 400 `INVALID_REQUEST`. Le message nomme
le problème, par exemple `Missing parameter to`, `Malformed parameter from` ou `Missing header X-Request-Id`.

Sous `/api/`, les requêtes qui ne correspondent à aucune opération reçoivent le même corps d'erreur :

| Cas | Statut | Code | Message |
|------|--------|------|---------|
| Aucune opération à ce chemin | 404 | `NOT_FOUND` | `Resource not found` |
| Le chemin existe, pas pour cette méthode | 405 | `METHOD_NOT_ALLOWED` | `Method DELETE is not allowed` ; l'en-tête `Allow` liste les méthodes acceptées |
| Un corps dans un type de contenu que l'opération ne lit pas | 415 | `UNSUPPORTED_MEDIA_TYPE` | `Content type text/plain is not supported` ; envoyez `application/json` |
