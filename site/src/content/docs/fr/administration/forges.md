---
title: Forges
description: Côté serveur de la page Code, avec la clé de chiffrement, les hôtes de forge que Kanop peut appeler, les réglages de webhook côté forge et la lecture des statuts de CI sur Gitea et Forgejo.
---

Les projets lient leurs dépôts GitHub, GitLab, Gitea, Forgejo et Bitbucket Cloud sur la
[page Code](/fr/user-guide/repositories/). Cette page décrit ce que l'administrateur doit préparer pour cela,
sur le serveur Kanop et sur la forge. Les paramètres sont listés dans
[Configuration](/fr/administration/configuration/#forges-et-assistant).

## Clé de chiffrement

Chaque connexion de forge contient un jeton d'API et un secret de webhook, stockés chiffrés. Définissez
`KANOP_SCM_ENCRYPTION_KEY` avec le base64 d'une clé de 32 octets (`openssl rand -base64 32`) avant que quelqu'un
crée une connexion. Sans elle, Kanop refuse d'enregistrer une connexion de forge avec ses secrets.

Sauvegardez la clé avec le keystore, à part des sauvegardes de la base. Kanop ne garde pas l'ancienne clé : avec
une clé nouvelle ou perdue, les secrets enregistrés deviennent illisibles, et il faut saisir de nouveau le jeton
et le secret de webhook de chaque connexion. La même clé chiffre aussi la clé d'API du fournisseur de
l'assistant quand `KANOP_ASSISTANT_ENCRYPTION_KEY` n'est pas défini.

## Hôtes autorisés

Kanop n'appelle que les hôtes de forge déclarés sur le serveur :

- `KANOP_SCM_ALLOWED_HOSTS` pour une forge sur internet. Son nom doit se résoudre en adresses publiques. Par
  défaut : `github.com,gitlab.com,bitbucket.org`.
- `KANOP_SCM_INTERNAL_HOSTS` pour une forge de votre propre réseau. Son nom peut aussi se résoudre en adresses de
  bouclage, privées (10/8, 172.16/12, 192.168/16, 100.64/10) ou locales uniques IPv6 (fc00::/7).

Les deux prennent des entrées séparées par des virgules : `hote` pour tous les ports, `hote:port` pour un seul.
Les appels passent en https ; écrivez `http://hote[:port]` pour autoriser le http simple pour cette entrée
seulement, par exemple `KANOP_SCM_INTERNAL_HOSTS=http://gitlab.intranet:8080`. Les adresses lien-local et
réservées, comme un service de métadonnées cloud, sont refusées pour tous les hôtes.

Kanop se connecte à l'adresse qu'il a vérifiée : une réponse DNS qui change après la vérification ne peut pas
détourner l'appel. Il ne suit aucune redirection, et un seul délai (`kanop.scm.http-timeout`, 10 s) couvre tout
l'appel. Quand l'hôte d'une connexion se résout en une adresse refusée, les appels à la forge échouent avec
`SCM_BASE_URL_NOT_ALLOWED`.

## Webhooks côté forge

La forge envoie ses événements à `<KANOP_PUBLIC_URL>/api/v1/scm/webhooks/<id>`. Kanop vérifie la signature de
chaque livraison avant de la lire et la refuse quand elle ne correspond pas. Une livraison reçue deux fois n'est
enregistrée qu'une fois.

Certaines forges bloquent par défaut les webhooks vers un réseau local. Sur un GitLab auto-hébergé, activez
« Allow requests to the local network from webhooks and integrations » dans l'espace d'administration. Sur Gitea
et Forgejo, inscrivez l'hôte de Kanop dans `ALLOWED_HOST_LIST` de la section `[webhook]` du fichier `app.ini`
(`FORGEJO__webhook__ALLOWED_HOST_LIST` ou `GITEA__webhook__ALLOWED_HOST_LIST` dans un conteneur).

Le type de la connexion décide de l'en-tête d'événement que Kanop lit : `X-Gitea-Event` pour Gitea,
`X-Forgejo-Event` pour Forgejo. Forgejo envoie aussi les en-têtes de Gitea : une connexion Gitea fonctionne donc
avec un serveur Forgejo, sans le statut de CI de Forgejo Actions. Bitbucket Cloud signe ses livraisons dans
`X-Hub-Signature` et nomme l'événement dans `X-Event-Key` ; un Redeliver demandé à Bitbucket n'est enregistré
qu'une fois.

## Statuts de CI de Gitea et Forgejo

Forgejo n'envoie aucun webhook pour les statuts de commit : pour les dépôts Gitea et Forgejo, Kanop les lit donc
aussi sur la forge, avec le jeton de la connexion (son scope `write:repository` suffit). Kanop lit les statuts de
chaque commit lié depuis moins de 24 heures, et du dernier commit de chaque pull request : une première fois dans
la minute qui suit le lien, puis après 1, 2, 4 minutes et ainsi de suite, jusqu'à une fois par heure. Une fois
tous les statuts définitifs, il continue toutes les heures jusqu'à la fin des 24 heures. Les 24 heures comptent
depuis le lien, pas depuis la date du commit.

Gitea envoie aussi les statuts par webhook. Les deux voies alimentent le même résultat, et le dernier statut de
chaque contexte l'emporte. Un commit que la forge ne connaît plus n'est plus lu. Quand la forge refuse le jeton ou
ne répond pas, Kanop laisse cette connexion de côté pendant un délai croissant et écrit un avertissement dans le
journal.

Les paramètres `KANOP_SCM_CI_POLL_*` règlent la durée, le rythme et les limites de cette lecture, ou la coupent.
