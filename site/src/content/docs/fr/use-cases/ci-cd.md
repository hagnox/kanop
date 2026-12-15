---
title: Intégration CI/CD
description: Un pipeline de build déclare des défauts, ferme des tâches et commente des stories par l'API REST.
---

L'équipe Paiements veut que son pipeline rende compte dans Kanop : un défaut quand le build de nuit échoue, un
commentaire sur la story quand elle arrive en recette, et la tâche fermée une fois le déploiement fait.

## Donner au pipeline son propre compte

1. Demandez à un administrateur de créer un compte pour le pipeline, par exemple `ci-bot`, avec **Nouvel
   utilisateur** dans **Paramètres → Instance → Utilisateurs** : l'inscription libre est désactivée tant que le
   serveur ne l'active pas.
2. Donnez-lui le rôle dont il a besoin dans le projet. Une partie prenante (projets privés seulement) peut créer
   des stories et commenter. Pour fermer des tâches dont d'autres sont responsables, il doit être Scrum Master ou Product Owner : un
   membre de l'équipe ne modifie que les tâches qu'il a créées, celles dont il est responsable, ou celles qui n'ont
   pas encore de responsable.
3. Vérifiez avec l'administrateur que les jetons d'accès personnels sont activés dans
   **Paramètres → Instance → Accès** : ils sont désactivés sur une nouvelle installation. Connectez-vous ensuite
   en `ci-bot`, ouvrez **Paramètres → Mon compte → Jetons d'accès** et créez un jeton avec la portée **API REST**. Choisissez
   une expiration qui suit votre rotation, 365 jours au plus.
4. Copiez le jeton tout de suite, car il n'est affiché qu'une fois, et rangez-le dans les secrets du système de
   CI, par exemple `KANOP_TOKEN`.

![Page Jetons d'accès avec un jeton de CI et un jeton MCP](../../../../assets/screenshots/fr/light/access-tokens.png)

Vérifiez le jeton depuis un terminal, avec sa valeur dans `TOKEN`, avant de l'utiliser dans un pipeline. La réponse liste les projets de
`ci-bot` avec leur `id`, que les appels ci-dessous utilisent ; 401 signifie que le jeton n'a pas été copié en
entier, 403 `PERSONAL_TOKENS_DISABLED` que les jetons sont encore désactivés.

```bash
curl -sS -H "Authorization: Bearer $TOKEN" https://kanop.example.org/api/v1/projects
```

Le jeton peut faire ce que `ci-bot` peut faire dans ses projets, rien de plus. Il cesse de fonctionner à son
expiration, quand il est révoqué, ou quand le mot de passe de `ci-bot` change.

## Déclarer un défaut quand le build de nuit échoue

Dans un workflow GitHub Actions, ajoutez une étape qui ne s'exécute qu'en cas d'échec. Le projet 3 est
l'identifiant renvoyé par `GET /api/v1/projects`. Tous les exemples prennent l'adresse de Kanop dans `KANOP` et le jeton dans
`TOKEN`.

```yaml
- name: File a Kanop defect
  if: failure()
  env:
    KANOP: https://kanop.example.org
    TOKEN: ${{ secrets.KANOP_TOKEN }}
  run: |
    curl -sf -X POST "$KANOP/api/v1/projects/3/stories" \
      -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
      -d "{\"name\": \"Build ${GITHUB_RUN_NUMBER} failed\", \"type\": \"DEFECT\", \"origin\": \"${GITHUB_REPOSITORY}\"}"
```

Le défaut arrive dans le bac à sable, où la Product Owner l'accepte ou le supprime. Deux stories d'un même
projet ne peuvent pas porter le même nom : le numéro d'exécution figure donc dans le nom.

## Commenter quand une story arrive en recette

```bash
curl -sf -X POST "$KANOP/api/v1/projects/3/stories/57/comments" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"body": "Déployé en recette par le pipeline 1290.\nhttps://staging.example.org"}'
```

Les abonnés de la story reçoivent le commentaire par e-mail.

## Fermer la tâche après le déploiement

```bash
curl -sf -X PUT "$KANOP/api/v1/projects/3/tasks/118/state" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"state": "DONE"}'
```

L'appel ne fonctionne que pendant que le sprint de la tâche est en cours ; sinon il échoue avec 409
`SPRINT_NOT_IN_PROGRESS`. Quand la dernière tâche d'une story est terminée, la story l'est aussi, sauf si le projet
a désactivé cette préférence.

## Publier le burndown

Un job planifié peut envoyer les chiffres du sprint à un tableau de bord :

```bash
SPRINT=$(curl -sf -H "Authorization: Bearer $TOKEN" \
  "$KANOP/api/v1/projects/3/sprints?state=IN_PROGRESS" | jq '.[0].id')
curl -sf -H "Authorization: Bearer $TOKEN" "$KANOP/api/v1/projects/3/sprints/$SPRINT/report" \
  | jq -r '.days[] | [.date, .remaining, .ideal] | @csv'
```

D'autres appels : [Exemples d'intégration](/fr/integrations/rest-recipes/) et [API REST](/fr/api/rest/).
