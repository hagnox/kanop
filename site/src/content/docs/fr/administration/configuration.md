---
title: Configuration
description: Variables d'environnement lues par Kanop et profil prod.
---

Kanop lit ses réglages dans l'`application.yml` livré avec lui et dans des variables d'environnement. Toute
propriété Spring Boot peut aussi s'écrire en variable, comme `KANOP_PUSH_ENABLED=false` pour
`kanop.push.enabled`, ou en argument, comme `--kanop.push.enabled=false`. Les tableaux ci-dessous regroupent
les variables par sujet.

## Base et adresse

| Variable | Rôle | Par défaut |
| --- | --- | --- |
| `KANOP_DB_PASSWORD` | Mot de passe de la base | obligatoire |
| `KANOP_DB_URL` | URL JDBC. Les réglages de la base, du TLS et du pool sont dans [PostgreSQL existant](/fr/administration/existing-postgresql/) | `jdbc:postgresql://localhost:5433/kanop` (le port du fichier compose de développement) |
| `KANOP_DB_USER` | Utilisateur de la base | `kanop` |
| `SPRING_FLYWAY_USER`, `SPRING_FLYWAY_PASSWORD` | Compte distinct qui applique les migrations du schéma, voir [Comptes séparés pour la migration et l'exécution](/fr/administration/existing-postgresql/#comptes-séparés-pour-la-migration-et-lexécution) | vide (l'utilisateur de la base) |
| `KANOP_PUBLIC_URL` | L'adresse qu'ouvrent les utilisateurs et les clients OAuth, utilisée dans les liens, les e-mails et les métadonnées des jetons. Avec `prod`, elle est obligatoire et doit commencer par `https://` ; `http://` n'est accepté que pour `localhost`, `127.0.0.1` et `[::1]` | `http://localhost:8080` (aucune avec `prod`) |
| `KANOP_BASE_PATH` | Chemin sous lequel Kanop est servi, comme `/kanop` : toutes les adresses des pages, de l'API, de MCP et de la santé sont en dessous. Le chemin de `KANOP_PUBLIC_URL` doit être le même, sinon Kanop refuse de démarrer. Les segments contiennent lettres, chiffres, `-`, `.`, `_` et `~`. Voir [Sous un sous-chemin](/fr/administration/deployment/#sous-un-sous-chemin) | `/` |
| `KANOP_FORWARD_HEADERS` | `native` lit l'adresse et le schéma du client dans les en-têtes `X-Forwarded-*` d'un proxy de confiance, `none` les ignore. Voir [Derrière un reverse proxy](/fr/administration/deployment/#derrière-un-reverse-proxy) | `none` (`native` avec `prod`) |
| `SERVER_PORT` | Port HTTP sur lequel Kanop écoute | `8080` |
| `SERVER_ADDRESS` | Adresse sur laquelle Kanop écoute, comme `127.0.0.1` quand le reverse proxy tourne sur la même machine que l'archive | toutes les interfaces |
| `SERVER_TOMCAT_REMOTEIP_INTERNALPROXIES` | Proxys dont Kanop accepte les en-têtes `X-Forwarded-*`, en liste CIDR ou en expression régulière, voir [Qui peut envoyer les en-têtes transférés](/fr/administration/deployment/#qui-peut-envoyer-les-en-têtes-transférés) | adresses privées, de bouclage et de lien local |
| `KANOP_COOKIE_SECURE` | Marque le cookie de session `Secure` et envoie `Strict-Transport-Security`. `false` seulement pour le développement local en http simple sur un autre hôte que `localhost` ; le cookie CSRF `__Host-XSRF-TOKEN` reste `Secure` de toute façon | `true` (toujours `true` avec `prod`) |

## Démarrage et mémoire

| Variable | Rôle | Par défaut |
| --- | --- | --- |
| `JAVA_TOOL_OPTIONS` | Options de la JVM, lues par Java lui-même dans l'image et avec l'archive. Le modèle fixe le tas, `-Xmx1g` pour un conteneur de 2 Go, voir [Dimensionnement](/fr/administration/production-checklist/#dimensionnement) | vide (taille de tas choisie par Java) |
| `SPRING_PROFILES_ACTIVE` | Profils ajoutés à `prod`, que l'image et l'archive incluent toujours, voir [Profils](#profils) | vide |
| `KANOP_ENV_FILE` | Fichier d'environnement lu par `bin/kanop` de l'archive | `config/kanop.env` de l'archive |
| `JAVA_HOME`, `JAVA_OPTS` | Environnement Java et options JVM supplémentaires de `bin/kanop` | le `java` du `PATH`, aucune |

Le fichier compose de [Docker Compose](/fr/administration/existing-postgresql/#docker-compose) lit cinq
variables de plus, pour l'image, les fichiers et le port qu'il publie.

## Comptes et connexion

| Variable | Rôle | Par défaut |
| --- | --- | --- |
| `KANOP_ADMIN_USERNAME`, `KANOP_ADMIN_PASSWORD`, `KANOP_ADMIN_EMAIL` | Premier administrateur, créé seulement tant qu'aucun administrateur n'existe. Le mot de passe a de 12 à 128 caractères ; sans e-mail, le compte reçoit `<identifiant>@localhost` | vide (aucun) |
| `KANOP_REGISTRATION_ENABLED` | Laisse les visiteurs créer un compte depuis la page de connexion, voir [Inscription](#inscription) | `false` |
| `KANOP_PROJECT_CREATION_ENABLED` | Laisse tous les utilisateurs créer des projets ; `false` la réserve aux administrateurs, voir [Inscription](#inscription) | `true` |
| `KANOP_PORTFOLIO_CREATION_ENABLED` | Laisse tous les utilisateurs créer des portefeuilles ; `false` la réserve aux administrateurs | `true` |
| `KANOP_MAIL_FROM` | Adresse d'expéditeur des e-mails ; le nom affiché est le nom du produit, voir [Personnalisation](/fr/administration/branding/#e-mails) | `kanop@localhost` |
| `KANOP_SSO_AUTO_PROVISION` | Crée un compte à la première authentification unique d'une identité inconnue | `false` |
| `KANOP_SSO_OIDC_PICTURE_CLAIM` | Claim OIDC qui porte l'adresse de la photo de l'utilisateur, utilisée quand il n'a pas de photo, voir [Authentification unique](/fr/administration/sso/#photo-de-profil) | `picture` |
| `KANOP_SSO_SAML_PICTURE_ATTRIBUTE` | Attribut SAML qui porte l'adresse de la photo de l'utilisateur | vide (non lu) |
| `SPRING_CONFIG_IMPORT` | Fichier de configuration lu en plus de celui livré, comme `file:/etc/kanop/sso.yml` pour les fournisseurs d'identité, voir [Authentification unique](/fr/administration/sso/#dans-un-fichier-de-configuration) | vide |

## Jetons

| Variable | Rôle | Par défaut |
| --- | --- | --- |
| `KANOP_JWT_KEYSTORE` | Keystore qui contient la clé de signature des jetons (alias `kanop`) | vide |
| `KANOP_JWT_KEYSTORE_PASSWORD` | Mot de passe du keystore | vide |
| `KANOP_JWT_ALLOW_GENERATED_KEY` | Génère une clé de signature en mémoire quand aucun keystore n'est fourni. Refusé avec `prod` | `false` |
| `KANOP_ISSUER` | Émetteur des jetons signés par Kanop et de ses documents de découverte, jamais tiré de la requête | vide (`KANOP_PUBLIC_URL`) |
| `KANOP_OAUTH_REDIRECT_URIS` | URI de redirection du client OAuth `kanop-mcp`, c'est-à-dire les adresses de retour des clients MCP que les utilisateurs connectent | `http://127.0.0.1:6274/oauth/callback` |
| `KANOP_FORCE_PERSONAL_TOKENS_OFF` | `true` coupe de force les jetons d'accès personnels, voir [Accès programmatique](#accès-programmatique) | `false` |
| `KANOP_FORCE_MCP_OFF` | `true` coupe de force le serveur MCP, voir [Accès programmatique](#accès-programmatique) | `false` |

Les jetons d'accès OAuth durent 15 minutes, et aucun jeton de rafraîchissement n'est émis, voir
[Jetons](/fr/administration/tokens/).

## Supervision

| Variable | Rôle | Par défaut |
| --- | --- | --- |
| `KANOP_MANAGEMENT_PORT` | Port d'un second serveur HTTP qui sert `/actuator/prometheus` sans authentification, et la santé. Doit différer du port du serveur. Réservé au réseau de supervision, jamais derrière le reverse proxy, voir [Métriques](/fr/administration/operations/#métriques) | vide (pas de métriques) |
| `KANOP_MANAGEMENT_ADDRESS` | Adresse d'écoute du serveur de gestion | `127.0.0.1` (`0.0.0.0` dans l'image Docker) |

## Forges et assistant

| Variable | Rôle | Par défaut |
| --- | --- | --- |
| `KANOP_SCM_ENCRYPTION_KEY` | Base64 d'une clé de 32 octets qui chiffre les secrets des forges (`openssl rand -base64 32`), voir [Forges](/fr/administration/forges/#clé-de-chiffrement). Sans elle, aucune connexion de forge ne peut être enregistrée ; avec une autre clé, les secrets enregistrés deviennent illisibles | vide |
| `KANOP_SCM_ALLOWED_HOSTS` | Hôtes de forge sur internet que Kanop peut appeler, noms exacts séparés par des virgules. `hote` autorise tout port, `hote:port` ce port seulement (`https://hote` veut dire le port 443), `http://hote[:port]` autorise aussi le http simple pour cette entrée | `github.com,gitlab.com,bitbucket.org` |
| `KANOP_SCM_INTERNAL_HOSTS` | Hôtes de forge de votre propre réseau, écrits de la même façon. Ils peuvent aussi pointer vers des adresses de bouclage, privées ou locales uniques IPv6, voir [Hôtes autorisés](/fr/administration/forges/#hôtes-autorisés) | vide |
| `KANOP_SCM_DELIVERY_RETENTION_DAYS` | Jours pendant lesquels une livraison de forge traitée garde son contenu | `30` |
| `KANOP_SCM_DELIVERY_HASH_RETENTION_DAYS` | Jours pendant lesquels Kanop se souvient d'un corps de livraison signé et le refuse comme doublon. Les signatures de GitHub, Gitea, Forgejo et Bitbucket Cloud ne portent pas d'heure : passé ce délai, un corps capturé serait de nouveau accepté. Jamais plus court que la conservation du contenu | `365` |
| `KANOP_SCM_CI_POLL_ENABLED` | Lit sur Gitea et Forgejo les statuts des commits liés récemment, car Forgejo n'envoie pas de webhook pour eux, voir [Statuts de CI de Gitea et Forgejo](/fr/administration/forges/#statuts-de-ci-de-gitea-et-forgejo) | `true` |
| `KANOP_SCM_CI_POLL_WINDOW` | Âge des commits dont les statuts sont lus | `24h` |
| `KANOP_SCM_CI_POLL_INTERVAL` | Délai entre deux tours de lecture | `1m` |
| `KANOP_SCM_CI_POLL_MAX_PER_RUN` | Nombre maximal de commits lus par tour | `20` |
| `KANOP_SCM_CI_POLL_MAX_PER_CONNECTION` | Nombre maximal de commits d'une même connexion de forge lus par tour | `5` |
| `KANOP_SCM_CI_POLL_MAX_PER_REPOSITORY` | Nombre maximal de commits d'un même dépôt suivis à la fois | `200` |
| `KANOP_SCM_CI_POLL_INITIAL_BACKOFF`, `KANOP_SCM_CI_POLL_MAX_BACKOFF` | Délai avant qu'un commit soit relu, doublé à chaque lecture jusqu'au maximum | `1m`, `1h` |
| `KANOP_SCM_ALLOW_HTTP` | N'est plus lue : écrivez `http://hote` dans l'une des deux listes d'hôtes. Kanop écrit un avertissement dans le journal tant qu'elle est définie | `false` |
| `KANOP_ASSISTANT_ENCRYPTION_KEY` | Base64 d'une clé de 32 octets qui chiffre la clé d'API du fournisseur de modèle de l'assistant (`openssl rand -base64 32`). Sans aucune clé, la clé d'API du fournisseur est refusée | `KANOP_SCM_ENCRYPTION_KEY` |
| `KANOP_ASSISTANT_HTTP_TIMEOUT` | Durée maximale d'un appel au fournisseur de modèle de l'assistant, de la résolution de l'hôte à la fin de la réponse | `20s` |
| `KANOP_ASSISTANT_CHAT_TIMEOUT` | Durée maximale d'une étape de conversation avec l'assistant, où le modèle peut mettre plus longtemps à répondre | `120s` |

## Scripts

| Variable | Rôle | Par défaut |
| --- | --- | --- |
| `KANOP_SCRIPTING_DIR` | Dossier de configuration des scripts, voir [Extensions de scripts](/fr/integrations/scripting/) | vide (scripts désactivés) |
| `KANOP_SCRIPTING_RELOAD` | `manual` ou `watch` | `manual` |
| `KANOP_SCRIPTING_HISTORY_DAYS` | Jours d'historique des exécutions gardés | `30` |
| `KANOP_SCRIPTING_DELIVERY_RETENTION_DAYS` | Jours pendant lesquels un endpoint de script au format `github` refuse un corps déjà accepté, voir [Signatures des webhooks GitHub](/fr/integrations/scripting/#signatures-des-webhooks-github) | `365` |
| `KANOP_SCRIPT_SECRET_<NOM>` | Valeurs secrètes utilisées par les scripts | aucune |
| `KANOP_ENDPOINT_SECRET_<NOM>` | Valeurs secrètes vérifiées par les endpoints de script | aucune |

Ces propriétés limitent les exécutions de scripts d'une instance Kanop :

| Propriété | Rôle | Par défaut |
| --- | --- | --- |
| `kanop.scripting.limits.max-concurrent-runs` | Scripts exécutés en même temps : hooks, endpoints, planifications et correspondances ensemble | `8` |
| `kanop.scripting.limits.run-wait` | Attente d'une place libre avant le refus, en 503 avec `Retry-After: 5`. Une tâche asynchrone attend son tour à la place | `1s` |
| `kanop.scripting.limits.max-typed-array-length` | Éléments d'un tableau typé, octets d'un `ArrayBuffer` | `1048576` |
| `kanop.scripting.limits.max-string-length` | Caractères d'une chaîne | `16777216` |
| `kanop.scripting.workers` | Tâches de hook asynchrones exécutées en même temps | `4` |
| `kanop.scripting.jobs-per-project` | Tâches de hook asynchrones d'un même projet exécutées en même temps, toutes instances confondues | `1` |

## Autres réglages

| Variable | Rôle | Par défaut |
| --- | --- | --- |
| `KANOP_REPORTS_TIME_ZONE` | Fuseau horaire du calendrier du serveur, comme `Europe/Paris` : jours des graphiques des projets sans fuseau propre, dates du journal d'audit, périodes d'usage de l'assistant | vide (le fuseau du serveur, UTC dans l'image Docker) |
| `KANOP_IMPORT_MAX_SIZE` | Plus gros fichier accepté par un import de projet, comme `512MB` ou `2GB`. Un reverse proxy devant Kanop doit accepter des corps au moins aussi gros | `512MB` |
| `KANOP_IMPORT_FOLDER` | Dossier où un fichier d'import envoyé attend, une heure au plus, la confirmation de l'importateur. Ce ne doit pas être un lien symbolique. Sous Linux et macOS, il doit appartenir au compte qui fait tourner Kanop, seul à pouvoir le lire, et les autres comptes ne doivent pas pouvoir y écrire, sauf s'il a le sticky bit comme `/tmp` | vide (`kanop-imports` dans le dossier temporaire) |
| `KANOP_BRANDING_DIR` | Dossier qui contient `branding.json` et les fichiers de logo et de favicon, lu au démarrage, voir [Personnalisation](/fr/administration/branding/) | vide (l'apparence de Kanop) |
| `KANOP_DOCS_URL` | Adresse de base de la documentation du produit, le dossier qui contient `en/` et `fr/`, vers laquelle pointent les liens de **Paramètres du projet → Apps**. `{version}` y est remplacé par la version mineure du serveur, par exemple `0.17`, pour que les liens ouvrent la documentation de la version installée. Seules les adresses `http` et `https` sont utilisées. Faites-la pointer vers votre propre copie quand les utilisateurs ne joignent pas le site public ; vide, les liens disparaissent | `https://kanop.hagnox.co/{version}` |
| `KANOP_DOCS_DRAWIO_URL` | Origine de l'éditeur draw.io des pages de projet, voir [Diagrammes draw.io](/fr/administration/drawio/) | vide (draw.io désactivé) |
| `KANOP_SOURCE_CODE_URL` | Adresse du code source de la version en cours, ouverte par **Code source** dans le menu utilisateur. L'AGPL-3.0 (article 13) impose de l'offrir à chaque utilisateur de l'instance : si vous faites tourner un Kanop modifié, faites-la pointer vers votre code modifié. `{version}` y est remplacé par le tag de release du serveur, par exemple `v0.17.0`, ou par `main` pour un build qui n'est pas une release. Vide ou hors `http`/`https`, la valeur par défaut s'applique | `https://github.com/hagnox/kanop/tree/{version}` |

## Mises à jour en direct

Les navigateurs reçoivent les changements des autres utilisateurs par `GET /api/v1/events`, voir
[Mises à jour en direct](/fr/user-guide/live-updates/). Les propriétés `kanop.push.*` les règlent :

| Propriété | Rôle | Par défaut |
| --- | --- | --- |
| `kanop.push.enabled` | Active ou coupe les mises à jour en direct. Coupées, le point d'accès répond 204 et les écrans se mettent à jour à leur chargement | `true` |
| `kanop.push.heartbeat` | Intervalle du commentaire de maintien ; c'est aussi la fréquence de fermeture des flux des sessions terminées et des jetons révoqués | `25s` |
| `kanop.push.timeout` | Durée de vie d'un flux ; le navigateur se reconnecte ensuite | `30m` |
| `kanop.push.retry` | Délai de reconnexion envoyé aux clients | `3s` |
| `kanop.push.replay-size`, `replay-max-bytes`, `replay-age` | Événements gardés pour une reconnexion ; au-delà, le client reçoit `reset` | `2000`, `8MB`, `10m` |
| `kanop.push.max-streams-per-user` | Flux par utilisateur ; un nouveau ferme le plus ancien | `10` |
| `kanop.push.max-opens-per-user`, `opens-period` | Flux qu'un utilisateur peut ouvrir par période, rechargés en continu ; au-delà, 429 | `20`, `1m` |
| `kanop.push.max-streams` | Flux par serveur ; au-delà, 503 | `1000` |
| `kanop.push.max-watched` | Projets publics qu'un flux peut suivre | `20` |
| `kanop.push.membership-ttl` | Durée pendant laquelle l'accès d'un utilisateur aux projets est gardé en cache pour les flux | `5m` |
| `kanop.push.queue-capacity` | Changements en attente d'envoi ; file pleine, les clients reçoivent `reset` | `10000` |
| `kanop.push.outbox-capacity`, `outbox-max-bytes` | Messages et octets en attente pour un client. Un client trop lent est déconnecté et se reconnecte ; un rattrapage plus long donne un `reset` | `1000`, `1MB` |

Les événements sont gardés en mémoire : les mises à jour en direct fonctionnent au sein d'une seule instance
Kanop. Un reverse proxy ne doit pas mettre `/api/v1/events` en tampon, et doit garder une réponse inactive
ouverte plus longtemps que le battement. Le flux porte `X-Accel-Buffering: no` pour nginx ;
[Derrière un reverse proxy](/fr/administration/deployment/#derrière-un-reverse-proxy) donne des réglages
nginx et Traefik testés.

## Envoi d'images

Les photos, les photos venues de l'authentification unique et les images de personnalisation sont décodées
puis encodées de nouveau avant que Kanop les enregistre, ou les serve pour le dossier de personnalisation. Leur
taille est vérifiée d'abord sur l'en-tête du fichier, puis chaque décodage attend une place parmi un nombre
fixe.

| Propriété | Rôle | Par défaut |
| --- | --- | --- |
| `kanop.images.max-concurrent-decodes` | Images décodées en même temps par le serveur | `2` |
| `kanop.images.decode-wait` | Attente d'une place libre avant le refus, en 503 avec `Retry-After: 5`. Une photo venue de l'authentification unique est alors de nouveau récupérée à la connexion suivante | `2s` |

## Limites de stockage et de recherche

Par défaut, tout utilisateur peut créer un projet : ces limites empêchent un membre de remplir la base ou d'occuper le
serveur. Un contenu qui dépasse déjà une limite abaissée reste en place ; la limite s'applique à la page, à
l'enregistrement ou au fichier suivant.

| Variable | Rôle | Par défaut |
| --- | --- | --- |
| `KANOP_LIMIT_DOC_PAGES` | Pages qu'un projet ou un espace de documentation peut contenir. Au-delà, une nouvelle page est refusée ; les pages existantes restent modifiables, déplaçables et supprimables | `2000` |
| `KANOP_LIMIT_DOC_VERSIONS` | Versions gardées dans l'historique de chaque page. Un enregistrement au-delà supprime les plus anciennes | `100` |
| `KANOP_LIMIT_ATTACHMENTS_PER_USER` | Taille des fichiers qu'un utilisateur peut joindre, tous projets et espaces confondus, comme `1GB` ou `500MB`. Elle s'ajoute à la limite de chaque projet, 500 Mo pour les pièces jointes de sa documentation et de ses éléments | `1GB` |
| `KANOP_LIMIT_SEARCH_TIMEOUT` | Durée maximale d'une recherche globale, comme `5s`, arrondie à la seconde supérieure, `1s` au moins. Une recherche plus longue est arrêtée et l'utilisateur invité à la préciser | `5s` |

## Profils

- `prod` refuse de démarrer sans `KANOP_PUBLIC_URL`, avec une adresse en http simple (adresses de bouclage
  exceptées), ou sans `KANOP_JWT_KEYSTORE` et `KANOP_JWT_KEYSTORE_PASSWORD`. Les cookies sont toujours
  `Secure`, et les en-têtes transférés sont lus depuis les proxys de confiance. L'image Docker et l'archive
  l'incluent toujours, voir [Déploiement](/fr/administration/deployment/).
- `mail` envoie les e-mails à un Mailpit local, pour le développement. Voir [Mail](/fr/administration/mail/).

L'image et l'archive incluent `prod` par `SPRING_PROFILES_INCLUDE=prod` ; ajoutez un autre profil avec
`SPRING_PROFILES_ACTIVE=mail`, et gardez `prod` si vous définissez vous-même `SPRING_PROFILES_INCLUDE`. Les
fournisseurs d'identité n'ont besoin d'aucun profil : ils viennent de votre propre fichier de configuration, voir
[Authentification unique](/fr/administration/sso/#déclarer-un-fournisseur).

## Inscription

L'inscription libre est désactivée par défaut. Les comptes viennent alors du premier administrateur, des
administrateurs (**Paramètres → Instance → Utilisateurs**) et, avec `KANOP_SSO_AUTO_PROVISION=true`, de la
première authentification unique. `KANOP_REGISTRATION_ENABLED=true` permet à quiconque atteint la page de
connexion de créer un compte.

Un compte créé par inscription reste inactif tant que son propriétaire n'a pas suivi le lien envoyé à son
adresse : l'inscription demande donc un [serveur de messagerie](/fr/administration/mail/). D'ici là, la
connexion échoue comme avec un mauvais mot de passe. **E-mail d'activation non reçu ?**, sur la page de
connexion, envoie un nouveau lien. Un lien de réinitialisation du mot de passe active aussi le compte : le
propriétaire de l'adresse peut donc reprendre un compte que quelqu'un d'autre a inscrit avec elle. Les comptes
créés par un administrateur, au premier démarrage ou par l'authentification unique sont actifs tout de suite.

Sans serveur de messagerie, l'inscription reste ouverte mais n'envoie rien. La page d'inscription prévient le
visiteur qu'un administrateur active les nouveaux comptes, et le compte attend dans la liste des comptes en
attente des [Utilisateurs](/fr/administration/users/#comptes-en-attente) qu'un administrateur l'active.

Un compte en attente n'apparaît pas dans la recherche d'utilisateurs. Une fois qu'il a attendu plus que
`pending-account-ttl` depuis son inscription, il est supprimé au passage horaire suivant, sauf s'il a reçu une
place dans une équipe ou un projet.

L'inscription ne dit pas si une adresse e-mail a déjà un compte : les deux réponses sont identiques, même
quand deux inscriptions demandent la même adresse. Une adresse déjà prise ne crée rien, et son propriétaire
reçoit un e-mail qui rappelle l'identifiant et la page de réinitialisation du mot de passe. Un identifiant déjà
pris reste refusé, puisque les identifiants sont visibles des autres membres.

| Propriété | Rôle | Par défaut |
| --- | --- | --- |
| `kanop.auth.email-verification.ttl` | Durée de validité d'un lien d'activation | `24h` |
| `kanop.auth.email-verification.max-requests-per-hour` | Liens d'activation par compte et par heure, e-mail d'inscription compris ; les demandes suivantes sont ignorées | `3` |
| `kanop.auth.email-verification.pending-account-ttl` | Durée pendant laquelle un compte créé par inscription peut attendre son activation avant d'être supprimé | `30d` |

`KANOP_PROJECT_CREATION_ENABLED=false` réserve la création de projets aux administrateurs : nouveaux projets,
imports et projets d'exemple. Les autres utilisateurs reçoivent 403 `PROJECT_CREATION_DISABLED` et travaillent
dans les projets où on les invite. `KANOP_PORTFOLIO_CREATION_ENABLED=false` fait de même pour les portefeuilles :
les autres utilisateurs reçoivent 403 `PORTFOLIO_CREATION_DISABLED` et voient les portefeuilles dont ils sont
membres.

## Accès programmatique

Deux interrupteurs de l'instance décident de ce qui peut atteindre Kanop en dehors de l'application web. La
session de l'application web elle-même n'est jamais touchée.

- Les jetons d'accès personnels couvrent l'API REST avec un jeton (la ligne de commande, les scripts) et les
  clients MCP qui utilisent un jeton personnel. Coupés, l'API REST refuse tous les jetons bearer, y compris OAuth,
  et MCP refuse les jetons personnels. Les jetons sont gardés et fonctionnent de nouveau dès que l'interrupteur est
  réactivé. Les clients MCP connectés par OAuth continuent de fonctionner, et les jetons de provisionnement
  (`kanop.scim`, voir [Provisionnement](/fr/administration/provisioning/)) ne sont jamais arrêtés.
- Le serveur MCP couvre tous les clients MCP, avec un jeton personnel ou OAuth. Coupé, `/mcp`, son document de
  découverte et la connexion OAuth des clients MCP répondent 404. L'API REST n'est pas touchée.

Une nouvelle installation démarre avec les deux interrupteurs coupés. Une instance mise à jour depuis une
version qui ne les avait pas les garde activés, comme elle fonctionnait avant. Un administrateur les change sur
la page [Accès](/fr/administration/access/), qui montre aussi combien de jetons personnels actifs chaque
interrupteur arrête. Par MCP, un administrateur peut seulement couper un interrupteur ; un jeton ne peut jamais en
activer un. Chaque changement va au [journal d'audit](/fr/administration/audit-log/) avec sa source :
l'application web, MCP ou la configuration.

`KANOP_FORCE_PERSONAL_TOKENS_OFF=true` et `KANOP_FORCE_MCP_OFF=true` coupent un interrupteur quel que soit le
choix de l'administrateur, et le verrouillent. Quand la variable disparaît, l'interrupteur revient au dernier
choix de l'administrateur.

## Tentatives de connexion

Les échecs de vérification du mot de passe, à la connexion ou quand un utilisateur connecté tape son mot de
passe actuel, sont comptés par compte et par adresse du client. Au-delà d'une limite, les vérifications depuis
cette adresse doivent attendre (`429` avec `Retry-After`), et le mot de passe n'est pas vérifié entre-temps. Le
compte lui-même n'est jamais bloqué : les jetons d'accès, les clients MCP et l'authentification unique
continuent de fonctionner, et une connexion depuis une autre adresse n'est pas touchée.

| Propriété | Rôle | Par défaut |
| --- | --- | --- |
| `kanop.auth.lockout.max-attempts` | Échecs par compte et par adresse | `5` |
| `kanop.auth.lockout.source-max-attempts` | Échecs par adresse, tous comptes confondus | `20` |
| `kanop.auth.lockout.account-max-attempts` | Échecs par compte, depuis des adresses d'où il ne s'est jamais connecté | `50` |
| `kanop.auth.lockout.known-source-ttl` | Durée pendant laquelle une adresse d'où le compte s'est connecté échappe aux deux dernières limites | `30d` |
| `kanop.auth.lockout.initial-delay` | Première attente ; elle double à chaque nouvel échec, avec une vérification permise entre deux attentes | `1m` |
| `kanop.auth.lockout.duration` | Attente la plus longue | `15m` |
| `kanop.auth.lockout.reset-after` | Les échecs sont oubliés après ce délai sans nouvel échec | `1h` |

Avec les valeurs par défaut, une adresse a 5 essais sur un compte, puis un de plus après 1, 2, 4 et 8 minutes,
puis un toutes les 15 minutes : une centaine par jour. La limite par adresse empêche une adresse d'essayer
beaucoup de comptes. La limite par compte empêche beaucoup d'adresses d'essayer un même compte, sans bloquer
son propriétaire sur les adresses qu'il utilise. Un client IPv6 compte pour son réseau /64.

Un nouveau mot de passe, une réinitialisation ou un mot de passe posé par un administrateur effacent les échecs
du compte. Les compteurs vivent en mémoire : un redémarrage les remet à zéro, et avec plusieurs instances
chacune compte de son côté. Derrière un reverse proxy, gardez `KANOP_FORWARD_HEADERS=native` (la valeur par
défaut avec `prod`), sinon tous les clients partagent l'adresse du proxy.

Les réponses ne disent jamais si un compte existe : un utilisateur inconnu, un compte désactivé et un mauvais
mot de passe donnent la même erreur. Seul le bon mot de passe d'un compte désactivé indique que le compte est
désactivé.
