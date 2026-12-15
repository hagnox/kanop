---
title: Rôles projet depuis un IDM ou un PAM
description: Des mappings des membres qui transforment les équipes définies dans un IDM, un PAM ou des groupes d'annuaire en membres des projets Kanop.
sidebar:
  label: Rôles depuis un IDM ou un PAM
---

Beaucoup d'entreprises définissent déjà qui appartient à quelle équipe, dans un IDM, un PAM ou des groupes
d'annuaire. Un mapping des membres lit cette définition et aligne sur elle l'onglet Membres de chaque projet
Kanop. Les mappings font partie des [extensions de scripts](/fr/integrations/scripting/), actives seulement
quand `KANOP_SCRIPTING_DIR` est défini.

## Quand un mapping s'exécute

- `login` : à chaque connexion par authentification unique, le script reçoit les claims OIDC ou les attributs
  SAML de l'utilisateur et renvoie ses appartenances. Les droits sont corrects dès la première connexion.
- `schedule:<cron>` : le script interroge l'IDM ou le PAM et renvoie les appartenances de tous les
  utilisateurs.

Un mapping peut avoir les deux déclencheurs.

## Le script dit ce qui doit être, Kanop l'applique

Le script renvoie les appartenances attendues, `{memberships: [{user, projectKey, roles}]}`. Kanop les compare
à celles que le mapping gère déjà, puis ajoute, modifie ou retire ce qui diffère.

Un mapping planifié, pour un IDM dont les groupes s'appellent `team-<clé du projet>` :

```json title="config/kanop-scripting.json"
{
  "http": { "allowedHosts": ["idm.example.org"] },
  "secrets": { "IDM_TOKEN": ["idm.example.org"] }
}
```

Un IDM de votre propre réseau va sous `internalHosts` plutôt que sous `allowedHosts`, voir
[Extensions de scripts](/fr/integrations/scripting/).

```json title="config/mappings/idm-teams.json"
{
  "name": "idm-teams",
  "description": "Équipes projet depuis l'IdM, toutes les 30 minutes",
  "triggers": ["schedule:0 */30 * * * *"],
  "script": { "file": "idm-teams.mjs" }
}
```

```js title="config/scripts/idm-teams.mjs"
export default function (input, kanop) {
  const response = kanop.http.request({
    method: 'GET',
    url: 'https://idm.example.org/api/groups?prefix=team-',
    auth: { secret: 'IDM_TOKEN' },
  });
  if (response.status !== 200) {
    throw new Error(`IdM answered ${response.status}`);
  }
  const memberships = [];
  for (const group of response.body) {
    const projectKey = group.name.replace('team-', '').toUpperCase();
    for (const login of group.members) {
      memberships.push({
        user: { username: login },
        projectKey,
        roles: group.owners.includes(login) ? ['PRODUCT_OWNER'] : ['TEAM_MEMBER'],
      });
    }
  }
  return { memberships };
}
```

Le jeton de l'IDM vient de `KANOP_SCRIPT_SECRET_IDM_TOKEN`. Un utilisateur est désigné par `{username}`, par
`{issuer, subject}` pour une identité liée au compte, ou par `{email}`. Un e-mail ne correspond qu'à l'adresse
que le fournisseur d'identité a affirmée pour une identité liée (voir
[Mappings des membres](/fr/integrations/scripting/#mappings-des-membres)). Les utilisateurs inconnus de Kanop
sont ignorés.

Un mapping à la connexion, pour un claim `groups` dont les valeurs ressemblent à `kanop:PAY:TEAM_MEMBER` :

```json title="config/mappings/sso-groups.json"
{
  "name": "sso-groups",
  "triggers": ["login"],
  "script": { "file": "sso-groups.mjs" }
}
```

```js title="config/scripts/sso-groups.mjs"
export default function (input) {
  const memberships = [];
  for (const group of input.claims.groups ?? []) {
    const match = /^kanop:([A-Z0-9]+):([A-Z_+]+)$/.exec(group);
    if (match) {
      memberships.push({ user: { username: input.user.username }, projectKey: match[1], roles: match[2].split('+') });
    }
  }
  return { memberships };
}
```

À la connexion, le script ne peut renvoyer que les appartenances de l'utilisateur qui se connecte ; les
entrées des autres sont ignorées. Si le script échoue ou dure plus de 5 secondes, l'utilisateur se connecte
quand même et ses appartenances restent inchangées.

## Vérifier avant d'appliquer

Dans **Paramètres → Instance → Scripts**, l'onglet **Mappings** propose une **Simulation** pour chaque mapping
planifié. Elle montre ce que le mapping ajouterait, modifierait, retirerait, ignorerait ou signalerait en
conflit, et si le garde-fou des retraits décrit plus bas l'arrêterait. **Appliquer** l'exécute ensuite pour de
bon. Le script d'un administrateur fait la même chose avec `POST /api/v1/admin/scripting/mappings/{name}/dry-run` et `.../run`. Avec
`"dryRun": true` dans le fichier du mapping, ses exécutions sont seulement enregistrées, jamais appliquées.

## Règles

- Un mapping ne touche qu'aux appartenances qu'il a créées. Kanop note pour chaque appartenance si elle a été
  posée à la main ou par quel mapping. Un utilisateur qui a déjà une appartenance dans le projet, posée à la
  main ou par un autre mapping, est signalé en conflit et laissé tel quel.
- L'onglet **Membres** affiche **Géré par** et le nom du mapping à côté de ces membres. Personne ne peut changer leurs
  rôles ni les retirer à la main, ni depuis l'interface web, ni par l'API REST, ni par les outils MCP.
  Supprimer le fichier du mapping les transforme en appartenances ordinaires.
- Chaque entrée doit donner l'un des ensembles de rôles que propose l'onglet Membres. Les entrées avec un
  autre ensemble de rôles, pour le propriétaire du projet, pour une partie prenante d'un projet public ou pour
  un projet archivé sont écartées. Les projets inconnus sont ignorés. Un projet garde toujours un Product
  Owner.
- Scrum Master et Membre de l'équipe sont des rôles d'équipe : un mapping qui en donne un dans un projet
  le donne dans tous les projets de l'équipe de ce projet. Dans l'exemple ci-dessus, un `TEAM_MEMBER` de
  `team-pay` rejoint aussi les autres projets de l'équipe qui possède PAY. Product Owner et Partie prenante
  restent sur ce seul projet.
- Si une seule entrée est invalide, ou si le script échoue, rien n'est appliqué.
- Le garde-fou des retraits arrête une exécution qui retirerait plus de 20 % et plus de 5 des appartenances
  du mapping, par exemple quand l'IDM renvoie une liste vide. Changez les limites avec
  `"maxRemovals": {"percent": 50, "count": 10}`, ou coupez le garde-fou avec `-1`.
- Un script de mapping s'exécute sans identité Kanop : il ne peut ni lire ni modifier les données de Kanop,
  seulement appeler les hôtes autorisés et renvoyer sa liste. Kanop applique lui-même cette liste, ce qui
  n'est acceptable que parce que les fichiers de mapping viennent du dossier de configuration.

Les mappings remplissent des projets existants ; ils ne créent pas de projets, et `createProjects: true` est
refusé. Sans scripts,
l'[exemple de constitution d'une équipe](/fr/integrations/rest-recipes/#constituer-une-équipe-à-partir-dune-liste)
fait la même chose depuis un job externe, avec un jeton de Scrum Master.
