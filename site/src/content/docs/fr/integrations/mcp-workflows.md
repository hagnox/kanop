---
title: Scénarios MCP
description: Ce qu'un client MCP fait avec les outils de Kanop, et où s'appliquent les contrôles de droits.
---

Un client MCP appelle les outils listés sur la page [Serveur MCP](/fr/api/mcp/) au nom de l'utilisateur dont il
détient le jeton. Voici quelques demandes et les appels d'outils qu'elles déclenchent.

## Préparer un sprint

« Dans le projet SHOP, crée le sprint de la semaine prochaine dans la release en cours et planifie-y les trois
stories estimées les mieux classées. »

1. `list_projects` pour trouver l'identifiant de `SHOP`.
2. `list_releases`, puis `create_sprint` avec les dates.
3. `list_stories` sur le backlog, puis trois fois `plan_story`.

L'utilisateur du jeton doit être Product Owner ou Scrum Master de `SHOP`. Sinon `create_sprint` renvoie un
résultat d'erreur avec le code `FORBIDDEN`, et rien n'est créé.

## Trier le bac à sable

« Liste les stories suggérées de SHOP qui parlent de paiement, accepte-les et estime chacune à 3 points. »

Le client appelle `list_stories`, puis `accept_story` et `estimate_story` pour chaque story. Seul le Product
Owner accepte ; le Product Owner, le Scrum Master et les membres de l'équipe estiment. Un Scrum Master ou un
membre de l'équipe qui n'est pas aussi Product Owner reçoit une erreur à l'acceptation : les rôles se
comportent exactement comme dans l'interface.

## Résumé du daily

« Que reste-t-il dans le sprint en cours de SHOP, qui travaille sur quoi, et le burndown est-il dans les
temps ? »

Le client appelle `list_sprints`, `list_sprint_tasks` et `get_sprint_report`. Les trois ne font que lire : le
jeton d'une partie prenante suffit.

## Répondre à une discussion

« Montre-moi les commentaires de la story 57 de SHOP, réponds que le correctif est en revue, et suis la
story. »

Le client appelle `list_comments` avec le type de cible `STORY`, puis `add_comment` et `follow_story`. Le
commentaire est publié au nom de l'utilisateur du jeton et les abonnés de la story le reçoivent par e-mail.
Seul ce même utilisateur peut ensuite le modifier avec `update_comment`.

## Limiter les droits du client

- Créez un jeton par client, avec la seule portée `kanop.mcp` et l'expiration la plus courte possible.
- Pour un client qui ne fait que lire, créez un jeton en lecture seule limité aux projets dont il a besoin
  (voir [Jetons](/fr/administration/tokens/#niveau-daccès-et-projets)).
- Révoquez le jeton dans **Paramètres → Mon compte → Jetons d'accès** dès que le client ne sert plus.
