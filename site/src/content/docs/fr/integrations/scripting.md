---
title: Extensions de scripts
description: Scripts JavaScript et TypeScript sous forme de fichiers pour les hooks d'événements, les endpoints personnalisés, les tâches planifiées et la réconciliation des membres.
sidebar:
  label: Extensions de scripts
---

Les scripts permettent à Kanop d'appeler d'autres outils quand quelque chose change, de répondre à des
webhooks entrants, d'exécuter des tâches planifiées et de reprendre les membres des projets depuis un IDM. Ce
sont des fichiers JavaScript ou TypeScript, exécutés par GraalJS dans le processus Kanop, dans un environnement
isolé, sans accès au système de fichiers, au réseau, aux processus ni à Java. Chaque appel d'un script à Kanop passe
par les mêmes services et les mêmes contrôles de droits que l'API REST.

## Activer les scripts

Tant que `KANOP_SCRIPTING_DIR` ne désigne pas un dossier de configuration, les scripts sont désactivés et
aucun moteur de scripts ne démarre.

| Variable | Rôle | Défaut |
| --- | --- | --- |
| `KANOP_SCRIPTING_DIR` | Dossier de configuration | vide (scripts désactivés) |
| `KANOP_SCRIPTING_RELOAD` | `manual` : fichiers lus au démarrage et à chaque rechargement par un administrateur ; `watch` : rechargés quand un fichier change (pour le développement) | `manual` |
| `KANOP_SCRIPTING_HISTORY_DAYS` | Jours d'historique d'exécution et de travaux terminés conservés en base | `30` |
| `KANOP_SCRIPT_SECRET_<NOM>` | Valeur du secret `<NOM>` que les scripts peuvent utiliser | aucune |
| `KANOP_ENDPOINT_SECRET_<NOM>` | Valeur du secret `<NOM>` avec lequel un fichier d'endpoint vérifie ses appelants | aucune |

Les limites ci-dessous sont des plafonds fixés par le déploiement (propriétés sous `kanop.scripting.limits`).
Le dossier de configuration peut les abaisser, jamais les relever. Elles sont dimensionnées pour un JDK 25
standard, où GraalJS fonctionne en mode interprété ; un JDK GraalVM exécute les scripts plus vite avec les
mêmes réglages.

| Propriété | Défaut |
| --- | --- |
| `kanop.scripting.limits.statements` | `50000000` instructions par exécution |
| `kanop.scripting.limits.timeout` | `30s` par exécution |
| `kanop.scripting.limits.sync-timeout` | `3s` pour les hooks de validation |
| `kanop.scripting.limits.http-timeout` | `10s` par requête sortante |
| `kanop.scripting.limits.http-max-response-bytes` | `1048576` |

Chaque nœud borne aussi le nombre de scripts exécutés en même temps et ce qu'une allocation peut prendre. Ces
propriétés ne se règlent pas dans le dossier de configuration.

| Propriété | Défaut |
| --- | --- |
| `kanop.scripting.limits.max-concurrent-runs` | `8` exécutions en même temps (hooks, endpoints, planifications et mappings ensemble) |
| `kanop.scripting.limits.run-wait` | `1s` d'attente d'une exécution libre avant d'abandonner |
| `kanop.scripting.limits.max-typed-array-length` | `1048576` éléments par tableau typé, octets par `ArrayBuffer` |
| `kanop.scripting.limits.max-string-length` | `16777216` caractères par chaîne |
| `kanop.scripting.workers` | `4` travaux de hooks async en même temps |
| `kanop.scripting.jobs-per-project` | `1` travail de hook async à la fois par projet |

Sans exécution libre au bout de `run-wait`, un endpoint répond 503 `TEMPORARILY_UNAVAILABLE` avec
`Retry-After`, un hook de validation refuse le changement de la même façon, et un travail async attend son
tour sans consommer de tentative.

Sur un JDK standard, le moteur de scripts n'a pas de limite de mémoire par script. Un script qui construit de
grands tableaux ou objets n'est arrêté que par les limites d'instructions et de durée : gardez donc
`max-concurrent-runs` à un niveau que le tas peut tenir.

## Le dossier de configuration

Les scripts et leur configuration n'existent que dans des fichiers, jamais en base. Seules les personnes qui
peuvent modifier la configuration du déploiement peuvent en ajouter, et le dossier se versionne et se relit
comme toute autre configuration.

```text
config/
  kanop-scripting.json   hôtes sortants autorisés, noms des secrets, limites par défaut
  hooks/*.json           réagir aux événements
  endpoints/*.json       endpoints HTTP personnalisés sous /api/v1/ext/
  schedules/*.json       scripts exécutés selon un cron
  mappings/*.json        membres des projets depuis un autre système
  schemas/*.json         schémas JSON optionnels des corps d'endpoints
  scripts/**             fichiers .js, .mjs et .ts, et le code qu'ils importent
```

Chaque fichier JSON comporte un champ `name` (lettres, chiffres, `.`, `_`, `-`) et un champ `script`.
Choisissez l'une des deux formes ci-dessous pour la partie `script` de votre configuration.

Pour charger le fichier `scripts/crm-sync.mjs`, indiquez son chemin relatif à `scripts/`.

```json
{ "script": { "file": "crm-sync.mjs" } }
```

Pour écrire le script dans la configuration, placez le code dans `source`. Remplacez le commentaire
par le traitement à effectuer.

```json
{ "script": { "type": "text/javascript", "source": "export default function (input, kanop) { /* traitement */ }" } }
```

Un script est un module ES dont l'export par défaut est une fonction `(input, kanop)`. Il s'exécute de façon
synchrone : pas d'`async`, pas d'`await`, pas de minuteurs. Les imports relatifs entre fichiers de `scripts/`
fonctionnent. Les fichiers TypeScript (`.ts`, ou `"type": "text/typescript"` pour du code en ligne) sont
transpilés par Kanop en retirant les types, sans vérification de types. Les définitions de types de l'objet
`kanop` se trouvent dans le dépôt, dans `backend/src/main/resources/scripting/kanop.d.ts` ; copiez ce fichier à côté de vos
scripts pour la complétion dans l'éditeur.

Chaque fichier est validé séparément. Un fichier invalide est signalé en erreur et écarté, et les autres
continuent de fonctionner : JSON incorrect, clé ou événement inconnu, `runAs` absent, erreur de syntaxe du
script, chemin hors de `scripts/`, lien symbolique. Les erreurs apparaissent sur la page d'administration et
dans les logs.

`kanop-scripting.json` est optionnel :

```json title="config/kanop-scripting.json"
{
  "http": {
    "allowedHosts": ["slack.com", "jira.example.org"],
    "internalHosts": ["http://idm.internal:8089"]
  },
  "secrets": {
    "SLACK_BOT_TOKEN": ["slack.com"],
    "JIRA_TOKEN": ["jira.example.org"]
  },
  "limits": { "statements": 2000000, "timeoutMs": 10000 }
}
```

- `allowedHosts` : noms d'hôtes que les scripts peuvent appeler, `hote` ou `hote:port` en https,
  `http://hote[:port]` pour autoriser aussi le http simple vers cet hôte. Ils doivent se résoudre en adresses
  publiques d'internet. Les adresses IP sont refusées. Sans ces listes, les scripts ne peuvent rien appeler.
- `internalHosts` : hôtes de votre propre réseau, écrits de la même façon. Ils peuvent aussi se résoudre en
  adresses de bouclage, privées (10/8, 172.16/12, 192.168/16, 100.64/10) ou locales uniques IPv6
  (fc00::/7). Les adresses lien-local, comme un service de métadonnées cloud en 169.254.169.254, sont
  refusées pour tous les hôtes.
- `secrets` : les secrets que les scripts peuvent utiliser, chacun avec les hôtes auxquels il peut être
  envoyé. Chaque valeur est lue dans la variable d'environnement `KANOP_SCRIPT_SECRET_<NOM>`, jamais dans un
  fichier ni dans les propriétés Spring. Un hôte cité ici doit figurer dans `allowedHosts` ou
  `internalHosts`, sinon le fichier est rejeté. Une liste de noms sans hôtes (`["JIRA_TOKEN"]`, l'ancienne
  forme) est encore lue, mais un tel secret n'est envoyé nulle part. Les secrets des endpoints sont dans
  `KANOP_ENDPOINT_SECRET_<NOM>`, hors de portée des scripts.
- `limits` : valeurs par défaut pour tous les scripts ; chaque hook, endpoint, planification ou mapping peut
  les abaisser avec son propre bloc `limits`.

## Identité d'exécution

Chaque fichier de hook, d'endpoint et de planification nomme dans `runAs` le compte au nom duquel agit son
script : le nom d'un utilisateur Kanop actif qui n'est pas administrateur. Créez pour cela un compte
technique, `slack-bot` par exemple, et donnez-lui les rôles projet nécessaires. Le script peut faire
exactement ce que cet utilisateur peut faire. Un fichier sans `runAs`, ou qui nomme un compte inconnu,
désactivé ou administrateur, est rejeté.

Un endpoint authentifié par un jeton Kanop peut utiliser `"runAs": "caller"` pour agir au nom de l'utilisateur
qui l'appelle. Un administrateur qui appelle un tel endpoint reçoit 403 : un script n'agit ainsi jamais avec
les droits d'administrateur.

Les scripts de mapping s'exécutent sans utilisateur Kanop et ne peuvent ni lire ni modifier les données de
Kanop : ils récupèrent l'état voulu dans l'autre système et le renvoient, puis Kanop l'applique.

## L'objet kanop

| Appel | Renvoie |
| --- | --- |
| `kanop.projects.get(projectKey)` | le projet |
| `kanop.stories.get(projectKey, id)` | une story |
| `kanop.stories.update(projectKey, id, fields)` | la story, avec les champs donnés modifiés |
| `kanop.stories.setState(projectKey, id, state)` | la story ; état `SUGGESTED`, `ACCEPTED`, `IN_PROGRESS` ou `DONE` |
| `kanop.tasks.get(projectKey, id)` | une tâche |
| `kanop.tasks.update(projectKey, id, fields)` | la tâche |
| `kanop.tasks.setState(projectKey, id, state)` | la tâche ; état `TODO`, `IN_PROGRESS` ou `DONE` |
| `kanop.features.get(projectKey, id)`, `kanop.features.list(projectKey)` | une feature, toutes les features |
| `kanop.features.update(projectKey, id, fields)` | la feature |
| `kanop.comments.add(projectKey, targetType, targetId, body)` | le commentaire ; cible `STORY`, `TASK` ou `FEATURE` |
| `kanop.http.request({method, url, headers, body, auth})` | `{status, headers, body}` |
| `kanop.log.info(message)`, `kanop.log.warn(message)` | écrit dans le log de Kanop |
| `kanop.now()` | l'heure courante, ISO 8601 |

Les identifiants sont les champs `id` de l'API REST, pas les numéros affichés sur les cartes, et les objets
ont les mêmes champs que dans l'API REST. Un appel que l'utilisateur `runAs` n'a pas le droit de faire lève une
erreur.

`kanop.http.request` n'atteint que les hôtes autorisés. Il ne suit pas les redirections : le script reçoit la
réponse 3xx. Les cookies de la réponse sont retirés. Un `body` JSON est envoyé en JSON, et une réponse JSON
est analysée. Un seul délai couvre tout l'appel : résolution du nom, connexion, négociation TLS, en-têtes et
corps.

Kanop résout le nom d'hôte, vérifie chaque adresse obtenue et se connecte à l'adresse vérifiée. Une réponse
DNS qui change entre la vérification et l'appel ne peut donc pas envoyer la requête ailleurs.

Pour s'authentifier, le script nomme un secret déclaré. Kanop ajoute l'en-tête lui-même, seulement vers un
hôte auquel le secret est lié, et le script ne voit jamais la valeur :

```js
const response = kanop.http.request({
  method: 'POST',
  url: 'https://jira.example.org/rest/api/2/issue',
  body: { fields: { project: { key: 'PAY' }, summary: 'Défaut venant de Kanop' } },
  auth: { secret: 'JIRA_TOKEN' }, // Authorization: Bearer <valeur>
});
```

`auth` accepte aussi `scheme` (par défaut `Bearer`, vide pour la valeur brute) et `header` (par défaut
`Authorization`). Une valeur de secret qui revient dans une réponse, une erreur ou une ligne de log est
remplacée par `[secret]`.

Un appel refusé lève une erreur que le script peut intercepter ; son message commence par la raison :

| Message | Cause |
| --- | --- |
| `HTTP_HOST_NOT_ALLOWED: <hote>` | l'hôte ne figure dans aucune des deux listes, ou l'URL est une adresse IP |
| `HTTP_ADDRESS_NOT_ALLOWED: <hote>` | l'hôte se résout en une adresse qu'il ne peut pas atteindre (une adresse privée pour un hôte autorisé, une adresse lien-local ou réservée pour tout hôte) |
| `HTTP_HOST_UNRESOLVED: <hote>` | le nom ne se résout pas |
| `SECRET_NOT_ALLOWED: <nom> to <hote>` | le secret n'est pas lié à cet hôte |
| `HTTP_TIMEOUT` | l'appel ne s'est pas terminé à temps |

## Hooks d'événements

```json title="config/hooks/sprint-closed-slack.json"
{
  "name": "sprint-closed-slack",
  "on": "sprint.closed",
  "mode": "async",
  "runAs": "slack-bot",
  "filter": { "projectKeys": ["PAY"] },
  "script": { "file": "sprint-closed-slack.mjs" }
}
```

| Clé | Valeurs |
| --- | --- |
| `on` | `story.created`, `story.updated`, `story.deleted`, `story.stateChanged`, `task.created`, `task.updated`, `task.deleted`, `task.stateChanged`, `feature.created`, `feature.updated`, `feature.deleted`, `sprint.activated`, `sprint.closed`, `release.activated`, `release.closed`, `comment.added` |
| `mode` | `async` ou `sync` |
| `filter` | optionnel : `projectKeys`, `state`, `from`, `to` (listes ; vide correspond à tout). Sans `projectKeys`, le hook reçoit les événements de tous les projets que son utilisateur `runAs` peut lire |
| `retry` | async uniquement : `max` nouvelles tentatives (5 par défaut, 20 au plus) et `backoffSeconds` (30 par défaut) |

Le script reçoit `{event, projectId, projectKey, actor, <entité>, from, to}`. `actor` est le nom de
l'utilisateur à l'origine du changement, `<entité>` est la story, la tâche, la feature, le sprint, la release
ou le commentaire tel que l'API REST le renvoie, et `from` et `to` sont l'ancien et le nouvel état d'un
changement d'état.

Un hook ne reçoit que les données des projets que son utilisateur `runAs` peut lire ; sans `projectKeys`, il
ignore les autres projets. Un hook dont les `projectKeys` citent un projet que son utilisateur
`runAs` ne peut pas lire est mal configuré : un hook async laisse un travail abandonné `PROJECT_NOT_VISIBLE`
sans les données de l'événement, un hook sync refuse le changement. La vérification est refaite à l'exécution
d'un travail : un travail dont l'utilisateur `runAs` a perdu le projet n'est pas exécuté.

### Hooks async

Un hook async s'exécute une fois le changement enregistré. L'événement est écrit dans une file de travaux en
base, dans la même transaction, puis un worker exécute le script. Les travaux passent du plus ancien au plus
récent sur quelques workers, un à la fois par projet (`kanop.scripting.jobs-per-project`) : un projet qui
produit beaucoup d'événements ne retarde pas les autres.

Une exécution en échec est relancée avec un délai croissant, puis abandonnée après la dernière tentative ; un
administrateur peut remettre en file un travail abandonné. Chaque appel `kanop.*` d'un script async est une
transaction à part : un script qui échoue en cours de route garde les changements déjà faits.

### Hooks sync

Un hook sync valide un changement avant son enregistrement, uniquement sur `created` et `updated` de `story`,
`task` ou `feature`. Il est en lecture seule et a un délai court. Pour refuser le changement, il renvoie
`{reject: "message"}`, et l'appelant reçoit 422 `SCRIPT_REJECTED` avec le message en texte brut, 300
caractères au plus. Un hook sync qui échoue ou dépasse son délai refuse aussi le changement.

Un fichier de hook sync qui ne se charge pas (JSON invalide, `runAs` inconnu ou désactivé, erreur de script)
refuse les changements qu'il aurait vérifiés jusqu'à ce que le fichier soit corrigé ou supprimé ; l'onglet
**Fichiers** l'indique. Kanop ne garde pas une version précédente : les fichiers font foi, et un redémarrage la
perdrait de toute façon. Quand le JSON lui-même est illisible, l'événement et le filtre de la version chargée
auparavant décident des changements refusés. Supprimer le fichier supprime la vérification.

Le changement attend pendant l'exécution d'un hook sync. Dans les tests, une validation simple prend 10 à 20
millisecondes. Le pire cas est `run-wait` plus `sync-timeout` plus une seconde pour arrêter le script, soit
5 secondes avec les valeurs par défaut.

```json title="config/hooks/story-needs-description.json"
{
  "name": "story-needs-description",
  "on": "story.created",
  "mode": "sync",
  "runAs": "kanop-rules",
  "script": {
    "source": "export default function (input) { return input.story.description ? {} : { reject: 'Une story a besoin d’une description' }; }"
  }
}
```

Les changements faits par un script déclenchent aussi les hooks, jusqu'à trois niveaux d'imbrication, dans
les deux modes.

## Endpoints personnalisés

Un fichier d'endpoint sert un script sous `/api/v1/ext/<chemin>`. Les segments du chemin peuvent être des
variables (`{nom}`), transmises au script dans `input.params`. `{projectKey}` est vérifié parmi les projets
que l'appelant peut voir.

```json title="config/endpoints/project-summary.json"
{
  "name": "project-summary",
  "path": "projects/{projectKey}/summary",
  "methods": ["GET"],
  "auth": { "type": "kanop", "roles": ["PRODUCT_OWNER", "SCRUM_MASTER"] },
  "runAs": "caller",
  "script": { "file": "project-summary.mjs" }
}
```

```js title="config/scripts/project-summary.mjs"
export default function (input, kanop) {
  const project = kanop.projects.get(input.params.projectKey);
  return { status: 200, body: { name: project.name, caller: input.caller } };
}
```

Chaque endpoint déclare dans `auth` comment ses appelants s'authentifient ; un fichier sans ce bloc est
rejeté.

- `kanop` : une session connectée (avec son jeton CSRF) ou un jeton porteur avec la portée `kanop.api`.
  `roles` exige en option des rôles dans le projet `{projectKey}` du chemin.
- `hmac` : une signature de la requête (voir [Requêtes signées](#requêtes-signées)) dans `header`, avec un
  `secret` partagé, et l'heure de la signature dans `timestampHeader`, obligatoire. Options : `algorithm`
  (`HmacSHA256`, `HmacSHA384`, `HmacSHA512`), `encoding` (`hex` ou `base64`), `prefix` (par exemple
  `sha256=`) et `toleranceSeconds`, l'écart d'horloge accepté (300 par défaut). Une requête signée n'est
  acceptée qu'une fois. Avec `"format": "github"`, l'endpoint prend à la place la signature du corps de
  GitHub (voir [Signatures des webhooks GitHub](#signatures-des-webhooks-github)).
- `bearer-secret` : `Authorization: Bearer <secret>`, pour les réseaux internes, limité en option à
  `allowedIps` (adresses exactes).

Les secrets des endpoints s'écrivent `"${NOM}"` et sont lus dans `KANOP_ENDPOINT_SECRET_<NOM>` ; un fichier
dont le secret n'est pas défini est rejeté. Deux endpoints `hmac` ne peuvent pas partager un secret. Les
scripts ne voient jamais ces valeurs : leurs propres secrets viennent uniquement de
`KANOP_SCRIPT_SECRET_<NOM>`.

Le script reçoit `{method, path, params, query, headers, body, caller}` et renvoie
`{status, headers, body}` avec un statut de 200 à 499.

- Les `headers` reçus se limitent à `content-type`, `accept`, `user-agent`, `x-request-id` et
  `x-correlation-id`, plus `x-github-event`, `x-github-delivery` et `x-github-hook-id` sur un endpoint au
  format `github`.
- Des en-têtes renvoyés, seuls `Location`, `Cache-Control`, `ETag`, `X-Request-Id` et `Retry-After` sont
  gardés, sans leurs caractères de contrôle, et `Location` seulement s'il s'agit d'un chemin sur ce serveur ou
  d'une URL sous `KANOP_PUBLIC_URL`.

Une exécution `GET` est en lecture seule : un appel `kanop.*` qui modifie des données échoue, et l'appelant
reçoit 500. Un navigateur envoie un GET sans jeton CSRF : sans cette règle, un autre site pourrait se servir de
l'endpoint pour modifier des données au nom d'un utilisateur connecté.

### Requêtes signées

Le client d'un endpoint `hmac` signe cinq lignes jointes par un saut de ligne (`\n`), sans rien après le
corps :

```text
<horodatage>
<méthode>
<chemin>
<requête>
<corps>
```

- `horodatage` : l'heure Unix en secondes, la valeur envoyée dans `timestampHeader`.
- `méthode` : `GET`, `POST`, `PUT`, `PATCH` ou `DELETE`.
- `chemin` : le chemin à partir de `/api/v1/ext/`, avec les valeurs de ses variables, par exemple
  `/api/v1/ext/projects/PAY/import`. Un chemin de contexte ou un préfixe de proxy placé devant n'est pas signé.
- `requête` : la chaîne de requête telle qu'envoyée, sans `?` ; vide s'il n'y en a pas. Kanop ne la décode ni
  ne la trie : signez la chaîne qui figure dans l'URL.
- `corps` : le corps brut, vide pour une requête sans corps.

Une signature vaut pour une méthode, un chemin et une requête, une seule fois, à `toleranceSeconds` près de
son horodatage. Un émetteur qui ne signe que le corps, comme un webhook GitHub, appelle à la place un endpoint
au format `github` (ci-dessous).

Avec `"header": "X-Kanop-Signature"`, `"prefix": "sha256="` et `"timestampHeader": "X-Kanop-Timestamp"` :

```bash
path=/api/v1/ext/projects/PAY/import
query='mode=full'
body='{"items": []}'
ts=$(date +%s)
sig=$(printf '%s\nPOST\n%s\n%s\n%s' "$ts" "$path" "$query" "$body" \
  | openssl dgst -sha256 -hmac "$KANOP_IMPORT_SECRET" | sed 's/^.* //')
curl -X POST "https://kanop.example.org$path?$query" \
  -H 'Content-Type: application/json' \
  -H "X-Kanop-Timestamp: $ts" -H "X-Kanop-Signature: sha256=$sig" \
  --data-binary "$body"
```

Pour `"encoding": "base64"`, remplacez `| sed 's/^.* //'` par `-binary | base64`. La même requête depuis
Node.js :

```js
import { createHmac } from 'node:crypto';

const path = '/api/v1/ext/projects/PAY/import';
const query = new URLSearchParams({ mode: 'full' }).toString();
const body = JSON.stringify({ items: [] });
const timestamp = String(Math.floor(Date.now() / 1000));
const signature = createHmac('sha256', process.env.KANOP_IMPORT_SECRET)
  .update([timestamp, 'POST', path, query, body].join('\n'))
  .digest('hex');

await fetch(`https://kanop.example.org${path}?${query}`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-Kanop-Timestamp': timestamp,
    'X-Kanop-Signature': `sha256=${signature}`,
  },
  body,
});
```

### Signatures des webhooks GitHub

GitHub, et les émetteurs qui suivent le même schéma, ne signent que le corps brut :
`X-Hub-Signature-256: sha256=<hexadécimal du HMAC-SHA256 du corps>`. Un endpoint `hmac` prend ce format avec
`"format": "github"` (`"kanop"`, la valeur par défaut, est le format ci-dessus) :

```json title="config/endpoints/github-push.json"
{
  "name": "github-push",
  "path": "github/push",
  "methods": ["POST"],
  "runAs": "github-bot",
  "auth": { "type": "hmac", "format": "github", "secret": "${GITHUB_PUSH_SECRET}" },
  "script": { "file": "github-push.mjs" }
}
```

Comme seul le corps est signé :

- L'en-tête, l'algorithme et l'encodage sont fixes : `header`, `algorithm`, `encoding`, `prefix`,
  `timestampHeader` et `toleranceSeconds` sont rejetés au chargement, de même que les variables de chemin et
  toute méthode autre que `POST`.
- Un appel avec une chaîne de requête reçoit 400 `INVALID_REQUEST` : `params` et `query` du script sont
  toujours vides.
- La signature n'a pas d'horodatage : chaque corps accepté est gardé en base, sous forme d'empreinte de sa
  signature, pendant `kanop.scripting.delivery-retention-days` (`KANOP_SCRIPTING_DELIVERY_RETENTION_DAYS`,
  365 par défaut). Le même corps est refusé avec 401 jusque-là, quel que soit `X-GitHub-Delivery` (cet
  en-tête n'est pas signé), après un redémarrage et sur une autre instance. Un corps est accepté à la
  vérification de sa signature, avant l'exécution du script : une livraison dont le script a échoué n'est pas
  rejouée. Après la rétention, une livraison capturée serait acceptée une fois de plus : changez le secret
  s'il a pu fuiter.
- `X-GitHub-Event`, `X-GitHub-Delivery` et `X-GitHub-Hook-ID` arrivent au script dans `headers`, non
  signés.

Voir [Fermer des tâches depuis les push GitHub](/fr/use-cases/github-webhook/) pour les réglages côté
GitHub.

### Vérifications avant le script

Avant d'exécuter le script, Kanop vérifie la requête dans cet ordre :

| Vérification | Réponse |
| --- | --- |
| chemin inconnu | 404 |
| méthode absente de `methods` | 405 avec `Allow` |
| format `github` seulement : une chaîne de requête | 400 `INVALID_REQUEST` |
| corps plus grand que `maxBodyBytes` (64 Ko par défaut, 1 Mo au plus) | 413 `PAYLOAD_TOO_LARGE` |
| `hmac` et `bearer-secret` seulement : 20 authentifications en échec sur cet endpoint depuis l'adresse du client en une minute | 429 `RATE_LIMITED` avec `Retry-After` |
| authentification | 401 `UNAUTHENTICATED`, identique pour tous les échecs |
| `runAs: caller` appelé par un administrateur | 403 `FORBIDDEN` |
| projet du chemin, puis `roles` | 404 `PROJECT_NOT_FOUND`, 403 |
| `rateLimit` (`{requests, perSeconds}`) | 429 `RATE_LIMITED` avec `Retry-After` |
| corps non JSON, ou non conforme à `schema` (un fichier de `schemas/`) | 400 |
| script plus lent que son délai | 504 `SCRIPT_TIMEOUT` |
| erreur du script, ou statut hors de 200-499 | 500 `SCRIPT_ERROR`, « The script failed » |

La vérification de schéma prend en charge `type`, `required`, `properties`, `additionalProperties`
(booléen), `items`, `enum`, `minLength`, `maxLength`, `minimum`, `maximum`, `minItems` et `maxItems` ; un
schéma avec d'autres mots-clés est rejeté. Chaque appel est enregistré dans l'historique d'exécution, sans
son corps ni ses en-têtes.

Les authentifications en échec sont comptées par endpoint. Elles ne bloquent jamais un autre endpoint, ni les
sessions et les jetons sur les endpoints `kanop`. Un rejeu refusé compte comme une authentification en échec.
Cette limite et la limite de débit des appelants signés comptent un client IPv6 pour son réseau /64 : changer
d'adresse à l'intérieur ne les remet pas à zéro.

Derrière un reverse proxy, toutes les requêtes arrivent depuis l'adresse du proxy. `allowedIps`, la limite
d'authentifications en échec et la limite de débit des appelants signés ne verraient alors qu'un seul client,
et un seul émetteur de mauvaises signatures bloquerait un endpoint pour tout le monde.

Avec `KANOP_FORWARD_HEADERS=native`, la valeur par défaut du profil `prod`, Kanop prend l'adresse du client
dans `X-Forwarded-For`, mais seulement quand la requête vient d'un proxy de confiance. Par défaut, les proxys
de confiance sont les plages privées, de bouclage et lien-local. Quand d'autres machines de ces plages peuvent
joindre Kanop directement, nommez les proxys avec `SERVER_TOMCAT_REMOTEIP_INTERNALPROXIES`, une liste CIDR ou
une expression régulière comme `10.0.4.12/32`. Le proxy doit ajouter l'adresse du client à
`X-Forwarded-For` ; avec nginx, `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`. Avec `none`,
la valeur par défaut sans `prod`, les en-têtes transférés sont ignorés. Voir
[Déploiement](/fr/administration/deployment/#derrière-un-reverse-proxy).

## Planifications

```json title="config/schedules/nightly-report.json"
{
  "name": "nightly-report",
  "cron": "0 0 3 * * *",
  "zone": "Europe/Paris",
  "runAs": "report-bot",
  "script": { "file": "nightly-report.mjs" }
}
```

`cron` a six champs : seconde, minute, heure, jour du mois, mois, jour de la semaine. `zone` vaut par défaut
le fuseau du serveur. Le script reçoit `{trigger, schedule, firedAt}`, `trigger` valant `cron` ou `manual`.
Une planification ne s'exécute jamais deux fois en même temps, et un administrateur peut la lancer à la
demande.

## Mappings des membres

Un mapping transforme des équipes définies dans un autre système en membres de projets. Son script renvoie
l'état voulu et Kanop applique la différence. [Rôles projet depuis un IDM ou un PAM](/fr/use-cases/entitlement-reconciliation/)
déroule un exemple complet.

```json title="config/mappings/idm-teams.json"
{
  "name": "idm-teams",
  "triggers": ["login", "schedule:0 0 4 * * *"],
  "script": { "file": "idm-teams.mjs" }
}
```

| Clé | Valeurs |
| --- | --- |
| `triggers` | `login` (à chaque connexion par authentification unique) et/ou `schedule:<cron>` |
| `zone` | fuseau du cron, celui du serveur par défaut |
| `dryRun` | `true` : calculer et enregistrer le rapport, ne jamais l'appliquer |
| `maxRemovals` | protection anti-suppression, par défaut `{"percent": 20, "count": 5}` ; `-1` la désactive |

Le nom `scim` est réservé aux membres d'équipe du [provisionnement](/fr/administration/provisioning/) : un
mapping de ce nom est refusé.

Le script renvoie `{memberships: [{user, projectKey, roles}]}`. `roles` est l'un des ensembles de rôles
permis dans l'onglet Membres. `user` prend l'une de ces formes :

- `{issuer, subject}`, l'identité d'authentification unique, la clé la plus sûre ;
- `{username}` ;
- `{email}`, qui ne correspond qu'à l'adresse qu'un fournisseur d'identité a garantie à la dernière connexion
  par une identité liée (en OIDC seulement avec `email_verified` ; en SAML, l'attribut e-mail), sans tenir
  compte de la casse.

Une entrée `{email}` ne correspond jamais à l'adresse du compte lui-même. Kanop ne vérifie pas cette adresse :
sans cette règle, un compte créé avec l'adresse d'un collègue recevrait les rôles de ce collègue. L'entrée est
ignorée quand aucun compte, ou plus d'un, n'a cette adresse garantie, et une adresse que le fournisseur ne
garantit plus cesse de correspondre à la connexion suivante.

Lors d'une connexion, le script reçoit `{trigger: "login", provider, user, claims}`, avec les claims OIDC ou
les attributs SAML, et ne peut renvoyer que des appartenances de l'utilisateur qui se connecte. Une exécution
planifiée reçoit `{trigger: "schedule"}` et renvoie les appartenances de tout le monde.

Règles appliquées par Kanop :

- Chaque appartenance enregistre sa source. Un mapping n'ajoute, ne modifie et ne retire que les
  appartenances qu'il a créées. Un utilisateur qui a déjà une appartenance définie à la main, ou par un autre
  mapping, dans ce projet est signalé en conflit et laissé tel quel.
- Une appartenance gérée affiche **Géré par** `<mapping>` dans l'onglet **Membres** et ne se modifie pas à la
  main ; l'API REST et les outils MCP répondent 409 `MANAGED_BY_MAPPING`. Si le fichier du mapping est
  retiré, ses appartenances redeviennent des appartenances manuelles ordinaires.
- Les projets archivés et les clés de projet inconnues sont ignorés. Un projet garde son dernier Product
  Owner. Les ensembles de rôles invalides sont ignorés.
- Product Owner et Partie prenante s'écrivent sur le projet, Scrum Master et Membre de l'équipe sur
  l'[équipe](/fr/user-guide/projects-and-roles/#équipes) du projet : ils s'appliquent à tous les projets
  de cette équipe. Deux rôles d'équipe différents pour le même utilisateur dans des projets d'une même équipe
  forment un ensemble de rôles invalide.
- Une seule entrée invalide dans la sortie, ou un appel en échec vers l'autre système, ne change rien.
- La protection anti-suppression refuse une exécution qui retirerait plus de 20 % et plus de 5 des
  appartenances du mapping : rien n'est appliqué et l'exécution est marquée en échec.
- Un mapping de connexion ne bloque jamais la connexion ; son délai est de 5 secondes au plus.

## Administration

Les administrateurs ouvrent **Paramètres → Instance → Scripts** depuis le menu utilisateur. L'entrée
n'apparaît que si `KANOP_SCRIPTING_DIR` est défini ; sinon, l'adresse de la page ouvre **Utilisateurs**.
L'en-tête montre le moteur et un bouton **Recharger**, au-dessus de quatre onglets :

- **Fichiers** : chaque fichier de configuration avec son statut et son message d'erreur. Les messages
  d'erreur, les journaux des scripts et les erreurs des travaux sont ramenés à une ligne sans caractère de
  contrôle.
- **Exécutions** : l'historique des exécutions de hooks, d'endpoints, de planifications et de mappings, filtré
  par type, nom et statut.
- **Travaux** : la file des hooks async, avec **Relancer** sur les travaux en échec et abandonnés.
- **Mappings** : **Simulation** montre ce qu'un mapping planifié ajouterait, modifierait ou retirerait, et
  **Appliquer** l'exécute. Les planifications ont un bouton **Exécuter maintenant**.

Les administrateurs ont les mêmes opérations sous `/api/v1/admin/scripting`, avec une session de navigateur
ou un jeton porteur de portée `kanop.api`. Aucun endpoint ne renvoie le source des scripts ni la valeur des secrets.
Quand les scripts sont désactivés, le statut l'indique et les autres endpoints répondent 409
`SCRIPTING_DISABLED`.

| Méthode et chemin | Rôle |
| --- | --- |
| `GET /status` | fichiers et leur statut, moteur, mode de rechargement |
| `POST /reload` | relire le dossier |
| `GET /runs?kind&name&status&page&size` | historique d'exécution, du plus récent au plus ancien |
| `GET /jobs?status&page&size` | travaux des hooks async, sans leur contenu |
| `POST /jobs/{id}/retry` | remettre en file un travail en échec ou abandonné |
| `POST /schedules/{name}/run` | lancer une planification maintenant |
| `POST /mappings/{name}/dry-run` | rapport d'un mapping planifié, rien n'est appliqué |
| `POST /mappings/{name}/run` | exécuter un mapping planifié et l'appliquer |

## Limites et ce qui n'est pas pris en charge

- Les scripts sont synchrones ; l'objet `kanop` ne permet ni de créer des stories ou des tâches, ni de
  rechercher.
- Un mapping ne peut pas créer de projets (`createProjects: true` est rejeté) : créez d'abord les projets
  dans Kanop.
- `allowedIps` prend des adresses exactes, pas des plages CIDR. Les schémas JSON ne prennent pas en charge
  `pattern`.
- Les limites de débit, la protection contre le rejeu du format `kanop`, la protection anti-suppression et les
  planifications sont tenues par instance ; seule la protection contre le rejeu du format `github` est en
  base. Avec plusieurs instances Kanop, chacune applique ses propres limites et exécute les planifications.
- Les scripts ne s'écrivent ni ne se modifient par MCP. Les [outils MCP](/fr/api/mcp/#outils) du groupe
  Scripts couvrent les endpoints d'administration ci-dessus, pour les administrateurs.
- L'archive et l'image grossissent d'environ 55 Mo avec le moteur de scripts.

Cas d'usage construits sur ces extensions : [pousser les événements vers d'autres outils](/fr/use-cases/outbound-hooks/),
[fermer des tâches depuis les push GitHub](/fr/use-cases/github-webhook/) et
[les rôles depuis un IDM ou un PAM](/fr/use-cases/entitlement-reconciliation/).
