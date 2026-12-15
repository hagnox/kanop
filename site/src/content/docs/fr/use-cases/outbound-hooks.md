---
title: Pousser les événements vers Jira, ServiceNow ou Slack
description: Hooks d'événements qui appellent d'autres outils quand une story, une tâche, un sprint ou une release change.
sidebar:
  label: Pousser les événements
---

Un hook d'événement exécute un script quand quelque chose change dans Kanop, et ce script appelle un autre
outil. Aucun service à part n'a besoin d'interroger l'API REST en boucle. Quelques usages :

- à la clôture d'un sprint, publier sa vélocité dans le canal Slack de l'équipe ;
- quand un défaut est accepté, créer le ticket Jira correspondant ;
- quand une release est activée, ouvrir une demande de changement ServiceNow avec ses dates.

Les hooks font partie des [extensions de scripts](/fr/integrations/scripting/), actives seulement quand
`KANOP_SCRIPTING_DIR` est défini.

## Publier la vélocité dans Slack à la clôture d'un sprint

L'équipe Paiements veut voir le résultat de chaque sprint dans son canal Slack, sans que personne ait à l'y
recopier. Créez un compte Kanop `slack-bot` et ajoutez-le au projet `PAY`, avec n'importe quel rôle qui peut lire le
projet. Côté Slack, créez une application dont le jeton de bot a le droit de publier dans le canal.

Dans `kanop-scripting.json`, autorisez l'hôte de l'API Slack et déclarez le secret. Sa valeur vient de
l'environnement du processus Kanop :

```json title="config/kanop-scripting.json"
{
  "http": { "allowedHosts": ["slack.com"] },
  "secrets": { "SLACK_BOT_TOKEN": ["slack.com"] }
}
```

```bash
export KANOP_SCRIPT_SECRET_SLACK_BOT_TOKEN=...   # le jeton du bot, depuis votre coffre de secrets
```

Le fichier du hook nomme l'événement, le compte sous lequel tourne le script, et le script :

```json title="config/hooks/sprint-closed-slack.json"
{
  "name": "sprint-closed-slack",
  "on": "sprint.closed",
  "mode": "async",
  "runAs": "slack-bot",
  "filter": { "projectKeys": ["PAY"] },
  "retry": { "max": 5, "backoffSeconds": 60 },
  "script": { "file": "sprint-closed-slack.mjs" }
}
```

```js title="config/scripts/sprint-closed-slack.mjs"
export default function (input, kanop) {
  const project = kanop.projects.get(input.projectKey);
  const { index, velocity, capacity } = input.sprint;
  const response = kanop.http.request({
    method: 'POST',
    url: 'https://slack.com/api/chat.postMessage',
    body: { channel: '#payments', text: `${project.name} : sprint ${index} clôturé, ${velocity} points sur ${capacity}` },
    auth: { secret: 'SLACK_BOT_TOKEN' },
  });
  if (response.status !== 200 || !response.body.ok) {
    throw new Error(`Slack answered ${response.status}`);
  }
}
```

Cliquez sur **Recharger** dans **Paramètres → Instance → Scripts** (ou redémarrez Kanop), et vérifiez que
l'onglet **Fichiers** affiche le hook en OK. À partir de là, quand un sprint de `PAY` est clôturé, l'événement est mis en file
avec la modification elle-même, et le script s'exécute quelques secondes plus tard
(`kanop.scripting.poll-interval`, 2 s par défaut).

Quand le script lève une erreur, l'exécution échoue et repart plus tard, avec un délai qui s'allonge à chaque
fois. Après la dernière tentative, le travail passe à l'état Abandonné. L'onglet **Travaux** liste les travaux en
échec et abandonnés, chacun avec un bouton **Relancer**.

Le script ne voit jamais le jeton. Il nomme le secret, Kanop ajoute l'en-tête `Authorization: Bearer`, et si
la valeur revient dans une réponse ou une erreur, elle est remplacée par `[secret]`.

## Autres événements

Tous les événements listés sur la [page des scripts](/fr/integrations/scripting/#hooks-dévénements)
fonctionnent de la même façon. Pour ne réagir qu'aux stories qui passent à l'état Acceptée, filtrez sur le
nouvel état :

```json title="config/hooks/defect-to-jira.json"
{
  "name": "defect-to-jira",
  "on": "story.stateChanged",
  "mode": "async",
  "runAs": "jira-bot",
  "filter": { "projectKeys": ["PAY"], "to": ["ACCEPTED"] },
  "script": { "file": "defect-to-jira.mjs" }
}
```

```js title="config/scripts/defect-to-jira.mjs"
export default function (input, kanop) {
  const story = input.story;
  if (story.type !== 'DEFECT') {
    return;
  }
  const response = kanop.http.request({
    method: 'POST',
    url: 'https://jira.example.org/rest/api/2/issue',
    body: { fields: { project: { key: 'PAY' }, issuetype: { name: 'Bug' }, summary: story.name } },
    auth: { secret: 'JIRA_TOKEN' },
  });
  if (response.status !== 201) {
    throw new Error(`Jira answered ${response.status}`);
  }
  kanop.comments.add(input.projectKey, 'STORY', story.id, `Ticket Jira ${response.body.key}`);
}
```

Un script ne peut faire que ce que son compte `runAs` peut faire dans l'interface web : ici, `jira-bot` a
besoin d'un rôle projet qui permet de commenter.
