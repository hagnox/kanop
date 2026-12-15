---
title: Intégrations
description: Les interfaces qui relient Kanop au reste de vos outils.
---

Choisissez l'interface en fonction de la tâche à automatiser ou du service à connecter.

| Interface | Usage courant |
| --- | --- |
| [API REST](/fr/api/rest/) | Rapports, mises à jour en masse et tâches de CI avec un jeton d'accès personnel |
| [Serveur MCP](/fr/api/mcp/) | Consulter ou modifier un projet depuis un client MCP |
| [Client en ligne de commande](/fr/api/cli/) | Utiliser les outils MCP depuis un terminal ou un script shell |
| [Authentification unique OIDC et SAML2](/fr/integrations/identity-providers/) | Se connecter avec le compte de l'entreprise |
| [Extensions de scripts](/fr/integrations/scripting/) | Réagir aux événements, traiter des webhooks ou planifier des tâches |

Toute intégration agit en tant qu'utilisateur Kanop et passe par les mêmes contrôles de droits que
l'interface web. Pour automatiser une tâche, créez un compte dédié, par exemple `ci-bot`, et attribuez-lui le rôle
nécessaire dans le projet. Si vous appelez l'API REST, créez le jeton depuis ce compte.
Pour une extension de script, indiquez le compte dans le fichier de configuration.

Sur une nouvelle instance, un administrateur doit activer les [accès](/fr/administration/access/)
dans **Paramètres → Instance → Accès**. Activez les jetons d'accès personnels pour les appels REST
et le serveur MCP pour les clients OAuth qui utilisent MCP. Le client en ligne de commande et les
clients MCP qui utilisent un jeton personnel exigent les deux options.

Pour préparer vos premiers appels, consultez les [exemples avec curl](/fr/integrations/rest-recipes/)
ou les [scénarios MCP](/fr/integrations/mcp-workflows/).
