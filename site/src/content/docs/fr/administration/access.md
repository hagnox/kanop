---
title: Accès
description: Activer ou désactiver les jetons d'accès personnels et le serveur MCP pour toute l'instance.
---

Dans **Paramètres → Instance → Accès**, les administrateurs choisissent comment les scripts et les clients
externes peuvent se connecter à Kanop. Ces réglages préservent l'accès à l'application web.

![Page Accès : jetons d'accès personnels et serveur MCP, tous deux allumés, avec le nombre de jetons actifs](../../../../assets/screenshots/fr/light/access.png)

| Option | Accès bloqués si désactivée | Accès maintenus |
| --- | --- | --- |
| Jetons d'accès personnels | l'API REST et la ligne de commande, quel que soit le jeton, et les clients MCP qui utilisent un jeton personnel | l'application web, les clients MCP connectés par OAuth, le provisionnement SCIM |
| Serveur MCP | tous les clients MCP, avec un jeton personnel comme avec OAuth, et la ligne de commande, qui passe par le point d'accès MCP | l'application web, l'API REST, le provisionnement SCIM |

Avant de désactiver une option, vérifiez le nombre de jetons actifs concernés dans la fenêtre de confirmation.
Kanop conserve les jetons. Ceux qui sont encore valides fonctionnent à nouveau dès que vous réactivez l'option.

Une option ne se réactive que sur cette page, dans le navigateur, jamais avec un jeton ni depuis un client MCP :
un jeton divulgué ne peut donc pas rouvrir l'accès. Par MCP, un administrateur peut consulter les réglages et
désactiver une option.

:::note
Les deux options sont désactivées sur une nouvelle instance. Si vous mettez à jour une version antérieure
à l'introduction de ces réglages, les deux options restent activées.
:::

## Coupé par la configuration

Quand `KANOP_FORCE_PERSONAL_TOKENS_OFF` ou `KANOP_FORCE_MCP_OFF` vaut `true`, l'interrupteur affiche un cadenas
et la propriété qui le coupe, et ne peut pas être allumé ici (voir
[Configuration](/fr/administration/configuration/#accès-programmatique)). Une fois la propriété retirée et le serveur
redémarré, l'interrupteur revient à l'état qu'il avait sur la page.

## Ce que voient les utilisateurs

Tant que les jetons d'accès personnels sont coupés, la page [Jetons d'accès](/fr/user-guide/account/#jetons-daccès)
de chaque utilisateur indique que l'administrateur les a coupés, masque **Nouveau jeton** et marque les jetons
**Suspendu** ; ils peuvent encore être révoqués. Tant que le serveur MCP est coupé, cette page masque la configuration
des clients MCP.

Chaque changement est enregistré dans le [journal d'audit](/fr/administration/audit-log/) avec son origine :
l'application web, MCP ou la configuration.
