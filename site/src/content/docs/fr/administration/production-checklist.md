---
title: Liste de contrôle de production
description: Ce qu'il faut régler, garder secret, dimensionner, ouvrir dans le pare-feu et vérifier avant que des gens utilisent une instance Kanop.
---

## Configuration minimale

- [ ] Une base PostgreSQL 16, 17 ou 18 et un compte qui peut créer des tables dans un schéma, voir
  [PostgreSQL existant](/fr/administration/existing-postgresql/). Quand la base est sur une autre machine,
  indiquez `sslmode=verify-full` dans `KANOP_DB_URL` : la valeur par défaut du pilote se rabat sur le texte en
  clair, voir [TLS](/fr/administration/existing-postgresql/#tls).
- [ ] Une version fixée : l'image Docker `ghcr.io/hagnox/kanop:0.17.0`, ou l'archive avec Java 25 vérifiée avec le
  SHA-256 de la page de sa release. Les deux tournent toujours avec le profil `prod`, voir [Image
  Docker](/fr/administration/deployment/#image-docker) et [Versions](/fr/administration/deployment/#versions).
- [ ] `KANOP_PUBLIC_URL`, l'adresse `https://` qu'ouvrent les utilisateurs, à la racine d'un nom d'hôte qui
  lui est propre. Choisissez-la une fois pour toutes : chaque jeton la porte, et la changer plus tard invalide
  tous les jetons émis auparavant, voir [Changer l'adresse publique](#changer-ladresse-publique).
- [ ] Un keystore de signature des jetons, voir [plus bas](#keystore-de-signature-des-jetons).
- [ ] Un reverse proxy qui termine le TLS, voir [Derrière un reverse
  proxy](/fr/administration/deployment/#derrière-un-reverse-proxy). Kanop ne fait confiance aux en-têtes
  `X-Forwarded-*` que s'ils viennent d'adresses privées ou de bouclage. Un proxy ailleurs, ou d'autres machines de
  ces plages qui peuvent joindre Kanop, demandent `SERVER_TOMCAT_REMOTEIP_INTERNALPROXIES`, voir [Qui peut envoyer
  les en-têtes transférés](/fr/administration/deployment/#qui-peut-envoyer-les-en-têtes-transférés).
- [ ] Le premier administrateur : `KANOP_ADMIN_USERNAME`, `KANOP_ADMIN_EMAIL` et un `KANOP_ADMIN_PASSWORD` de
  12 à 128 caractères. Kanop ne crée le compte que tant qu'aucun administrateur n'existe. Sans
  `KANOP_ADMIN_EMAIL`, le compte reçoit l'adresse `<identifiant>@localhost` et ne peut pas recevoir d'e-mail de
  réinitialisation. Retirez le mot de passe de l'environnement une fois le compte créé.
- [ ] La messagerie, pour l'inscription, la réinitialisation des mots de passe et les notifications :
  `KANOP_MAIL_FROM` et les propriétés `spring.mail.*` de votre relais, avec STARTTLS obligatoire comme dans le
  fichier ci-dessous. Le port 465 se règle autrement, voir
  [Votre relais de messagerie](/fr/administration/mail/#votre-relais-de-messagerie). Sans elle, aucun e-mail
  ne part.
- [ ] `KANOP_REPORTS_TIME_ZONE`, comme `Europe/Paris` : les jours des graphiques le suivent. Sans lui, ils
  suivent le fuseau du serveur, UTC dans l'image Docker.
- [ ] L'authentification unique, si vous l'utilisez, voir [Authentification unique](/fr/administration/sso/).
  L'inscription libre (`KANOP_REGISTRATION_ENABLED`) et la création de comptes à la première authentification
  unique (`KANOP_SSO_AUTO_PROVISION`) restent désactivées tant que vous ne les activez pas, voir
  [Inscription](/fr/administration/configuration/#inscription).
- [ ] Si des gens connectent des clients MCP, l'adresse de retour de chaque client dans
  `KANOP_OAUTH_REDIRECT_URIS`. La valeur par défaut n'accepte que le MCP Inspector sur `127.0.0.1`, voir
  [Client OAuth pour les clients MCP](/fr/administration/tokens/#client-oauth-pour-les-clients-mcp).
- [ ] Si des projets connectent une forge (GitHub, GitLab, Gitea, Forgejo, Bitbucket Cloud),
  `KANOP_SCM_ENCRYPTION_KEY`, voir [Configuration](/fr/administration/configuration/).
- [ ] Une sauvegarde quotidienne de la base et des fichiers que Kanop ne garde pas dedans (keystore, clés,
  fichier d'environnement), voir [Quoi sauvegarder](/fr/administration/operations/#quoi-sauvegarder),
  et les sondes dans votre supervision, voir [État et sondes](/fr/administration/operations/#état-et-sondes).

Le fichier d'environnement d'une instance type avec l'image Docker. Rendez-le lisible par root seulement ou,
avec l'archive, par le seul compte qui fait tourner Kanop. Les chemins `/run/kanop/` sont ceux du conteneur :
montez-y le keystore, voir [Image Docker](/fr/administration/deployment/#image-docker), et le certificat de
l'autorité de la base, voir [TLS](/fr/administration/existing-postgresql/#tls).

```properties
KANOP_DB_URL=jdbc:postgresql://db.example.org:5432/kanop?sslmode=verify-full&sslrootcert=/run/kanop/db-ca.crt
KANOP_DB_USER=kanop
KANOP_DB_PASSWORD=...
KANOP_PUBLIC_URL=https://kanop.example.org
KANOP_JWT_KEYSTORE=file:/run/kanop/kanop.p12
KANOP_JWT_KEYSTORE_PASSWORD=...
KANOP_ADMIN_USERNAME=admin
KANOP_ADMIN_EMAIL=admin@example.org
KANOP_ADMIN_PASSWORD=...
KANOP_MAIL_FROM=kanop@example.org
SPRING_MAIL_HOST=smtp.example.org
SPRING_MAIL_PORT=587
SPRING_MAIL_USERNAME=kanop@example.org
SPRING_MAIL_PASSWORD=...
SPRING_MAIL_PROPERTIES_MAIL_SMTP_AUTH=true
SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_ENABLE=true
SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_REQUIRED=true
SPRING_MAIL_PROPERTIES_MAIL_SMTP_SSL_CHECKSERVERIDENTITY=true
KANOP_REPORTS_TIME_ZONE=Europe/Paris
KANOP_SCM_ENCRYPTION_KEY=...
JAVA_TOOL_OPTIONS=-Xmx1g
```

Lancez le conteneur avec une limite de 2 Go de mémoire (`--memory 2g`, ou `mem_limit: 2g` dans un fichier
compose) ; le tas Java en prend 1 Go, voir [Dimensionnement](#dimensionnement). Toutes les autres variables
sont dans [Configuration](/fr/administration/configuration/).

## Secrets

| Secret | Nécessaire | En cas de fuite |
| --- | --- | --- |
| `KANOP_DB_PASSWORD` | toujours | changez le mot de passe du compte de la base, puis la variable |
| `SPRING_FLYWAY_PASSWORD` | avec un compte séparé pour les migrations, voir [PostgreSQL existant](/fr/administration/existing-postgresql/) | changez le mot de passe de ce compte, puis la variable |
| Fichier keystore et `KANOP_JWT_KEYSTORE_PASSWORD` | toujours avec `prod` | n'importe qui peut signer des jetons pour n'importe quel utilisateur : [remplacez le keystore](#changer-le-keystore) tout de suite |
| `KANOP_SCM_ENCRYPTION_KEY` | quand un projet connecte une forge | avec une sauvegarde de la base, les jetons et secrets de webhook des forges deviennent lisibles. Révoquez-les sur la forge, générez une nouvelle clé (`openssl rand -base64 32`), redémarrez Kanop avec elle, puis saisissez un nouveau jeton et un nouveau secret de webhook sur chaque connexion de forge |
| `KANOP_ASSISTANT_ENCRYPTION_KEY` | quand le fournisseur de l'assistant demande une clé d'API, voir [Assistant](/fr/administration/assistant/) (la clé des forges sert quand elle est vide) | avec un dump de la base, la clé d'API du fournisseur peut être lue. Révoquez-la chez le fournisseur, définissez une nouvelle clé, redémarrez Kanop, puis saisissez une nouvelle clé d'API sur la page Assistant |
| Secrets des clients OIDC | avec OIDC, voir [Authentification unique](/fr/administration/sso/#dans-un-fichier-de-configuration) | créez un nouveau secret chez le fournisseur, puis renseignez la variable (`SPRING_SECURITY_OAUTH2_CLIENT_REGISTRATION_<ID>_CLIENTSECRET`, ou celle que nomme un `${...}` du fichier d'authentification unique) |
| Paire de clés SAML, les fichiers nommés dans le fichier d'authentification unique | avec des requêtes SAML signées, voir [Clé du fournisseur de service SAML](/fr/administration/sso/#clé-du-fournisseur-de-service-saml) | créez une nouvelle paire de clés, donnez le certificat au fournisseur et remplacez les fichiers |
| `SPRING_MAIL_PASSWORD` | quand le relais demande une authentification | changez-le sur le relais |
| `KANOP_SCRIPT_SECRET_<NOM>`, `KANOP_ENDPOINT_SECRET_<NOM>` | avec les [scripts](/fr/integrations/scripting/) | remplacez la valeur aux deux bouts |
| `KANOP_ADMIN_PASSWORD` | au premier démarrage seulement | changez le mot de passe de ce compte |

Gardez les secrets dans le fichier d'environnement. Le fichier d'authentification unique ne contient alors que des
`${VARIABLE}` et se stocke comme n'importe quel autre réglage. Kanop n'écrit jamais ces valeurs dans son journal. Ce que
coûte la perte de chaque fichier ou clé est dans [Quoi
sauvegarder](/fr/administration/operations/#quoi-sauvegarder) ; un mot de passe de base, de messagerie ou de script
perdu ne coûte rien, puisque vous posez une nouvelle valeur aux deux bouts.

## Keystore de signature des jetons

Chaque jeton d'accès émis par Kanop, personnel ou OAuth (ligne de commande, clients MCP, scripts), est signé
avec une seule clé RSA : l'entrée `kanop` d'un keystore PKCS#12. Générez-la avec la commande `keytool` de
[Image Docker](/fr/administration/deployment/#image-docker), rendez-la lisible par le seul compte qui fait
tourner Kanop (uid 10001 dans l'image), et gardez-en une copie avec les sauvegardes, à part des sauvegardes de
la base.

### Changer le keystore

Kanop ne garde qu'une clé, sans la précédente : une nouvelle clé invalide tous les jetons signés avec
l'ancienne. Changez de clé quand elle a pu fuiter, ou quand votre politique le demande :

1. Générez un nouveau keystore sous un autre nom de fichier, par exemple `/etc/kanop/kanop-2027.p12`,
   appartenant à l'uid 10001 et lisible par lui seul (`chown 10001 ...`, `chmod 400 ...`).
2. Avec l'image Docker, montez le nouveau fichier au même endroit (`-v
   /etc/kanop/kanop-2027.p12:/run/kanop/kanop.p12:ro`, ou `KANOP_KEYSTORE_FILE` avec le fichier compose de la
   version), indiquez son `KANOP_JWT_KEYSTORE_PASSWORD`, et recréez le conteneur (`docker compose up -d`) : un
   simple redémarrage garde l'ancien montage. Avec l'archive, faites pointer `KANOP_JWT_KEYSTORE` et
   `KANOP_JWT_KEYSTORE_PASSWORD` dessus et redémarrez Kanop.
3. Prévenez les utilisateurs : ils doivent se reconnecter dans le navigateur, les jetons d'accès personnels
   sont refusés et doivent être recréés (**Paramètres → Mon compte → Jetons d'accès**), et les clients MCP demandent une
   nouvelle autorisation. Mettez à jour les jetons des tâches de CI et des scripts.

Une fois que Kanop tourne avec le nouveau keystore et qu'un jeton nouvellement créé fonctionne, supprimez
l'ancien keystore et ses sauvegardes, pour qu'aucune restauration ne remette l'ancienne clé en service.

## Changer l'adresse publique

Chaque jeton nomme l'adresse publique deux fois : comme émetteur (`iss`) et dans son audience
(`<adresse publique>/mcp`, `<adresse publique>/api`). `KANOP_ISSUER` ne change que l'émetteur, et l'audience
suit toujours `KANOP_PUBLIC_URL` : garder l'ancienne adresse dans `KANOP_ISSUER` ne sauve donc pas les anciens
jetons. Laissez `KANOP_ISSUER` vide.

Après un changement de `KANOP_PUBLIC_URL` :

1. Faites pointer le reverse proxy et son certificat vers le nouveau nom d'hôte, et redémarrez Kanop avec la
   nouvelle valeur.
2. Déclarez les nouvelles adresses chez chaque fournisseur d'authentification unique : l'URI de redirection
   OIDC, et l'identifiant d'entité et l'adresse de réponse SAML, voir
   [Adresses à déclarer chez le fournisseur](/fr/administration/sso/#adresses-à-déclarer-chez-le-fournisseur).
3. Changez l'adresse du webhook sur chaque forge : **Configuration du webhook**, sous chaque connexion, donne
   la nouvelle.
4. Donnez leur nouvelle adresse à ceux qui appellent les endpoints de script.
5. Prévenez les utilisateurs : les jetons d'accès personnels sont refusés et doivent être recréés
   (**Paramètres → Mon compte → Jetons d'accès**). Les clients MCP se connectent à la nouvelle adresse et demandent une
   nouvelle autorisation ; la ligne de commande se reconnecte avec un nouveau jeton (`kanop login --url
   <nouvelle adresse> --token-stdin`). Les liens des e-mails envoyés avant le changement pointent vers
   l'ancienne adresse.

`KANOP_OAUTH_REDIRECT_URIS` contient les adresses de retour des clients MCP, pas l'adresse de Kanop : elle ne
change pas.

## Dimensionnement

Kanop se compose d'un processus Java et d'une base PostgreSQL. Les photos de profil et tous les autres fichiers
envoyés sont stockés dans la base : le serveur n'a besoin d'aucun dossier de données.

| Ressource | Pour commencer | Pourquoi |
| --- | --- | --- |
| Mémoire du conteneur Kanop | une limite de 2 Go (`--memory 2g`), avec `JAVA_TOOL_OPTIONS=-Xmx1g` | jusqu'à 450 Mo environ ont été mesurés hors du tas Java : un tas de 1 Go leur laisse la place |
| Processeur | 2 cœurs | le démarrage, une minute environ, les occupe ; au repos, Kanop n'en utilise presque pas |
| PostgreSQL | votre petite instance habituelle | une base vide fait 8 Mo |
| Disque des sauvegardes | dix fois la taille de la sauvegarde quotidienne | gardez plusieurs jours de sauvegardes |

Ces chiffres viennent d'un test de charge de novembre 2026, avec PostgreSQL 18 et un tas Java limité à
512 Mo : deux sessions de navigateur ont travaillé sans pause pendant huit minutes sur les tableaux, le
backlog, la planification, les commentaires, les photos et les mises à jour en direct. Le tas utilisé après
chaque collecte est resté vers 135 Mo, le processus entier a utilisé de 820 à 950 Mo, et la base a pris 3 Mo.
Un passage plus court a fait environ 150 requêtes par seconde en moyenne, 260 au pic, avec jusqu'à 62 flux de
mises à jour en direct ouverts. Une équipe de quelques dizaines de personnes en fait bien moins.

Donnez plus de mémoire à Kanop quand le journal montre `OutOfMemoryError` ou que le conteneur est redémarré
pour sa limite de mémoire, et suivez le processeur et la mémoire du conteneur dans votre supervision, voir
[Métriques](/fr/administration/operations/#métriques).

## Une seule instance

Faites tourner une seule instance Kanop par base. Kanop garde en mémoire un état qu'une seconde instance ne
verrait pas :

- les sessions des navigateurs : un utilisateur connecté sur une instance est anonyme sur l'autre ;
- les mises à jour en direct : un changement fait par une instance n'atteint que les navigateurs connectés à
  elle ;
- les autorisations et consentements OAuth : un jeton émis à un client MCP par une instance est refusé par
  l'autre ;
- les compteurs de tentatives de connexion et les limites de flux, que chaque instance compterait de son côté.

:::caution
Kanop ne détecte pas une seconde instance et n'a pas de mode cluster. Une seconde instance sur la même base
démarre sans avertissement ; les utilisateurs sont alors déconnectés dès qu'une requête arrive sur l'autre
instance, et ne voient pas les changements faits par elle.
:::

Pour la disponibilité, comptez sur une politique de redémarrage (`--restart unless-stopped`, ou votre
orchestrateur) et sur les sauvegardes. Kanop démarre en une minute environ ; un redémarrage déconnecte les
utilisateurs dans le navigateur et oblige les clients MCP à demander une nouvelle autorisation, tandis que
les jetons d'accès personnels continuent de fonctionner. Pendant une mise à jour, arrêtez l'ancienne instance avant que la nouvelle démarre, voir
[Mettre à jour](/fr/administration/operations/#mettre-à-jour).

## Ports et pare-feu

En entrée :

| Port | Depuis | Pour |
| --- | --- | --- |
| 443 (et 80 pour la redirection) sur le proxy | les utilisateurs, les clients MCP, la ligne de commande ; les forges qui envoient des webhooks à `/api/v1/scm/webhooks/` ; ceux qui appellent les endpoints de script | tout |
| 8080 sur Kanop (`SERVER_PORT`) | le reverse proxy seulement | le trafic transmis |
| `KANOP_MANAGEMENT_PORT` sur Kanop, s'il est défini | Prometheus seulement, jamais le proxy. Il écoute sur `KANOP_MANAGEMENT_ADDRESS` : `127.0.0.1` avec l'archive, `0.0.0.0` dans l'image, à publier donc sur `127.0.0.1` ou un réseau de supervision | les [métriques](/fr/administration/operations/#métriques) |

En sortie, depuis Kanop :

| Vers | Port | Quand |
| --- | --- | --- |
| PostgreSQL | 5432, ou le port de `KANOP_DB_URL` | toujours |
| Votre relais de messagerie | 587, ou 465 | quand la messagerie est réglée |
| Le fournisseur OIDC : l'hôte de `issuer-uri` et les hôtes de jeton, de clés et d'informations utilisateur de son document de découverte (`login.microsoftonline.com` et `graph.microsoft.com` pour Entra ID) | 443 | avec OIDC |
| Le fournisseur SAML (hôte de `metadata-uri`) | 443 | avec SAML et une adresse de métadonnées |
| Les hôtes des photos de profil désignés par le fournisseur | 443 | avec un claim ou un attribut de photo, voir [Photo de profil](/fr/administration/sso/#photo-de-profil) |
| `api.github.com`, `gitlab.com`, `api.bitbucket.org`, vos propres forges (`KANOP_SCM_ALLOWED_HOSTS`, `KANOP_SCM_INTERNAL_HOSTS`) | 443, ou le port de la forge | quand un projet connecte une forge |
| Le fournisseur de modèles de l'assistant (son URL de base) | 443, ou le port de l'URL de base | quand l'[assistant](/fr/administration/assistant/) est configuré |
| Les hôtes listés dans le fichier des scripts | 443, ou le port listé | avec les [scripts](/fr/integrations/scripting/) |

Rien d'autre : Kanop n'envoie aucune donnée d'usage et ne cherche pas de mise à jour. Les navigateurs joignent
eux-mêmes le fournisseur d'identité pour sa page de connexion.

## Avant d'ouvrir

- [ ] Kanop démarre : le journal montre `Started KanopApplication` puis, au premier démarrage,
  `Bootstrap administrator '<username>' created`. Une ligne `Bootstrap admin skipped` dit pourquoi le compte
  n'a pas été créé : un mot de passe hors de 12 à 128 caractères, ou un identifiant déjà pris par un compte qui
  n'est pas administrateur. Un réglage refusé est nommé dans le journal, voir
  [Ce que prod vérifie au démarrage](/fr/administration/deployment/#ce-que-prod-vérifie-au-démarrage).
- [ ] Les vérifications de [Vérifier le proxy](/fr/administration/deployment/#vérifier-le-proxy) passent.
- [ ] L'administrateur se connecte, s'envoie un e-mail de réinitialisation du mot de passe et, avec
  l'authentification unique, se connecte par chaque fournisseur.
- [ ] Une sauvegarde a été faite et relue avec `pg_restore --list`, voir
  [Sauvegarder](/fr/administration/operations/#sauvegarder).
- [ ] Avant chaque mise à jour, lisez les [notes de mise à jour](/fr/administration/upgrade-notes/).
