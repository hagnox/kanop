---
title: Journal d'audit
description: L'enregistrement des connexions, des jetons d'accès, des modifications de comptes et des appartenances d'une instance, pour les administrateurs.
---

Le journal d'audit enregistre qui a fait quoi sur les comptes et les accès d'une instance. Il répond à des
questions comme « qui a nommé cette personne administrateur ? » ou « d'où viennent ces connexions échouées ? ».
Kanop enregistre les événements au fil de l'eau et les garde pendant la durée de [conservation](#conservation).

## Ce qui est enregistré

| Domaine | Événements |
| --- | --- |
| Connexion | connexions par mot de passe ou par authentification unique, réussies ou échouées, et déconnexions |
| Jetons d'accès | un jeton d'accès personnel créé, avec ses portées et sa durée, ou révoqué ; tous les jetons d'un compte révoqués par un administrateur |
| Comptes | un compte créé, modifié, activé, désactivé ou dont l'inscription est validée ; le droit d'administration donné ou retiré ; un mot de passe défini par un administrateur |
| Équipes | un membre ajouté ou son rôle changé, un membre retiré, le propriétaire changé |
| Projets | un membre ajouté ou ses rôles changés, un membre retiré, un projet [exporté](/fr/user-guide/projects-and-roles/#exporter) ou importé |
| Scripts | les scripts rechargés |
| [Accès](/fr/administration/access/) | les jetons d'accès personnels ou le serveur MCP allumés ou coupés, avec la source : l'application web, MCP ou la configuration |
| [Assistant](/fr/administration/assistant/) | ses réglages modifiés, le consentement à l'envoi du contenu des projets donné |
| Journal d'audit | un export, avec son format et ses filtres ; la conservation modifiée ; les anciens événements purgés, avec leur nombre |

Chaque événement porte sa date, l'acteur, l'action, le résultat (réussite ou échec), la cible avec son nom à ce
moment-là, un court détail et l'adresse du client. Une modification qui ne change rien, comme enregistrer un
compte tel quel, ne laisse pas d'événement.

La personnalisation et les fournisseurs de connexion ne figurent pas dans le journal : ils se
règlent dans des fichiers sur le serveur, pas dans Kanop.

### Connexions échouées

Une connexion échouée garde le nom saisi, même si aucun compte ne le porte, et la raison dans le détail : un
mauvais mot de passe ou un compte désactivé, ou l'erreur du fournisseur d'authentification unique. Les
tentatives refusées par la [limitation des connexions](/fr/administration/configuration/#tentatives-de-connexion)
ne sont pas enregistrées, pour qu'un afflux de tentatives n'enterre pas les autres événements. Lier une
identité d'authentification unique à un compte n'est pas une connexion et n'est pas enregistré non plus.

Les mots de passe, les jetons et les assertions d'authentification unique ne sont jamais enregistrés. Le seul
texte libre est le nom saisi lors d'une connexion échouée, coupé à 100 caractères : un mot de passe tapé par
erreur dans le champ du nom d'utilisateur s'y retrouve.

### Adresse du client

L'adresse du client est celle qui se connecte à Kanop. Derrière un reverse proxy, réglez
`KANOP_FORWARD_HEADERS=native` (voir [Déploiement](/fr/administration/deployment/#derrière-un-reverse-proxy)),
sinon chaque événement montre l'adresse du proxy.

## Consulter le journal

Les administrateurs ouvrent **Paramètres → Instance → Journal d'audit**. Les événements les plus récents
viennent en premier, 20 par page.

![Page Journal d'audit : des connexions, dont une échouée avec sa raison, un jeton créé, un compte créé et un membre ajouté à un projet, avec leurs acteurs et leurs adresses, sous le bouton Exporter](../../../../assets/screenshots/fr/light/audit-log.png)

Les filtres se combinent :

- **Acteur** : l'identifiant exact de l'acteur, sans tenir compte de la casse. Une connexion échouée se
  retrouve par le nom saisi.
- **Action** et **Résultat**.
- **Du** et **Au** : des jours, inclus tous les deux, dans le fuseau horaire de `KANOP_REPORTS_TIME_ZONE`, ou celui du
  serveur s'il est vide (voir [Configuration](/fr/administration/configuration/#autres-réglages)).

## Export

**Exporter**, en haut de la page, télécharge tous les événements qui correspondent aux filtres, pas seulement la
page affichée, dans un fichier CSV ou JSON nommé `kanop-audit-<date>`. Les deux contiennent les champs de l'API
décrite plus bas, les événements les plus récents en premier. Chaque export est lui-même enregistré dans le
journal.

Le fichier CSV est en UTF-8, avec une ligne d'en-tête et des virgules. Une cellule qui commence par `=`, `+`,
`-`, `@`, une tabulation ou un saut de ligne reçoit un `'` en tête, pour qu'un tableur l'affiche comme du texte
et ne l'exécute jamais comme une formule : le nom saisi lors d'une connexion échouée peut venir de n'importe
qui. Un détail comme `-1 day` se lit donc `'-1 day` dans le fichier.

Si un export échoue en cours de route, le fichier est tronqué, et un fichier JSON ne se lit alors plus.
Téléchargez-le de nouveau plutôt que de l'utiliser.

## Conservation

Kanop garde les événements 365 jours par défaut. La section **Conservation**, en bas de la page, règle le
nombre de jours conservés, de 30 à 3650. Au démarrage puis toutes les heures, Kanop supprime les événements plus
anciens et enregistre combien il en a supprimé.

:::caution
Une conservation plus courte supprime définitivement des événements à la purge suivante, dans l'heure :
exportez-les d'abord si vous en avez besoin.
:::

## API, MCP et ligne de commande

Seuls les administrateurs lisent le journal : `GET /api/v1/admin/audit-events`, l'outil MCP
`list_audit_events`, ou la [ligne de commande](/fr/api/cli/) :

```bash
kanop audit-event list --actor sofia.almeida --outcome FAILURE --from 2026-11-01
```

Les paramètres sont `from` et `to` (`yyyy-MM-dd`), `actor`, `action`, `outcome`, `page` (à partir de 0) et
`size` (1 à 100, 20 par défaut). La réponse contient une page d'événements et le total :

```json
{
  "items": [
    {
      "id": 3,
      "occurredAt": "2026-11-20T09:29:00Z",
      "actorId": null,
      "actorName": "sofia.almeida",
      "action": "SIGN_IN",
      "outcome": "FAILURE",
      "targetType": null,
      "targetId": null,
      "targetLabel": null,
      "detail": "password: BAD_CREDENTIALS",
      "ipAddress": "203.0.113.24"
    }
  ],
  "total": 1
}
```

`actorId` vaut `null` quand l'acteur n'a pas de compte, comme pour une connexion échouée, ou quand son compte a été
supprimé depuis ; `actorName` garde le nom. La purge n'a pas d'acteur.

L'export accepte les mêmes filtres et `format` (`CSV` ou `JSON`). Il envoie le fichier au fil de la lecture des
événements, quel que soit leur nombre :

```bash
curl -H "Authorization: Bearer $KANOP_TOKEN" -o audit.csv \
  "https://kanop.example.org/api/v1/admin/audit-events/export?format=CSV&from=2026-11-01"
```

L'outil MCP `export_audit_events` et la ligne de commande renvoient le document lui-même, jusqu'à 10000
événements. Au-delà, ils répondent `EXPORT_TOO_LARGE` : réduisez la période ou resserrez les filtres.

```bash
kanop audit-event export --format CSV --from 2026-11-01 > audit.csv
kanop audit-event export --format JSON --from 2026-11-01 --json > audit.json
```

La conservation se lit et se règle avec `GET` et `PUT /api/v1/admin/audit-settings`
(`{"retentionDays": 90}`), les outils MCP `get_audit_settings` et `update_audit_settings`, ou
`kanop audit-setting get` et `kanop audit-setting update --retention-days 90`.

Tout autre utilisateur qu'un administrateur reçoit 403.
