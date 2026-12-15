---
title: Un assistant MCP
description: Connecter un client MCP à Kanop pour résumer un sprint ou trier le bac à sable, dans la limite de vos droits.
---

Kanop expose le Model Context Protocol sur `/mcp`. Un client MCP connecté avec vos identifiants voit les outils
de Kanop et les appelle en votre nom : il peut faire ce que vous faites dans l'interface web, et rien d'autre.

## Connecter un client

Un administrateur active d'abord le serveur MCP, ainsi que les jetons d'accès personnels dont l'étape 1 a
besoin, dans **Paramètres → Instance → Accès** : les deux sont désactivés sur une nouvelle installation.

1. Ouvrez **Paramètres → Mon compte → Jetons d'accès** et créez un jeton avec la portée **MCP** et une expiration courte.
2. Le jeton n'est affiché qu'une fois, avec une configuration de client MCP prête à l'emploi. Copiez-la dans
   votre client :

```json
{
  "mcpServers": {
    "kanop": {
      "type": "http",
      "url": "https://kanop.example.org/mcp",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

Un client qui gère OAuth peut aussi se connecter sans copier de jeton, comme client public `kanop-mcp`, avec le flux
authorization code et PKCE. L'administrateur doit d'abord ajouter l'adresse de retour du
client à `KANOP_OAUTH_REDIRECT_URIS` (voir [Configuration](/fr/administration/configuration/)) ; par défaut,
seule `http://127.0.0.1:6274/oauth/callback` est acceptée. Voir [Jetons](/fr/administration/tokens/).

## Résumé du sprint avant le daily

Demande : « Que reste-t-il dans le sprint en cours de PAI, qui travaille sur quoi, et le burndown est-il dans
les temps ? »

Le client appelle `list_projects` pour trouver `PAI`, puis `list_sprints`, `list_sprint_tasks` et
`get_sprint_report`. Ces outils ne font que lire : le jeton d'une partie prenante suffit. La réponse vient des
mêmes données que le tableau des tâches et son graphique Temps restant.

![Tableau des tâches du sprint dont le résumé est tiré](../../../../assets/screenshots/fr/light/board.png)

## Trier le bac à sable

Demande : « Liste les stories suggérées de PAI qui parlent de remboursement, accepte-les et rattache-les à la
feature Remboursements. »

Le client appelle `list_stories` sur le bac à sable et `list_features`, puis `accept_story` et
`update_story`. Seule la Product Owner peut accepter une story : avec le jeton d'un membre de l'équipe,
`accept_story` renvoie une erreur et rien ne change.

## Répondre dans une discussion

Demande : « Montre-moi les commentaires de PAI-4, réponds que la référence du mandat est dans le PDF, et suis
la story. »

Le client appelle `list_comments`, `add_comment`, puis `follow_story`. Le commentaire est publié sous votre
nom, et les abonnés reçoivent un e-mail.

## Limiter les droits du client

- Donnez à chaque client son propre jeton, avec la seule portée MCP et l'expiration la plus courte possible.
- Pour un client qui ne fait que lire, réglez l'**Accès** du jeton sur **Lecture seule** et limitez-le aux
  projets dont il a besoin.
- Révoquez le jeton dans **Paramètres → Mon compte → Jetons d'accès** quand vous n'utilisez plus le client.

La liste complète des outils est sur la page [Serveur MCP](/fr/api/mcp/). D'autres demandes sont dans
[Scénarios MCP](/fr/integrations/mcp-workflows/).
