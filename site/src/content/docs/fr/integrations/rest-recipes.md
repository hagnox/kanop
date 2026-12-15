---
title: Exemples d'intégration
description: Exemples curl sur l'API REST de Kanop pour la CI, les rapports et la mise en place d'équipe.
---

Demandez à un administrateur d'activer les jetons d'accès personnels, puis
[créez un jeton](/fr/api/rest/#sauthentifier-avec-un-jeton-daccès-personnel) de portée `kanop.api`.
Dans Bash, remplacez l'adresse d'exemple par celle de votre instance et collez le jeton à l'invite.
En CI, fournissez `TOKEN` à partir des secrets du pipeline.

```bash
export KANOP=https://kanop.example.org
read -rsp 'Jeton Kanop : ' TOKEN
printf '\n'
curl -fsS -H "Authorization: Bearer $TOKEN" "$KANOP/api/v1/projects"
```

Repérez l'identifiant `id` du projet dans la réponse. Remplacez `3` par cet identifiant dans les exemples
et adaptez les autres identifiants avant toute modification. Avec `-f`, curl renvoie un code de sortie
non nul pour une réponse HTTP 4xx ou 5xx. Configurez le pipeline pour arrêter l'étape en cas d'erreur.

## Ouvrir un défaut quand le build de nuit échoue

Ici, le jeton appartient à un compte `ci-bot`, membre de l'équipe du projet 3. Le défaut arrive dans le bac à
sable, où le Product Owner l'accepte ou l'écarte.

```bash
curl -sf -X POST "$KANOP/api/v1/projects/3/stories" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
        "name": "Nightly build failed on main",
        "type": "DEFECT",
        "description": "Pipeline 1287: integration tests failed. See the CI log.",
        "origin": "nightly CI"
      }'
```

L'appel répond 201 avec la nouvelle story, dont l'`uid` est le numéro affiché sur sa carte.

Dans un workflow GitHub Actions, le même appel devient une étape qui s'exécute quand le job échoue :

```yaml
- name: File a Kanop defect
  if: failure()
  env:
    TOKEN: ${{ secrets.KANOP_TOKEN }}
  run: |
    curl -sf -X POST "https://kanop.example.org/api/v1/projects/3/stories" \
      -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
      -d "{\"name\": \"Build ${GITHUB_RUN_NUMBER} failed\", \"type\": \"DEFECT\", \"origin\": \"${GITHUB_REPOSITORY}\"}"
```

Deux stories d'un même projet ne peuvent pas porter le même nom : la seconde est refusée avec 409
`STORY_NAME_TAKEN`. Mettez le numéro d'exécution dans le nom pour ouvrir une story par échec.

## Terminer une tâche depuis un script de déploiement

```bash
curl -sf -X PUT "$KANOP/api/v1/projects/3/tasks/118/state" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"state": "DONE"}'
```

L'utilisateur du jeton doit avoir le droit de modifier la tâche : son responsable, son créateur, le Product
Owner ou le Scrum Master. Tout membre de l'équipe peut aussi déplacer une tâche sans responsable, et il en
devient responsable. Dans un projet Scrum, le sprint doit être en cours, sinon l'appel échoue avec 409
`SPRINT_NOT_IN_PROGRESS`. Quand la dernière tâche d'une story est terminée, la story l'est aussi.

## Alimenter un tableau de bord avec le burndown du sprint

Trouvez le sprint en cours, puis lisez son rapport :

```bash
SPRINT=$(curl -sf -H "Authorization: Bearer $TOKEN" \
  "$KANOP/api/v1/projects/3/sprints?state=IN_PROGRESS" | jq '.[0].id')

curl -sf -H "Authorization: Bearer $TOKEN" \
  "$KANOP/api/v1/projects/3/sprints/$SPRINT/report" \
  | jq -r '.days[] | [.date, .remaining, .ideal, .doneTasks, .tasks] | @csv'
```

Chaque jour du rapport a `date`, `remaining`, `ideal`, `spent`, `tasks`, `doneTasks`, `stories`,
`doneStories`, `points` et `donePoints`. Le rapport de release (`GET .../releases/{id}/report`) donne le
périmètre, les points terminés, la capacité et la vélocité de chaque sprint.

## Exporter le backlog

```bash
curl -sf -H "Authorization: Bearer $TOKEN" "$KANOP/api/v1/projects/3/stories?bucket=BACKLOG" \
  | jq -r '.[] | [.uid, .name, .type, .state, .effort] | @csv' > backlog.csv
```

Les stories arrivent dans l'ordre du classement.

## Constituer une équipe à partir d'une liste

Avec le jeton d'un Scrum Master, ajoutez des personnes à un projet : cherchez chaque utilisateur par son nom,
puis donnez-lui ses rôles.

```bash
for login in alice bob carol; do
  id=$(curl -sf -H "Authorization: Bearer $TOKEN" "$KANOP/api/v1/users?query=$login" \
    | jq --arg u "$login" '.[] | select(.username == $u) | .id')
  curl -sf -X PUT "$KANOP/api/v1/projects/3/members/$id" \
    -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d '{"roles": ["TEAM_MEMBER"]}'
done
```

Les ensembles de rôles autorisés sont `["PRODUCT_OWNER"]`, `["SCRUM_MASTER"]`,
`["PRODUCT_OWNER", "SCRUM_MASTER"]`, `["TEAM_MEMBER"]` et `["STAKEHOLDER"]`, ce dernier sur les projets privés
uniquement.

## Commenter une story depuis la CI

Quand un pipeline déploie une story en recette, il peut l'annoncer dans un commentaire. Les abonnés de la
story en reçoivent le texte par e-mail.

```bash
curl -sf -X POST "$KANOP/api/v1/projects/3/stories/57/comments" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"body": "Deployed to staging in pipeline 1290.\nhttps://staging.example.org"}'
```

Le même appel fonctionne sur `/tasks/{id}/comments` et `/features/{id}/comments`. Tout membre du projet peut
commenter, parties prenantes comprises : un compte `ci-bot` partie prenante d'un projet privé suffit.

## Suivre une story avec un compte de service

Un compte de service peut suivre des stories pour que son adresse, une liste de diffusion d'équipe par
exemple, reçoive leurs notifications. Il peut aussi les suivre sans remplir sa boîte, en coupant les
notifications par e-mail :

```bash
curl -sf -X PUT "$KANOP/api/v1/projects/3/stories/57/follow" -H "Authorization: Bearer $TOKEN"

curl -sf -X PUT "$KANOP/api/v1/me/preferences" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"emailNotifications": false, "language": "fr"}'
```

`GET .../stories/57/followers` renvoie `count`, `following` (si l'utilisateur du jeton suit la story) et la
liste des abonnés.
