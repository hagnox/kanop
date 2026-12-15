---
title: Assistant
description: Relier l'assistant intégré à un fournisseur de modèles, consentir à l'envoi du contenu des projets, le limiter à certains projets et plafonner son usage.
---

L'assistant intégré répond aux questions sur un projet et prépare des modifications, avec les droits de la
personne qui l'utilise. Il lui faut un fournisseur de modèles, qu'un administrateur configure dans
**Paramètres → Instance → Assistant**. Une fois l'assistant activé, les utilisateurs l'ouvrent depuis la barre du
haut, voir [Assistant](/fr/user-guide/assistant/) dans le guide utilisateur.

La mise en place se fait en quatre étapes : choisissez le fournisseur et enregistrez, testez la connexion,
donnez le consentement, puis activez l'interrupteur **Activer l'assistant**. Un fournisseur qui exige une clé d'API demande
aussi une clé de chiffrement sur le serveur, voir [Clé d'API](#clé-dapi).

![Page Assistant : fournisseur Anthropic avec une clé enregistrée, deux projets autorisés, un plafond mensuel de 5 000 requêtes avec sa jauge, et le consentement donné pour l'hôte du fournisseur](../../../../assets/screenshots/fr/light/assistant.png)

## Fournisseur de modèles

| Fournisseur | URL de base | Clé d'API |
| --- | --- | --- |
| Compatible OpenAI | la racine de l'API, terminée par `/v1`, par exemple `https://api.openai.com/v1` ou un serveur local | facultative, les serveurs locaux n'en ont souvent pas |
| Anthropic | `https://api.anthropic.com`, ou l'adresse de votre proxy | obligatoire |
| Ollama (local) | le serveur Ollama, par exemple `http://ollama.internal:11434` | facultative, pour un proxy placé devant Ollama |

L'URL de base est en https. Le http simple n'est accepté que pour un serveur de votre propre réseau : Kanop le
refuse vers une adresse publique, pour qu'une clé ne traverse jamais internet en clair. Le modèle est le nom que le
fournisseur connaît, tel qu'il figure dans sa liste de modèles.

## Clé d'API

La clé ne peut qu'être écrite. Une fois enregistrée, la page affiche **Clé enregistrée** avec **Remplacer** et
**Supprimer la clé**, jamais la clé elle-même : l'API ne la renvoie pas, les journaux ne la contiennent pas et
MCP n'y a pas accès.

Kanop stocke la clé chiffrée avec `KANOP_ASSISTANT_ENCRYPTION_KEY`, ou avec `KANOP_SCM_ENCRYPTION_KEY` si la
première n'est pas définie (voir [Configuration](/fr/administration/configuration/)). Sans l'une ni l'autre,
Kanop ne peut pas enregistrer de clé d'API, et une valeur mal formée l'empêche de démarrer. Si la clé de
chiffrement change, la clé d'API enregistrée devient illisible : saisissez-la de nouveau.

Choisir un autre fournisseur, ou une URL de base sur un autre hôte, supprime la clé enregistrée au moment
d'enregistrer, sauf si vous saisissez la clé du nouveau. La page vous prévient avant.

## Tester la connexion

**Tester la connexion** demande au fournisseur s'il accepte la clé et propose le modèle, et affiche le résultat
à côté du bouton. Le test porte sur les réglages enregistrés : enregistrez d'abord vos modifications. Il n'envoie aucun
contenu de projet.

| Résultat | Que vérifier |
| --- | --- |
| La connexion fonctionne | rien |
| Le fournisseur a refusé la clé d'API | la clé, ou le fournisseur auquel elle appartient |
| Le fournisseur ne connaît pas ce modèle ou ce chemin | le nom du modèle et l'URL de base, avec `/v1` pour un fournisseur compatible OpenAI |
| Le fournisseur ne propose pas ce modèle | le nom du modèle |
| Le fournisseur est injoignable, ou n'a pas répondu à temps | l'URL de base, le réseau, un proxy ou un pare-feu |
| La connexion sécurisée au fournisseur a échoué | le certificat du fournisseur, ou le magasin de confiance du serveur |
| Le fournisseur a redirigé la requête | saisissez l'URL finale : les redirections ne sont pas suivies |
| La réponse du fournisseur n'est pas celle attendue | l'URL de base |
| Le fournisseur a refusé la requête | le statut et le code d'erreur affichés à la suite, souvent un quota ou une limite du compte |
| Le fournisseur n'a pas pu répondre | un incident chez le fournisseur : réessayez plus tard |

Quand le fournisseur répond par un statut HTTP ou un code d'erreur, ils s'affichent après le résultat. Le message
du fournisseur, lui, n'est jamais affiché, car certains fournisseurs y répètent la clé.

## Consentement et activation

:::caution
Quand quelqu'un utilise l'assistant, ses questions et le contenu des projets lu pour lui (stories, tâches,
commentaires, documents) sont envoyés au fournisseur. Vérifiez que c'est conforme aux règles de votre
organisation avant de donner le consentement.
:::

Avant d'activer l'interrupteur **Activer l'assistant**, un administrateur coche le consentement qui nomme
l'adresse du fournisseur : schéma, hôte et port. La page indique ensuite qui l'a donné et quand.

Le consentement vaut pour cette adresse. Un autre hôte, schéma ou port le redemande avant de pouvoir activer
l'assistant ; un autre chemin sur le même hôte le garde. Chaque consentement et chaque changement de ces réglages
sont enregistrés dans le [journal d'audit](/fr/administration/audit-log/).

## Projets autorisés

Sans projet choisi, l'assistant fonctionne dans tous les projets. Avec certains projets choisis, il refuse d'aider
dans les autres. Dans les deux cas, il n'atteint que ce que l'utilisateur peut déjà voir et faire. La liste propose
les projets que vous voyez en tant qu'administrateur.

## Plafond d'usage

Le plafond limite ce que toute l'instance envoie au fournisseur, compté en requêtes ou en jetons, par jour, par
semaine ou par mois. Les périodes suivent le calendrier dans le fuseau horaire de `KANOP_REPORTS_TIME_ZONE`, ou
celui du serveur s'il est vide, et les semaines commencent le lundi. Laissez le plafond vide pour ne rien limiter.
Changer d'unité ou de période remet le compteur à zéro. La jauge montre le compte de la période en cours et la date
où il repart à zéro.

## Délais

Un appel au fournisseur abandonne au bout de 20 secondes, de la résolution du nom à la fin de la réponse, et
une étape de conversation, où le modèle peut réfléchir plus longtemps, au bout de 120 secondes. Changez-les avec
`KANOP_ASSISTANT_HTTP_TIMEOUT` et `KANOP_ASSISTANT_CHAT_TIMEOUT`, voir
[Configuration](/fr/administration/configuration/#forges-et-assistant).

## API, MCP et ligne de commande

| Opération | REST | Outil MCP |
| --- | --- | --- |
| Lire les réglages, avec l'usage de la période ; jamais la clé | `GET /api/v1/admin/assistant-settings` | `get_assistant_settings` |
| Modifier les réglages | `PUT /api/v1/admin/assistant-settings` | `update_assistant_settings` |
| Retirer la clé d'API enregistrée | `DELETE /api/v1/admin/assistant-settings/api-key` | |
| Tester la connexion | `POST /api/v1/admin/assistant-settings/test` | `test_assistant_connection` |

Tout est réservé aux administrateurs. La clé d'API et le consentement ne se donnent que sur cette page ou par
REST, jamais par MCP : un jeton utilisé par un client MCP ne peut pas envoyer le contenu des projets à un nouveau
fournisseur. Par MCP, changer de fournisseur ou d'hôte retire quand même la clé enregistrée, et une nouvelle
adresse retire le consentement. En ligne de commande, `kanop call get_assistant_settings` lit les réglages.
