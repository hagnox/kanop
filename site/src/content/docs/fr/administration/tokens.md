---
title: Jetons
description: Clé de signature, jetons d'accès personnels et client OAuth des clients MCP.
---

Kanop émet deux sortes de jetons. Les jetons d'accès personnels sont créés par chaque utilisateur et servent
aux scripts, à la ligne de commande et aux clients MCP. Les jetons d'accès OAuth sont remis aux clients MCP qui
connectent l'utilisateur par son navigateur. Kanop signe les deux avec la clé de `KANOP_JWT_KEYSTORE`
(PKCS#12, alias `kanop`).

## Clé de signature et émetteur

| Variable | Obligatoire | Rôle |
| --- | --- | --- |
| `KANOP_JWT_KEYSTORE` | oui | keystore PKCS#12 qui contient la clé de signature sous l'alias `kanop`, par exemple `file:/run/kanop/kanop.p12` |
| `KANOP_JWT_KEYSTORE_PASSWORD` | avec le keystore | mot de passe du keystore |
| `KANOP_ISSUER` | non | émetteur inscrit dans les jetons ; vaut par défaut `KANOP_PUBLIC_URL` |
| `KANOP_OAUTH_REDIRECT_URIS` | pour les clients MCP qui passent par OAuth | adresses de retour du client `kanop-mcp`, voir [plus bas](#client-oauth-pour-les-clients-mcp) |

Sans keystore, Kanop refuse de démarrer. En développement seulement, hors du profil `prod`,
`KANOP_JWT_ALLOW_GENERATED_KEY=true` lui fait générer une clé en mémoire, perdue à chaque redémarrage. Toutes les
variables sont listées dans [Configuration](/fr/administration/configuration/).

:::caution
Conservez le keystore d'un redémarrage à l'autre et entre instances : une nouvelle clé invalide tous les jetons
en circulation. Qui détient le keystore et son mot de passe peut signer des jetons pour n'importe quel
utilisateur : rangez-les avec vos autres secrets.
:::

L'émetteur ne vient jamais de la requête et les documents de découverte l'affichent toujours :
`KANOP_PUBLIC_URL` doit donc être l'adresse qu'utilisent les clients OAuth.

## Où fonctionne chaque jeton

Un jeton n'atteint un point d'accès que par sa portée :

| Jeton | `/mcp` | `/api/v1` | `/scim/v2` |
| --- | --- | --- | --- |
| Jeton d'accès personnel avec `kanop.mcp` | oui | non | non |
| Jeton d'accès personnel avec `kanop.api` | non | oui | non |
| Jeton d'accès personnel avec `kanop.scim` | non | non | oui |
| Jeton d'accès OAuth du client `kanop-mcp` | oui | non | non |
| Jeton d'identité (ID token) | non | non | non |

Un jeton qui a à la fois `kanop.mcp` et `kanop.api` fonctionne sur les deux. Le client `kanop-mcp`, seul client
OAuth livré avec Kanop, obtient `openid`, `profile` et `kanop.mcp`, jamais `kanop.api`. Le serveur SCIM refuse tout
jeton sans `kanop.scim`, voir [Provisionnement](/fr/administration/provisioning/).

Un jeton n'ouvre pas de session, et certaines actions en demandent une. Un jeton ne peut pas créer de jetons,
changer l'e-mail du compte, ni lier ou délier une identité : cela se fait dans le navigateur.

Les administrateurs peuvent couper les jetons d'accès personnels ou le serveur MCP pour toute l'instance, voir
[Accès](/fr/administration/access/).

## Jetons d'accès personnels

Chaque utilisateur crée ses jetons sur la page **Jetons d'accès** de ses paramètres, voir
[Votre compte](/fr/user-guide/account/#jetons-daccès). Un jeton a un nom, une date d'expiration et une ou
plusieurs portées :

| Portée | Donne accès à |
| --- | --- |
| `kanop.mcp` | le point d'accès MCP `/mcp` |
| `kanop.api` | l'API REST sous `/api/v1` et la ligne de commande |
| `kanop.scim` | le serveur SCIM `/scim/v2`, pour un annuaire qui provisionne les comptes ; administrateurs seulement |

![Page Jetons d'accès : deux jetons actifs, l'un pour l'API REST, l'autre pour MCP](../../../../assets/screenshots/fr/light/access-tokens.png)

Le jeton n'est affiché qu'une fois, à sa création : Kanop ne le garde pas et ne peut pas le réafficher.

| Limite | Valeur |
| --- | --- |
| Expiration | obligatoire, 30 jours par défaut, 365 jours au plus |
| Jetons actifs par utilisateur | 20 |
| Nom | 100 caractères |
| Projets par jeton | 100 |

### Niveau d'accès et projets

Un jeton peut faire moins que son propriétaire. À sa création, **Accès** et **Projets** restreignent ce qu'il
peut faire :

- **Accès** : **Lecture et écriture**, par défaut, ou **Lecture seule**. Un jeton en lecture seule lit ce que
  son propriétaire peut lire, et toute modification lui est refusée.
- **Projets** : tous vos projets, par défaut, ou une liste. Un projet hors de la liste se comporte comme s'il
  n'existait pas. Un jeton limité à des projets ne peut créer ni projet ni équipe.

![Fenêtre de création d'un jeton : accès en lecture seule et un projet choisi](../../../../assets/screenshots/fr/light/token-create.png)

Ces limites n'ajoutent jamais de droits : dans chaque projet, le jeton n'a que les rôles de son propriétaire.
Un jeton sur tous les projets atteint aussi ceux que son propriétaire rejoindra plus tard.

La ligne **Limites** de chaque jeton de la liste indique son accès et ses projets, les projets archivés étant
signalés. Un projet que le propriétaire ne peut plus lire sort de la liste. Quand il n'en reste aucun, la ligne
indique **Plus aucun projet** et le jeton n'atteint plus rien.

Un jeton `kanop.scim` agit sur les comptes, pas sur les projets : il lit et écrit toujours, ne peut pas être
limité à des projets, et sa ligne **Limites** indique **Comptes (SCIM)**. Les jetons d'accès OAuth lisent et écrivent
sur tous les projets de leur propriétaire.

### Quand un jeton cesse de fonctionner

Un jeton d'accès personnel cesse de fonctionner quand il expire, quand son propriétaire le révoque, quand le
mot de passe du propriétaire est changé ou réinitialisé, ou quand un administrateur désactive le compte. Les
jetons d'accès personnels sont gardés en base de données et survivent aux redémarrages.

Un administrateur peut aussi révoquer tous les jetons d'un utilisateur :

```bash
curl -X DELETE -H "Authorization: Bearer $TOKEN" \
  https://kanop.example.org/api/v1/users/42/tokens
```

L'outil MCP `revoke_user_tokens` fait de même pour un administrateur. Un client peut révoquer le jeton même
avec lequel il appelle, par exemple pour se déconnecter : `kanop logout` le fait, tout comme l'outil MCP
`revoke_current_token`, qui fonctionne quelles que soient les limites du jeton. Les autres jetons de l'utilisateur
sont gardés.

`GET /api/v1/me/tokens/current` et l'outil MCP `get_current_token` renvoient les limites du jeton qui fait
l'appel.

## Client OAuth pour les clients MCP

Les clients MCP qui gèrent OAuth utilisent le client public `kanop-mcp`, avec le flux du code d'autorisation
et PKCE, et les portées `openid profile kanop.mcp`. Listez l'adresse de retour de chaque client dans
`KANOP_OAUTH_REDIRECT_URIS`, séparées par des virgules, et redémarrez Kanop. La variable remplace la valeur par
défaut : gardez `http://127.0.0.1:6274/oauth/callback` dans la liste si des utilisateurs se servent aussi du
MCP Inspector :

```properties
KANOP_OAUTH_REDIRECT_URIS=http://127.0.0.1:6274/oauth/callback,https://client.example.org/oauth/callback
```

Les documents de découverte sont servis sous `/.well-known/`.

Un jeton d'accès OAuth dure 15 minutes. Kanop n'émet pas de jeton de rafraîchissement, puisque tous les
clients sont publics : quand le jeton expire, le client demande une nouvelle autorisation, sans rien demander à
l'utilisateur tant que sa session de navigateur dure.

Kanop garde en mémoire la liste des autorisations OAuth et y vérifie chaque jeton. Changer ou réinitialiser un
mot de passe, ou désactiver le compte, retire tout de suite les autorisations de l'utilisateur, et réactiver le
compte n'en rend aucune. Après un redémarrage, la liste est vide : chaque client OAuth demande donc une nouvelle
autorisation.
