---
title: Fermer des tâches depuis les push GitHub
description: Un endpoint personnalisé, appelé par un webhook GitHub, qui ferme les tâches citées dans les messages de commit.
sidebar:
  label: Endpoint de push GitHub
---

Un développeur pousse un commit dont le message contient `Closes PAY task 118`. GitHub envoie le push à Kanop,
et la tâche 118 du projet `PAY` passe à Terminé. L'endpoint qui reçoit le push est une
[extension de scripts](/fr/integrations/scripting/), active seulement quand `KANOP_SCRIPTING_DIR` est défini.

## Le fichier de l'endpoint

Chaque endpoint personnalisé est un fichier sous `endpoints/`, servi sur `/api/v1/ext/<path>`. Le fichier dit
comment les appelants prouvent qui ils sont. Ici, c'est la
[signature GitHub](/fr/integrations/scripting/#signatures-des-webhooks-github) : GitHub signe le corps avec un
secret partagé et envoie la signature dans `X-Hub-Signature-256`.

```json title="config/endpoints/github-push.json"
{
  "name": "github-push",
  "path": "github/push",
  "methods": ["POST"],
  "runAs": "github-bot",
  "auth": {
    "type": "hmac",
    "format": "github",
    "secret": "${GITHUB_PUSH_SECRET}"
  },
  "maxBodyBytes": 1048576,
  "rateLimit": { "requests": 60, "perSeconds": 60 },
  "script": { "file": "github-push.mjs" }
}
```

```bash
export KANOP_ENDPOINT_SECRET_GITHUB_PUSH_SECRET=...   # la même valeur que le secret du webhook GitHub
```

Kanop vérifie la signature avant d'exécuter le script et répond 401 quand elle ne correspond pas. Si la
variable d'environnement du secret n'est pas définie, le fichier est refusé au chargement. Un push peut porter
beaucoup de commits : `maxBodyBytes` passe donc des 64 Ko par défaut au maximum de 1 Mo.

```js title="config/scripts/github-push.mjs"
const CLOSES = /Closes ([A-Z0-9]+) task (\d+)/g;

export default function (input, kanop) {
  if (input.headers['x-github-event'] !== 'push') {
    return { status: 200, body: { ignored: input.headers['x-github-event'] } };
  }
  const closed = [];
  for (const commit of input.body.commits ?? []) {
    for (const [, projectKey, id] of commit.message.matchAll(CLOSES)) {
      const task = kanop.tasks.get(projectKey, Number(id));
      if (task.state !== 'DONE') {
        kanop.tasks.setState(projectKey, task.id, 'DONE');
        closed.push(`${projectKey}/${task.id}`);
      }
    }
  }
  return { status: 200, body: { closed } };
}
```

Le numéro du message est l'`id` de la tâche dans l'API REST. À la création du webhook, GitHub envoie un
événement `ping` ; le script y répond sans rien faire d'autre.

## Comptes et droits

Le script agit en tant que `github-bot`, un compte créé dans Kanop comme n'importe quel utilisateur. Faites-en le
Scrum Master des projets dont il ferme les tâches : un membre de l'équipe ne modifie que les tâches qu'il a créées,
celles dont il est responsable, ou celles qui n'ont pas encore de responsable. Les règles du tableau des tâches
s'appliquent aussi : une tâche dont le sprint n'est pas en cours ne peut pas être fermée.

Quand Kanop refuse un appel, le script échoue et GitHub reçoit une erreur 500 « The script failed ». La raison, par
exemple `FORBIDDEN` ou `SPRINT_NOT_IN_PROGRESS`, se trouve dans l'onglet **Exécutions** de
**Paramètres → Instance → Scripts**.

## Côté GitHub

Dans le dépôt, ouvrez **Settings → Webhooks → Add webhook** :

- **Payload URL** : `https://kanop.example.org/api/v1/ext/github/push`, sans paramètres de requête.
- **Content type** : `application/json`. Avec la valeur par défaut, `application/x-www-form-urlencoded`, Kanop
  répond 400 « The body must be JSON ».
- **Secret** : la valeur de `KANOP_ENDPOINT_SECRET_GITHUB_PUSH_SECRET`.
- Events : **Just the push event**.

**Recent Deliveries**, dans les paramètres du webhook, montre la réponse de Kanop à chaque livraison. GitHub
attend une réponse 10 secondes et ne relance pas une livraison en échec.

## Ce que Kanop impose

- Seul `POST` est accepté (405 sinon). Un corps plus grand que `maxBodyBytes` reçoit 413, un appel au-delà de
  la limite de débit 429. Une URL avec des paramètres de requête reçoit 400, car ces paramètres ne sont pas signés.
- Chaque livraison n'est acceptée qu'une fois. La signature de GitHub ne contient pas d'horodatage : Kanop
  garde donc chaque corps accepté pendant `KANOP_SCRIPTING_DELIVERY_RETENTION_DAYS` (365 jours par défaut) et
  refuse le même corps avec 401, même sous un autre `X-GitHub-Delivery` ou après un redémarrage. Un **Redeliver**
  depuis GitHub est donc refusé lui aussi, y compris pour une livraison dont le script a échoué.
- `X-GitHub-Event`, `X-GitHub-Delivery` et `X-GitHub-Hook-ID` arrivent jusqu'au script, mais ne sont pas
  signés.
- Après 20 authentifications en échec en une minute depuis un même réseau client (une adresse IPv4 ou un
  /64 IPv6), livraisons refusées comprises, l'endpoint répond 429 sans vérifier la signature. Derrière un
  reverse proxy, `KANOP_FORWARD_HEADERS=native`, la valeur par défaut du profil `prod`, fait de cette adresse
  celle du client et non celle du proxy (voir
  [Vérifications avant le script](/fr/integrations/scripting/#vérifications-avant-le-script)).
- Un script plus lent que son délai donne 504, toute autre erreur du script une simple 500.
- L'endpoint ne garde aucune session et ignore les cookies. Chaque appel est enregistré dans l'historique des
  exécutions avec l'appelant `signature`, sans son corps.

Depuis une étape GitHub Actions, vous pouvez appeler plutôt un endpoint au format `kanop`, qui signe aussi
l'horodatage, la méthode, le chemin et les paramètres de requête (voir
[Requêtes signées](/fr/integrations/scripting/#requêtes-signées)). Sans scripts, une étape de CI fait la même
modification avec un jeton d'accès personnel, voir [Intégration CI/CD](/fr/use-cases/ci-cd/).
