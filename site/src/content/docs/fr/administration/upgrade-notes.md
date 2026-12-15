---
title: Notes de mise à jour
description: Changements qui demandent une action quand vous mettez à jour une installation existante.
---

Kanop suit le [versionnage sémantique](https://semver.org/lang/fr/), en versions 0.x jusqu'à la 1.0.0 : en 0.x,
une nouvelle version mineure (de 0.9 à 0.10) peut demander une action. Chaque version ci-dessous ne liste que
les changements qui peuvent en demander une, de la plus récente à la plus ancienne. Lisez les sections de
toutes les versions postérieures à la vôtre, puis mettez à jour comme le décrit
[Exploitation](/fr/administration/operations/#mettre-à-jour).

## 0.17.0

Kanop ne lit plus de fichier de licence : la personnalisation, le journal d'audit, le provisionnement et toutes
les apps de projet fonctionnent désormais dans toutes les instances, voir
[Kanop est un logiciel libre](/fr/administration/editions/). Retirez `KANOP_LICENSE_FILE` de votre
environnement, ainsi que le fichier de licence et son montage de votre fichier compose ou de votre service. La
limite d'utilisateurs disparaît avec la licence : les administrateurs ne voient plus son bandeau et ne reçoivent
plus son e-mail, et la migration V87 supprime la table qui enregistrait cet e-mail.

Une app reste un interrupteur propre à chaque projet, que son Product Owner ou son Scrum Master active. Une app
qu'un projet avait activée sans licence qui l'incluait se met à agir après la mise à jour, et la personnalisation
réglée dans le dossier s'applique après le redémarrage. Le [journal d'audit](/fr/administration/audit-log/)
enregistre les connexions, adresses des clients comprises, dans toutes les instances : vérifiez sa durée de
conservation, 365 jours par défaut. Les membres d'équipe ajoutés par un annuaire en SCIM restent gérés par lui
tant qu'un jeton portant la portée `kanop.scim` est actif ; révoquez ce jeton pour les modifier à la main.

Côté API, `GET /api/v1/admin/license`, l'outil MCP `get_license` et la commande `kanop license get` sont
supprimés. Les apps d'un projet n'ont plus `feature` ni `licensed`, et leur `active` vaut `enabled`. La
configuration de la personnalisation lue par les administrateurs (`GET /api/v1/admin/branding`) n'a plus
`licensed` ni `licenseStatus`. Les codes d'erreur `APP_NOT_LICENSED` et `FEATURE_NOT_LICENSED` ne se produisent
plus ; une app désactivée répond toujours `409 APP_DISABLED`.

Une release ne contient plus que deux fichiers sur [GitHub](https://github.com/hagnox/kanop/releases) :
`kanop-0.17.0.tar.gz` et `kanop-0.17.0.zip`. Le jar, `compose.yml`, `compose.drawio.yml`,
`kanop.env.example`, le paquet du client en ligne de commande et `SHA256SUMS` ne se téléchargent plus à part,
et les fichiers ne sont plus copiés sur un autre site de téléchargement. La page de la release donne le SHA-256
de chaque archive.

L'archive contient le [client en ligne de commande](/fr/api/cli/) dans `cli/kanop-cli-0.17.0.tgz`. Avec
Docker, gardez votre `compose.yml` et remplacez son image par `ghcr.io/hagnox/kanop:0.17.0` ; les fichiers compose à
copier sont dans [Docker Compose](/fr/administration/existing-postgresql/#docker-compose) et
[draw.io](/fr/administration/drawio/#éditeur-auto-hébergé).

Les liens d'aide ouvrent maintenant la documentation de la version installée : la valeur par défaut de
`KANOP_DOCS_URL` est `https://kanop.hagnox.co/{version}`, où `{version}` devient la version mineure du serveur.
Si vous avez fait pointer `KANOP_DOCS_URL` vers votre propre copie, rien ne change ; n'ajoutez `{version}` que si
cette copie est découpée par version de la même façon, voir [Configuration](/fr/administration/configuration/).

Le menu utilisateur a un lien **Code source** vers le tag de la version en cours dans le dépôt public, et les
archives contiennent le fichier `LICENSE`. Si vous faites tourner un Kanop modifié, mettez dans
`KANOP_SOURCE_CODE_URL` l'adresse de votre code modifié, comme l'impose l'AGPL-3.0.

## 0.16.0

Le premier démarrage de la 0.16.0 ajoute les [portefeuilles](/fr/user-guide/portfolios/) à la base : les
migrations V85 et V86 créent les tables des portefeuilles et de leurs membres, rattachent un projet à au plus un
portefeuille et permettent d'inviter dans un portefeuille. Les données existantes ne changent pas. Sauvegardez la
base avant la mise à jour, comme pour toute version.

Tout utilisateur peut créer des portefeuilles. Mettez `KANOP_PORTFOLIO_CREATION_ENABLED` à `false` pour réserver
cette création aux administrateurs, voir [Inscription](/fr/administration/configuration/#inscription). Seul un
Product Owner d'un projet peut le placer dans un portefeuille, ce qui donne des droits sur ce projet aux membres
du portefeuille : un responsable métier y agit comme Product Owner et une partie prenante du portefeuille le lit,
projets privés compris, jusqu'à ce que le projet quitte le portefeuille.

L'API REST a de nouvelles routes sous `/api/v1/portfolios` et `/api/v1/admin/portfolios`, et le serveur MCP
15 nouveaux outils, comme `list_my_portfolios`, `get_portfolio_progress` et `set_portfolio_member`, voir les pages
[API REST](/fr/api/rest/#portefeuilles) et [MCP](/fr/api/mcp/). Ils refusent un jeton d'accès personnel limité à
certains projets, puisqu'un portefeuille couvre plusieurs projets. Un client MCP qui garde la liste des outils les
voit après s'être reconnecté, et le client en ligne de commande dans l'heure, ou tout de suite avec `--refresh`.

## 0.15.0

**Paramètres → Instance → Accès** propose deux interrupteurs : les jetons d'accès personnels (API REST, ligne
de commande) et le serveur MCP. Une instance mise à jour depuis la 0.14 démarre avec les deux allumés, comme
avant ; une nouvelle installation démarre avec les deux coupés. Pour en garder un coupé quoi que fasse un
administrateur sur cette page, mettez `KANOP_FORCE_PERSONAL_TOKENS_OFF` ou `KANOP_FORCE_MCP_OFF` à `true`, voir
[Accès](/fr/administration/access/) et [Configuration](/fr/administration/configuration/#accès-programmatique).

L'[assistant](/fr/administration/assistant/) garde la clé d'API de son fournisseur de modèles chiffrée avec
`KANOP_ASSISTANT_ENCRYPTION_KEY` (`openssl rand -base64 32`), ou avec `KANOP_SCM_ENCRYPTION_KEY` quand elle n'est
pas définie. Sans l'une ni l'autre, la clé du fournisseur est refusée. Définissez-en une avant de configurer
l'assistant et conservez-la avec vos autres secrets : la base ne contient que la clé chiffrée.

Un projet peut être importé depuis un export Kanop ou iceScrum, sous forme de fichiers d'au plus `KANOP_IMPORT_MAX_SIZE`
(512 Mo par défaut) envoyés à `/api/v1/project-imports`. Un reverse proxy doit accepter un corps un peu plus
grand sur ce chemin, par exemple `client_max_body_size 520m` dans une `location` à part avec nginx, voir
[Derrière un reverse proxy](/fr/administration/deployment/#derrière-un-reverse-proxy). Sinon, le proxy refuse les
gros fichiers avant que Kanop puisse dire pourquoi.

Un fichier envoyé attend dans `KANOP_IMPORT_FOLDER` (`kanop-imports` dans le dossier temporaire par défaut) que
l'import soit confirmé. Kanop refuse de démarrer quand ce dossier est un lien symbolique et, sous Linux et
macOS, quand il appartient à un autre compte ou que d'autres comptes peuvent y écrire sans le sticky bit.

Un projet ou un espace de documentation contient désormais au plus 2000 pages, une page garde ses 100 dernières
versions, et les fichiers joints ou importés par un utilisateur, dans tous les projets et espaces réunis,
doivent rester sous 1 Go. Le premier enregistrement d'une page qui a plus de versions supprime les plus
anciennes. Un utilisateur déjà au-delà de 1 Go peut encore lire et supprimer des fichiers, mais plus en
ajouter. Changez ces limites avec
les propriétés `KANOP_LIMIT_*`, voir
[Limites de stockage et de recherche](/fr/administration/configuration/#limites-de-stockage-et-de-recherche).
Une recherche globale s'arrête après 5 secondes et demande à l'utilisateur de la préciser.

Les sprints sont désormais numérotés sur tout le projet et non plus dans chaque release : le premier démarrage
de la 0.15.0 les renumérote dans l'ordre de leurs releases, si bien qu'un sprint affiché Sprint 2 peut devenir
Sprint 7. Leur ordre ne change pas.

Les tâches n'ont plus de couleur tant que personne n'en choisit une. Ce même démarrage efface la couleur de
chaque tâche et tâche de modèle de story qui avait l'ancien jaune par défaut `#ffcc01`, y compris un jaune
choisi exprès, car les deux ne se distinguent pas.

`KANOP_PROJECT_CREATION_ENABLED` est nouvelle et vaut `true` par défaut : chaque utilisateur peut toujours créer
des projets ; mettez-la à `false` pour réserver la création de projets aux administrateurs, voir
[Inscription](/fr/administration/configuration/#inscription). La valeur par défaut de `KANOP_DOCS_URL`, où
mènent les liens d'aide, est maintenant `https://kanop.hagnox.co` ; définissez-la si vous hébergez la
documentation vous-même.

## 0.14.0

### Fichiers de la version et image

L'image est `ghcr.io/hagnox/kanop`. Si vous construisiez vous-même `kanop:<version>` avec
`scripts/release-build.sh`, écrivez `ghcr.io/hagnox/kanop:0.14.0` dans votre commande `docker run` à la place,
ou indiquez `KANOP_IMAGE` pour Compose.

Sans Docker, démarrez Kanop depuis l'archive `kanop-0.14.0.tar.gz` avec
`bin/kanop`, qui lit le même fichier d'environnement, voir [Archive](/fr/administration/deployment/#archive).

### Serveur SCIM sous `/scim/v2`

Kanop répond maintenant sur `/scim/v2` pour le [provisionnement](/fr/administration/provisioning/). Si votre
reverse proxy ou votre pare-feu ne laisse passer que certains chemins, laissez aussi passer `/scim/v2`, depuis
les adresses de l'annuaire. Sinon, rien à faire : le serveur refuse toute requête tant qu'une licence ne liste
pas `provisioning` et qu'un administrateur n'a pas créé de jeton `kanop.scim`.

### Recherche dans les descriptions et les corps de pages

La recherche lit maintenant aussi les descriptions et le corps des pages. Le premier démarrage de la 0.14.0
ajoute aux tables `story`, `task`, `feature` et `doc_page` une copie de leur nom et de leur description (titre
et corps pour les pages) sans casse ni accents, calculée par la base.

PostgreSQL réécrit chacune de ces tables en ajoutant les colonnes, et la verrouille pendant ce temps. Sur une
grosse instance, environ 120 000 stories et 15 000 pages de 6 Ko, prévoyez quelques minutes avant que
l'application réponde. Les copies prennent à peu près la place des textes. Aucune extension ni aucun nouveau
droit n'est nécessaire.

### Messages de validation

Les erreurs de validation donnent maintenant la limite en clair : `at most 100 characters` au lieu de
`size must be between 0 and 100`, dans les `fields` d'une erreur REST et dans les erreurs des outils MCP, qui
nomment aussi le champ sous la forme `name: ...`. Un script ou un client qui comparait ces textes doit utiliser
les nouveaux. Les codes d'erreur ne changent pas.

### Administration et mot de passe déplacés dans les paramètres

Les pages d'administration (Utilisateurs, Personnalisation, Licence, Journal d'audit, Provisionnement, Scripts)
passent du profil à **Paramètres → Instance**, et le mot de passe à **Paramètres → Sécurité**. Le profil garde le prénom,
le nom, l'e-mail et la photo. Rien à faire : les anciennes adresses et les favoris ouvrent les nouvelles pages,
et les liens des e-mails y mènent.

## 0.13.0

### Connexions Bitbucket Cloud

Les projets peuvent maintenant connecter des dépôts Bitbucket Cloud (voir [Code](/fr/user-guide/repositories/)).
`bitbucket.org` rejoint la valeur par défaut de `KANOP_SCM_ALLOWED_HOSTS`, et Kanop appelle son API sur
`api.bitbucket.org`. Si vous définissez vous-même `KANOP_SCM_ALLOWED_HOSTS`, ajoutez-y `bitbucket.org` pour
utiliser Bitbucket Cloud.

### Endpoints de script au format `github` : livraisons gardées un an

Un endpoint de script au format `github` refuse maintenant un corps déjà accepté pendant 365 jours au lieu de
90 (voir [Signatures des webhooks GitHub](/fr/integrations/scripting/#signatures-des-webhooks-github)). La
signature de GitHub ne porte pas d'horodatage : une livraison capturée était de nouveau acceptée après 90 jours.
Kanop ne garde qu'une empreinte de chaque signature, quelques octets par livraison. Pour garder l'ancienne
durée, indiquez `KANOP_SCRIPTING_DELIVERY_RETENTION_DAYS=90`.

## 0.12.0

### Gitea et Forgejo : statuts de commit lus sur la forge, import de tickets

Kanop lit maintenant sur Gitea et Forgejo les statuts des commits liés dans les dernières 24 heures, avec un
délai croissant par commit (voir [Statut de la CI](/fr/user-guide/repositories/#statut-de-la-ci)). C'est
actif par défaut et cela ajoute des appels sortants de Kanop vers ces forges. Le jeton de la connexion doit
pouvoir lire les statuts de commit, ce que couvre la portée `write:repository`. Pour couper cette lecture,
indiquez `KANOP_SCM_CI_POLL_ENABLED=false` ; les exécutions de Forgejo Actions et les événements de statut de
Gitea arrivent toujours par webhook.

Les tickets des dépôts Gitea et Forgejo liés peuvent maintenant être importés dans le bac à sable (voir
[Importer des tickets](/fr/user-guide/repositories/#importer-des-tickets)). Kanop les lit avec le jeton de la
connexion, qui a besoin de la portée `write:issue`, déjà recommandée pour les commentaires. Ajoutez-la aux
jetons créés sans elle.

## 0.11.0

### Politique de sécurité du contenu sous un sous-chemin

Sous un sous-chemin (`KANOP_BASE_PATH` autre que `/`), la politique de sécurité du contenu nomme maintenant
l'adresse de `KANOP_PUBLIC_URL` au lieu de `'self'` (voir [Sous un sous-chemin](/fr/administration/deployment/#sous-un-sous-chemin)).
Un navigateur qui ouvre Kanop à une autre adresse, comme un nom d'hôte interne ou derrière un proxy qui change
l'en-tête `Host`, refuse ses scripts et ses styles. Ouvrez Kanop à son `KANOP_PUBLIC_URL`, ou corrigez
`KANOP_PUBLIC_URL`.

Quand l'hôte de `KANOP_PUBLIC_URL` est une adresse IP, la politique garde `'self'` et Kanop écrit un
avertissement au démarrage. Un point final dans le nom d'hôte est retiré. À la racine d'un hôte, rien ne change.

### Import des tickets GitHub

Les Product Owners et les Scrum Masters peuvent maintenant importer les tickets d'un dépôt lié dans le bac à
sable (voir [Importer des tickets](/fr/user-guide/repositories/#importer-des-tickets)). Sur GitHub, Kanop les
lit avec le jeton d'accès personnel à granularité fine de la connexion, qui a besoin de la permission de dépôt
Issues: Read. Sans elle, l'import répond que la forge a refusé le jeton. Ajoutez Issues: Read aux jetons GitHub
existants. Les jetons GitLab qui ont la portée `api` n'ont besoin de rien.

## 0.10.0

### App d'automatisation des forges

Les transitions automatiques déclenchées par les événements des forges forment maintenant
l'[app d'automatisation des forges](/fr/user-guide/apps/#automatisation-des-forges). Une instance dont la
licence ne liste pas `forge-automation`, ou qui n'a pas de licence, cesse de les appliquer après la mise à jour.
Les règles sont gardées et s'appliquent de nouveau dès qu'une licence inclut l'app. Dans une instance sous
licence, la mise à jour active l'app dans chaque projet qui avait une règle active : rien n'y change. Les
liens, le statut de la CI et les étiquettes de release restent gratuits.

Activer une règle demande maintenant que l'app soit active, par l'application web, l'API REST
(`PUT /api/v1/projects/{id}/scm/rules`), MCP (`update_scm_rules`) ou la ligne de commande
(`kanop scm-rule update`). Sans la fonctionnalité dans la licence, la réponse est `409 APP_NOT_LICENSED`, et
avec l'app désactivée `409 APP_DISABLED` : activez-la d'abord dans les Apps du projet. Désactiver les règles et
les lire fonctionne toujours. Le projet (`GET /api/v1/projects/{id}`) et ses événements portent maintenant
`apps`, les apps activées avec leur indicateur `active`.

### Adresse publique avec un chemin

Kanop peut maintenant être servi sous un sous-chemin avec `KANOP_BASE_PATH`, voir
[Sous un sous-chemin](/fr/administration/deployment/#sous-un-sous-chemin). Après la mise à jour, Kanop peut
refuser de démarrer, pour la raison suivante.

Kanop refuse de démarrer quand le chemin de `KANOP_PUBLIC_URL` n'est pas `KANOP_BASE_PATH` (`/` par défaut).
Un `KANOP_PUBLIC_URL` comme `https://example.org/kanop` bloque donc le démarrage tant que `KANOP_BASE_PATH=/kanop`
n'est pas indiqué. Une telle adresse n'a jamais fonctionné : les pages chargeaient leurs scripts et appelaient
l'API hors du préfixe. Donnez à `KANOP_BASE_PATH` le chemin de l'adresse publique et transmettez le préfixe sans
le retirer, ou retirez le chemin de `KANOP_PUBLIC_URL`.

La même règle vaut pour `KANOP_ISSUER` quand il est défini : son chemin doit être le chemin de base, son hôte
peut différer. Donnez le chemin de base à l'émetteur, ou laissez `KANOP_ISSUER` vide pour qu'il suive
`KANOP_PUBLIC_URL`.

## 0.9.0

La première version. Depuis une construction des sources antérieure (version `0.0.1-SNAPSHOT`), lisez toutes
les sections de cette version.

### Base migrée par une version plus récente

Kanop refuse maintenant de démarrer sur une base qui contient une migration qu'il ne connaît pas, c'est-à-dire
une base migrée par une version plus récente. Il s'arrête avant de migrer quoi que ce soit et écrit une
`ERROR` qui nomme la version du schéma et la dernière qu'il connaît ; il démarrait avant avec un simple
avertissement. Pour revenir à une version antérieure, restaurez la sauvegarde faite avant la mise à jour, voir
[Revenir en arrière](/fr/administration/operations/#revenir-en-arrière). Les mises à jour avec des migrations
à passer démarrent comme avant.

### Limite d'utilisateurs de la licence

Au-delà du `maxUsers` de la licence, les administrateurs voient maintenant un bandeau sur chaque page et
reçoivent chacun un e-mail. Personne n'est bloqué.
Pour arrêter ces avis, installez une licence pour plus d'utilisateurs ou désactivez les comptes qui ne servent
plus.

La lecture de la licence (`GET /api/v1/admin/license`, MCP `get_license`, `kanop license get`) donne
`activeUsers` et `userLimitExceeded` au lieu de `enabledUsers`. `activeUsers` ne compte pas les comptes créés
par inscription qui attendent encore leur activation. Un script qui lisait `enabledUsers` lit `activeUsers`.

### Enregistrements de l'authentification unique

Kanop ne contient plus `application-sso.yml`, et le profil `sso` ne déclare plus de fournisseur. Déclarez vos
fournisseurs dans votre propre fichier et démarrez Kanop avec `SPRING_CONFIG_IMPORT=file:<chemin>`, voir
[Authentification unique](/fr/administration/sso/#déclarer-un-fournisseur). Un fichier `application-sso.yml`
placé dans le dossier depuis lequel Kanop démarre ou dans son dossier `config/` est toujours lu avec le profil `sso`.

Un identifiant ou un secret de client OIDC qui contient une `${VARIABLE}` non définie arrête maintenant Kanop
au démarrage, en nommant la variable ; avant, Kanop démarrait et chaque connexion échouait. Définissez la
variable, ou retirez l'enregistrement.

### Comptes en attente

Les comptes créés par inscription qui attendent encore leur activation 30 jours après leur inscription sont
maintenant supprimés, avec leurs liens, une fois par heure. Le premier passage après la mise à jour supprime
ceux qui sont déjà plus anciens. Un compte qui a une place dans une équipe ou un projet est gardé. Pour garder
les autres, activez-les d'abord (**Paramètres → Instance → Utilisateurs**, filtre **État** sur **En attente**), ou augmentez
`kanop.auth.email-verification.pending-account-ttl`.

Les comptes en attente n'apparaissent plus dans la recherche d'utilisateurs (`GET /api/v1/users`, MCP
`search_users`), même par leur identifiant exact, et en ajouter un à une équipe ou un projet répond
`404 USER_NOT_FOUND`. Activez le compte, ou laissez l'utilisateur suivre le lien. Les administrateurs activent
un compte avec `POST /api/v1/admin/users/{id}/activation` ou l'outil MCP `activate_user` ; la liste des
utilisateurs accepte `state=PENDING` et chaque compte porte `registrationPending`.

### Changement d'e-mail vérifié par la nouvelle adresse

Un utilisateur qui change son propre e-mail (`PUT /api/v1/me`) ne l'obtient plus tout de suite. La réponse garde
`email` et donne la nouvelle adresse dans `pendingEmail`, qui s'applique une fois suivi le lien envoyé à cette
adresse. L'adresse actuelle reçoit un avis de la demande, puis l'avis habituel une fois le changement fait.

Un script qui changeait l'e-mail d'un utilisateur puis comptait sur la nouvelle adresse suit le lien envoyé
(`POST /api/v1/auth/email-change/confirm` avec `{token}`), ou fait faire le changement par un administrateur :
`PUT /api/v1/admin/users/{id}` et l'outil MCP `update_user` l'appliquent toujours tout de suite. Nouveaux
aussi : `POST /api/v1/me/email-change/resend`, `DELETE /api/v1/me/email-change`, et le champ `pendingEmail` de
`GET /api/v1/me`, qui vaut `null` quand aucun changement n'est en attente.

### Vérification de l'e-mail à l'inscription

Un compte créé par inscription reste maintenant inactif tant que le lien envoyé à son adresse n'est pas suivi.
Se connecter avant répond `BAD_CREDENTIALS`. Les comptes qui existent avant la mise à jour, et ceux que créent
les administrateurs, le premier démarrage ou l'authentification unique, sont actifs.

Avec `KANOP_REGISTRATION_ENABLED=true`, configurez un [serveur de messagerie](/fr/administration/mail/), ou
créez les comptes en tant qu'administrateur. Un script qui s'inscrivait puis se connectait suit d'abord le lien
envoyé, ou utilise `POST /api/v1/admin/users`. `POST /api/v1/auth/register` accepte un `language` facultatif
(`en`, `fr`) pour le compte et son e-mail d'activation ; les nouveaux points d'accès publics sont
`POST /api/v1/auth/registration/confirm` (`{token}`) et `POST /api/v1/auth/registration/resend` (`{email}`).

### Scripts

- Les fichiers d'endpoint lisent leurs secrets dans `KANOP_ENDPOINT_SECRET_<NOM>`, et un fichier dont la
  variable n'est pas définie est rejeté. Renommez chaque `KANOP_SCRIPT_SECRET_<NOM>` utilisé par un
  `auth.secret` d'endpoint en `KANOP_ENDPOINT_SECRET_<NOM>`.
- Un hook ne reçoit que les événements des projets que son utilisateur `runAs` peut lire. Un hook dont les
  `projectKeys` nomment un projet qu'il ne peut pas lire refuse le changement (synchrone) ou laisse un travail
  abandonné `PROJECT_NOT_VISIBLE` (asynchrone). Donnez au compte `runAs` un rôle dans les projets que couvre le
  hook.
- Un fichier de hook de validation (synchrone) qui ne se charge pas refuse les changements qu'il vérifie
  jusqu'à ce qu'il soit corrigé ou retiré. Corrigez les fichiers que l'onglet Fichiers liste en erreur, ou
  retirez-les.
- Une entrée de correspondance `{"user": {"email": ...}}` est ignorée. Désignez les utilisateurs par
  `username`, ou par `issuer` et `subject`.
- Un tableau typé ou un `ArrayBuffer` contient au plus 1 048 576 éléments ou octets. Augmentez
  `kanop.scripting.limits.max-typed-array-length` si un script a besoin de plus, voir
  [Extensions de scripts](/fr/integrations/scripting/#activer-les-scripts).

### Appels sortants

Les appels aux API des forges et les appels des scripts sont maintenant tenus à l'adresse que Kanop a
vérifiée, comme les photos venues de l'authentification unique.

- `KANOP_SCM_ALLOW_HTTP` n'est plus lue : le http simple s'autorise hôte par hôte. Écrivez l'entrée sous la
  forme `http://hote` ou `http://hote:port` dans `KANOP_SCM_ALLOWED_HOSTS` ou `KANOP_SCM_INTERNAL_HOSTS`.
- Un hôte de forge doit pointer vers des adresses publiques, sauf s'il est listé dans la nouvelle
  `KANOP_SCM_INTERNAL_HOSTS` ; sinon les appels vers lui sont refusés. Déplacez une forge de votre propre réseau
  de `KANOP_SCM_ALLOWED_HOSTS` vers `KANOP_SCM_INTERNAL_HOSTS`, voir
  [Hôtes autorisés](/fr/administration/forges/#hôtes-autorisés).
- Dans `kanop-scripting.json`, un hôte de `http.allowedHosts` doit pointer vers des adresses publiques, sinon
  les scripts reçoivent `HTTP_ADDRESS_NOT_ALLOWED`. Déplacez les hôtes de votre propre réseau vers la nouvelle
  liste `http.internalHosts`.
- Un secret de script n'est envoyé qu'aux hôtes auxquels il est lié. La forme en liste `"secrets": ["NOM"]` ne
  lie aucun hôte, et `kanop.http` la refuse avec `SECRET_NOT_ALLOWED`. Écrivez `"secrets": {"NOM": ["hote"]}`,
  voir [Extensions de scripts](/fr/integrations/scripting/).
- Les adresses IPv6 hors de 2000::/3, les adresses SIIT (`::ffff:0:a.b.c.d`) et le relais 6to4
  192.88.99.0/24 sont refusés pour les photos venues de l'authentification unique et tous les autres appels
  sortants. Rien à faire : aucun hôte public ne les utilise.

### Personnalisation depuis un dossier

La personnalisation se règle maintenant dans un dossier du serveur, et ne s'applique qu'avec une
licence qui l'inclut ; sans elle, tout le monde voit l'apparence de Kanop. La
mise à jour supprime le nom, la couleur, le message de connexion, les logos et le favicon réglés dans
l'application web.

Avant la mise à jour, copiez-les dans un dossier : les réglages de `GET /api/v1/branding` dans `branding.json`,
et chaque fichier de l'adresse de `logoDark`, `logoLight` et `favicon` dans `logo-dark.png` ou `.svg`,
`logo-light.png` ou `.svg`, et `favicon.png`. Indiquez ensuite `KANOP_BRANDING_DIR` (voir
[Préparer le dossier](/fr/administration/branding/#préparer-le-dossier)) et installez le fichier de licence
avec `KANOP_LICENSE_FILE`.

Désormais, changez les fichiers du dossier et redémarrez Kanop : écrire sur `/api/v1/admin/branding` et
`/api/v1/admin/branding/assets/{kind}` répond `405`, et l'outil MCP `update_branding` et
`kanop branding update` ont disparu. `GET /api/v1/admin/branding` décrit maintenant le dossier.

Après la mise à jour, ouvrez **Paramètres → Instance → Personnalisation** pour voir quels fichiers ont été
acceptés :

- un logo WebP est refusé : convertissez-le en PNG ou en SVG ;
- un logo SVG trop coûteux à dessiner (beaucoup d'éléments, chaînes de `use`, filtres lourds) ou écrit en
  XML 1.1 est refusé, et le logo de Kanop s'affiche à sa place : simplifiez-le ou exportez-le de nouveau en
  XML 1.0, voir [Fichiers](/fr/administration/branding/#fichiers) ;
- les logos PNG sont réduits à 1024 px, et le favicon à 256 px ;
- un nom de produit ou un message de connexion qui contient des caractères de mise en forme invisibles
  (forçages de direction, espaces de largeur nulle, séparateurs de ligne ou de paragraphe) est refusé et le
  texte par défaut s'applique. Retirez ces caractères de `branding.json` et redémarrez Kanop. Le liant et
  l'antiliant sans chasse restent permis.

### Tentatives de connexion et inscription

Les mots de passe erronés ne bloquent plus le compte : ils font attendre les connexions depuis cette adresse,
voir [Tentatives de connexion](/fr/administration/configuration/#tentatives-de-connexion).
`423 ACCOUNT_LOCKED` est remplacé par `429 RATE_LIMITED` avec `Retry-After` : un client qui gérait le premier
gère le second. Les réglages sous `kanop.auth.lockout` gardent leur nom ; `duration` est désormais l'attente
la plus longue.

`POST /api/v1/auth/register` répond `202 Accepted` sans corps, même pour une adresse e-mail qui a déjà un
compte, dont le propriétaire est prévenu par e-mail. Un script qui lisait le compte créé dans la réponse se
connecte et lit `GET /api/v1/me`. Un compte désactivé répond `BAD_CREDENTIALS` à un mauvais mot de passe ;
`ACCOUNT_DISABLED` ne vient qu'avec le bon.

### Réglages de déploiement sûrs

Kanop démarre maintenant avec des réglages sûrs, et c'est à vous d'activer ceux qui ouvrent l'accès. Vérifiez chaque
ligne avant la mise à jour.

| Changement | Que faire |
| --- | --- |
| L'inscription libre est désactivée par défaut | Pour la garder, indiquez `KANOP_REGISTRATION_ENABLED=true` |
| L'authentification unique ne crée plus de comptes par défaut. Les identités déjà liées continuent de fonctionner ; la première connexion d'une identité inconnue est refusée | Indiquez `KANOP_SSO_AUTO_PROVISION=true` si votre fournisseur d'identité ne connaît que des personnes qui doivent avoir un compte, comme l'annuaire de votre organisation |
| Le cookie de session est `Secure` et HSTS est envoyé, même sans le profil `prod` | Rien derrière HTTPS ou sur `http://localhost`. Pour du http simple sur un autre hôte, en développement seulement, indiquez `KANOP_COOKIE_SECURE=false` (ignoré avec `prod`) ; le navigateur a quand même besoin de HTTPS à cause du cookie CSRF |
| Le cookie CSRF s'appelle `__Host-XSRF-TOKEN` (avant `XSRF-TOKEN`), il est toujours `Secure`, et son jeton n'est accepté que dans l'en-tête `X-XSRF-TOKEN`, jamais dans un paramètre de formulaire `_csrf` | Les scripts qui se connectent comme un navigateur lisent le nouveau nom de cookie. Les navigateurs joignent Kanop en HTTPS ou sur `http://localhost`, `http://127.0.0.1` |
| Chaque réponse porte `Content-Security-Policy`, `Referrer-Policy: same-origin` et `Permissions-Policy` | Retirez ces en-têtes de votre reverse proxy s'il les ajoute, voir [En-têtes de sécurité](/fr/administration/deployment/#en-têtes-de-sécurité) |
| Avec `prod`, `KANOP_PUBLIC_URL` est obligatoire et doit être en `https://` (`http://` seulement pour `localhost`, `127.0.0.1`, `[::1]`) | Indiquez l'adresse qu'ouvrent les utilisateurs. Le démarrage échoue avant la migration de la base |
| Avec `prod`, les en-têtes transférés sont lus depuis les proxys de confiance (`KANOP_FORWARD_HEADERS` vaut `native` par défaut) | Rien derrière un proxy. Sans proxy, indiquez `KANOP_FORWARD_HEADERS=none`, voir [Derrière un reverse proxy](/fr/administration/deployment/#derrière-un-reverse-proxy) |
| L'image Docker inclut toujours le profil `prod` | Donnez à l'image un `KANOP_PUBLIC_URL` et un keystore ; `KANOP_JWT_ALLOW_GENERATED_KEY` est refusé. Ajoutez vos propres profils avec `SPRING_PROFILES_ACTIVE` |
| L'image Docker vérifie elle-même sa santé (`HEALTHCHECK`) | Retirez un contrôle de santé à vous qui fait la même chose, ou gardez-le : le vôtre l'emporte |
