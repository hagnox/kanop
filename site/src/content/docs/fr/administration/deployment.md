---
title: Déploiement
description: Faire tourner l'image Docker ou l'archive de la version derrière un reverse proxy HTTPS avec le profil prod.
---

Kanop sert du HTTP simple sur le port 8080. En production, il tourne avec le profil `prod`, derrière un
reverse proxy qui termine le TLS. Sauvegardes, mises à jour, sondes et journaux sont décrits sur la page
[Exploitation](/fr/administration/operations/).

## Versions

Kanop suit le [versionnage sémantique](https://semver.org/lang/fr/), en versions 0.x jusqu'à la 1.0.0. Chaque
version se télécharge depuis [GitHub](https://github.com/hagnox/kanop/releases), sous forme des archives
décrites dans [Démarrage](/fr/getting-started/#fichiers-de-la-version). Son image Docker est `ghcr.io/hagnox/kanop`,
étiquetée avec la version complète (`0.17.0`), la version mineure (`0.17`) et la version majeure (`0`). Une
préversion, comme `1.0.0-rc.1`, n'a que sa propre étiquette.

Fixez une version complète, comme `ghcr.io/hagnox/kanop:0.17.0`, ou un condensé (digest). Les étiquettes
`0.17` et `0` suivent chaque nouvelle version, et il n'existe pas d'étiquette `latest`. Lisez les
[notes de mise à jour](/fr/administration/upgrade-notes/) avant de changer de version.

Vérifiez une archive téléchargée avec le SHA-256 donné sur la page de sa release :

```bash
sha256sum kanop-0.17.0.tar.gz
```

Pour fixer l'image par son condensé, affichez-le une fois et écrivez-le à la place de l'étiquette. L'image
porte aussi les labels OCI `org.opencontainers.image.version`, `revision` (le commit), `created`, `source` et
`licenses`.

```bash
docker pull ghcr.io/hagnox/kanop:0.17.0
docker image inspect --format '{{index .RepoDigests 0}}' ghcr.io/hagnox/kanop:0.17.0
```

## Image Docker

L'image est construite pour `linux/amd64` et `linux/arm64`, sur `eclipse-temurin:25-jre` fixée par condensé.
Elle tourne sous l'utilisateur non root `kanop` (uid 10001) et vérifie elle-même `GET /actuator/health` toutes
les 10 secondes.

L'image inclut toujours le profil `prod`, par `SPRING_PROFILES_INCLUDE=prod`. Ajoutez d'autres profils avec
`SPRING_PROFILES_ACTIVE`, par exemple `SPRING_PROFILES_ACTIVE=mail`. Si vous définissez vous-même
`SPRING_PROFILES_INCLUDE`, gardez-y `prod` : sans lui, Kanop saute les vérifications décrites dans
[Ce que prod vérifie au démarrage](#ce-que-prod-vérifie-au-démarrage).

Les jetons sont signés avec une clé stockée dans un keystore que vous créez une fois, hors de l'image. Lancez
ces commandes en root : les fichiers de `/etc/kanop` appartiennent à root, et le keystore est ensuite donné à
l'uid 10001. Le `keytool` de l'image, ou de n'importe quel Java, demande le mot de passe du keystore :

```bash
mkdir -p /etc/kanop
docker run --rm -it --user 0 -v /etc/kanop:/out --entrypoint keytool ghcr.io/hagnox/kanop:0.17.0 \
  -genkeypair -alias kanop -keyalg RSA -keysize 2048 -storetype PKCS12 \
  -keystore /out/kanop.p12 -validity 3650 -dname CN=kanop
chown 10001 /etc/kanop/kanop.p12 && chmod 400 /etc/kanop/kanop.p12
```

Gardez les secrets dans un fichier d'environnement lisible par root seulement, `/etc/kanop/kanop.env`
(`chmod 600`). L'archive en contient un modèle, `config/kanop.env.example`, et
[Configuration](/fr/administration/configuration/) liste toutes les variables. Écrivez une ligne
`NOM=valeur` par variable ; les valeurs sont prises telles quelles, sans guillemets ni substitution de
variables. Ces lignes sont le minimum : ajoutez le premier administrateur (`KANOP_ADMIN_USERNAME`,
`KANOP_ADMIN_EMAIL`, `KANOP_ADMIN_PASSWORD`) pour le premier démarrage, et voyez la
[liste de contrôle de production](/fr/administration/production-checklist/#configuration-minimale) pour un
fichier complet :

```properties
KANOP_DB_URL=jdbc:postgresql://db.example.org:5432/kanop
KANOP_DB_PASSWORD=...
KANOP_PUBLIC_URL=https://kanop.example.org
KANOP_JWT_KEYSTORE=file:/run/kanop/kanop.p12
KANOP_JWT_KEYSTORE_PASSWORD=...
JAVA_TOOL_OPTIONS=-Xmx1g
```

Démarrez ensuite le conteneur. Il reçoit une limite de 2 Go de mémoire, dont 1 Go pour le tas Java, voir
[Dimensionnement](/fr/administration/production-checklist/#dimensionnement) :

```bash
docker run -d --name kanop --restart unless-stopped --memory 2g -p 127.0.0.1:8080:8080 \
  --env-file /etc/kanop/kanop.env -v /etc/kanop/kanop.p12:/run/kanop/kanop.p12:ro \
  ghcr.io/hagnox/kanop:0.17.0
```

Kanop est prêt quand `docker logs -f kanop` affiche `Started KanopApplication`, une minute environ après le
démarrage. `docker ps` montre alors le conteneur `healthy`, et `curl http://127.0.0.1:8080/actuator/health`
renvoie `"status":"UP"`. Si le conteneur s'arrête, la fin de son journal nomme le réglage à corriger, voir
[Ce que prod vérifie au démarrage](#ce-que-prod-vérifie-au-démarrage).

Les propriétés Spring Boot qui n'ont pas de variable `KANOP_`, comme celles de la
[messagerie](/fr/administration/mail/), s'écrivent en variables dans le fichier d'environnement
(`SPRING_MAIL_HOST=smtp.example.org`) ou en arguments après le nom de l'image :
`ghcr.io/hagnox/kanop:0.17.0 --spring.mail.host=smtp.example.org`.

Un fichier compose lance le même conteneur avec les fichiers de `/etc/kanop`, sur votre base ou sur un
PostgreSQL intégré pour un essai. [Docker Compose](/fr/administration/existing-postgresql/#docker-compose) le
donne à copier, avec le compte de la base, le TLS vers la base et le pool de connexions.

## Archive

L'archive `kanop-0.17.0.tar.gz` (`.zip` pour Windows) fait tourner Kanop avec Java 25, sans Docker. Son
`bin/kanop` lit le même fichier d'environnement que l'image, dans `config/kanop.env` ou à l'endroit donné par
`KANOP_ENV_FILE`, et inclut lui aussi toujours le profil `prod`.
[Démarrage](/fr/getting-started/#avec-java-depuis-larchive) montre un premier démarrage.

Sur un serveur Linux, décompressez-la dans `/opt/kanop/kanop-0.17.0`, faites pointer `/opt/kanop/current`
dessus, et lancez-la avec systemd sous un compte dédié. En root, depuis le dossier qui contient l'archive
téléchargée, créez le compte, décompressez l'archive, copiez le modèle de réglages dans `/etc/kanop` et créez-y
le keystore (`keytool` est livré avec Java et demande le mot de passe du keystore) :

```bash
useradd --system --home-dir /opt/kanop --shell /usr/sbin/nologin kanop
mkdir -p /opt/kanop /etc/kanop && tar -xzf kanop-0.17.0.tar.gz -C /opt/kanop && ln -sfn kanop-0.17.0 /opt/kanop/current
cp /opt/kanop/current/config/kanop.env.example /etc/kanop/kanop.env
keytool -genkeypair -alias kanop -keyalg RSA -keysize 2048 -storetype PKCS12 \
  -keystore /etc/kanop/kanop.p12 -validity 3650 -dname CN=kanop
```

Remplissez `/etc/kanop/kanop.env`. Le modèle fait déjà pointer `KANOP_JWT_KEYSTORE` vers
`file:/etc/kanop/kanop.p12`. Ne laissez ensuite que le compte `kanop` lire les deux fichiers :

```bash
chown kanop /etc/kanop/kanop.env /etc/kanop/kanop.p12 && chmod 400 /etc/kanop/kanop.env /etc/kanop/kanop.p12
```

```ini title="/etc/systemd/system/kanop.service"
[Unit]
Description=Kanop
After=network-online.target
Wants=network-online.target

[Service]
User=kanop
WorkingDirectory=/opt/kanop
Environment=KANOP_ENV_FILE=/etc/kanop/kanop.env
# Environment=JAVA_HOME=/opt/java/jdk-25
ExecStart=/opt/kanop/current/bin/kanop
SuccessExitStatus=143
Restart=on-failure
NoNewPrivileges=true
ProtectSystem=full
ProtectHome=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

```bash
systemctl daemon-reload && systemctl enable --now kanop
journalctl -u kanop -f
```

Kanop est prêt quand le journal affiche `Started KanopApplication` ;
`curl http://127.0.0.1:8080/actuator/health` renvoie alors `"status":"UP"`.

`bin/kanop` lit le fichier d'environnement comme `docker --env-file`, ignore les lignes vides et celles qui
commencent par `#`, et s'arrête sur une ligne qui n'est pas de la forme `NOM=valeur`. Les valeurs du fichier
remplacent celles de l'environnement. `JAVA_HOME` choisit le Java 25 à utiliser et `JAVA_OPTS` ajoute des
options de la JVM.

Kanop écoute sur le port 8080 de toutes les interfaces. Quand le reverse proxy tourne sur la même machine,
ajoutez `SERVER_ADDRESS=127.0.0.1` au fichier d'environnement. Pour mettre à jour, décompressez la nouvelle
version à côté de l'ancienne, déplacez le lien `current` et redémarrez, en suivant
[Exploitation](/fr/administration/operations/#mettre-à-jour).

## Ce que prod vérifie au démarrage

Avec `prod`, Kanop refuse de démarrer dans deux cas, et son journal indique quoi corriger :

- `KANOP_PUBLIC_URL` manque ou ne commence pas par `https://`. Le `http://` simple n'est accepté que pour
  `localhost`, `127.0.0.1` et `[::1]`, pour pouvoir essayer l'image sur une seule machine. Cette vérification
  a lieu avant la migration de la base.
- Aucun keystore n'est fourni (`KANOP_JWT_KEYSTORE`, `KANOP_JWT_KEYSTORE_PASSWORD`). Une clé générée est
  refusée.

```text
Binding to target org.tbounsiar.kanop.config.KanopProperties failed:

    Property: kanop.publicUrl
    Value: ""
    Reason: kanop.public-url (KANOP_PUBLIC_URL) must be set to the address users open Kanop at, such as https://kanop.example.org
```

Le cookie de session et le cookie CSRF `__Host-XSRF-TOKEN` sont toujours `Secure`, et chaque réponse porte
`Strict-Transport-Security: max-age=31536000 ; includeSubDomains`, quoi que disent les en-têtes transférés.
Une instance locale sur `http://localhost:8080` fonctionne quand même : les navigateurs acceptent les cookies
`Secure` venant de `http://localhost` et ignorent cet en-tête en http simple. Une fois qu'un navigateur l'a
reçu en HTTPS, il refuse le http simple pour cet hôte et ses sous-domaines pendant un an.

L'inscription libre et la création de comptes à la première authentification unique restent désactivées tant
que vous ne les activez pas, voir [Inscription](/fr/administration/configuration/#inscription).

## Derrière un reverse proxy

Le proxy termine le TLS et transmet à Kanop en http. Avec `prod`, Kanop lit `X-Forwarded-For`,
`X-Forwarded-Proto`, `X-Forwarded-Host` et `X-Forwarded-Port` (`KANOP_FORWARD_HEADERS=native`), mais seulement
quand ils viennent d'un proxy de confiance. Par défaut, ce sont les plages privées, de bouclage et lien-local :
`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `100.64.0.0/10`, `169.254.0.0/16`, `127.0.0.0/8`, `::1`,
`fc00::/7` et `fe80::/10`. Kanop voit alors la vraie adresse du client, sur laquelle s'appuient les limites
des [endpoints personnalisés](/fr/integrations/scripting/#vérifications-avant-le-script) et des tentatives de
connexion, et les adresses de redirection de l'authentification unique prennent le schéma https et l'hôte
public.

Le proxy doit :

- servir Kanop à la racine d'un nom d'hôte qui lui est propre, comme `https://kanop.example.org/`, ou sous un
  sous-chemin d'un hôte partagé, qu'il transmet sans le retirer (voir [Sous un sous-chemin](#sous-un-sous-chemin)) ;
- transmettre l'en-tête `Host` et poser les quatre en-têtes `X-Forwarded-*`. Sans `X-Forwarded-Port`, Kanop
  suppose le port 443, ce qui est faux quand l'adresse publique a un autre port ;
- ne pas mettre en tampon le flux des mises à jour en direct `/api/v1/events`, et le garder ouvert quand il
  reste inactif plus longtemps que le battement de 25 secondes (`kanop.push.heartbeat`). Un flux dure au plus
  30 minutes (`kanop.push.timeout`), puis le navigateur se reconnecte ;
- accepter des corps de requête de 5 Mo. Le plus gros envoi courant est un fichier joint à une page de
  documentation ou à un élément de travail, 4 Mo au plus ; au-delà, Kanop refuse lui-même avec un message
  clair. Les webhooks des forges vont jusqu'à 1 Mo, et les [endpoints personnalisés](/fr/integrations/scripting/)
  jusqu'à leur `maxBodyBytes` ;
- accepter un import de projet, envoyé à `/api/v1/project-imports`, un peu au-dessus de `KANOP_IMPORT_MAX_SIZE`
  (512 Mo par défaut), pour que ce soit Kanop qui refuse un fichier trop gros et que la page d'import dise
  pourquoi.

Kanop n'utilise pas de WebSocket : les mises à jour en direct sont des server-sent events et le serveur MCP
sous `/mcp` est du HTTP simple, si bien qu'aucune route ne demande d'upgrade. HTTP/2 entre le navigateur et le
proxy fonctionne. Les exemples nginx et Traefik ci-dessous ont été testés avec nginx 1.30 et Traefik 3.7.

### nginx

```nginx
upstream kanop {
    server 127.0.0.1:8080;
    keepalive 16;
}

server {
    listen 80;
    server_name kanop.example.org;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    server_name kanop.example.org;

    ssl_certificate     /etc/nginx/tls/kanop.example.org.crt;
    ssl_certificate_key /etc/nginx/tls/kanop.example.org.key;

    client_max_body_size 5m;

    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Port $server_port;

    location / {
        proxy_pass http://kanop;
    }

    location = /api/v1/project-imports {
        client_max_body_size 520m;
        proxy_request_buffering off;
        proxy_pass http://kanop;
    }

    location = /api/v1/events {
        proxy_pass http://kanop;
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 2m;
    }
}
```

Quand nginx tourne dans un conteneur sur le même réseau Docker que Kanop, l'upstream est le conteneur Kanop,
par exemple `server kanop:8080;`.

Gardez `client_max_body_size` : sans lui, nginx refuse tout ce qui dépasse 1 Mo avec sa propre page d'erreur,
et les photos de profil entre 1 et 2 Mo échouent. Le bloc de l'import relève la limite pour les imports de
projet seulement, et transmet le fichier à Kanop au fur et à mesure qu'il arrive, au lieu de l'écrire d'abord sur
le disque du proxy.

`X-Forwarded-For` reçoit l'adresse que voit nginx, et non l'habituel `$proxy_add_x_forwarded_for`. Cette
variable complète l'en-tête envoyé par le client : quand le client est lui-même dans une plage de confiance,
comme sur un réseau d'entreprise, Kanop retiendrait l'adresse écrite par le client. Quand un autre proxy ou un
répartiteur de charge se trouve devant nginx, utilisez `$proxy_add_x_forwarded_for` et nommez les deux proxys
dans `SERVER_TOMCAT_REMOTEIP_INTERNALPROXIES`.

### Traefik

Avec Docker Compose, Traefik lit la route dans les labels du service Kanop. Kanop ne publie aucun port : seul
Traefik le joint, par le réseau Compose.

```yaml
services:
  traefik:
    image: traefik:v3.7
    command:
      - --providers.docker=true
      - --providers.docker.exposedbydefault=false
      - --providers.file.filename=/etc/traefik/tls.yml
      - --entrypoints.web.address=:80
      - --entrypoints.web.http.redirections.entrypoint.to=websecure
      - --entrypoints.web.http.redirections.entrypoint.scheme=https
      - --entrypoints.websecure.address=:443
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro
      - /etc/kanop/traefik-tls.yml:/etc/traefik/tls.yml:ro
      - /etc/kanop/tls:/etc/traefik/certs:ro
  kanop:
    image: ghcr.io/hagnox/kanop:0.17.0
    restart: unless-stopped
    mem_limit: 2g
    env_file: /etc/kanop/kanop.env
    volumes:
      - /etc/kanop/kanop.p12:/run/kanop/kanop.p12:ro
    labels:
      - traefik.enable=true
      - traefik.http.routers.kanop.rule=Host(`kanop.example.org`)
      - traefik.http.routers.kanop.entrypoints=websecure
      - traefik.http.routers.kanop.tls=true
      - traefik.http.services.kanop.loadbalancer.server.port=8080
```

`/etc/kanop/traefik-tls.yml` désigne le certificat :

```yaml
tls:
  certificates:
    - certFile: /etc/traefik/certs/kanop.example.org.crt
      keyFile: /etc/traefik/certs/kanop.example.org.key
```

Pour un nom d'hôte joignable depuis internet, un résolveur de certificats Traefik (ACME) peut remplacer ce
fichier. Traefik n'a besoin d'aucun réglage pour le flux des mises à jour en direct ni pour les envois : il ne
met pas le flux en tampon, le garde ouvert au-delà des battements et ne limite pas la taille des corps. Il
remplace les en-têtes `X-Forwarded-*` envoyés par un client par les siens, sauf si vous listez des adresses de
confiance dans son `forwardedHeaders.trustedIPs`.

### Sous un sous-chemin

Kanop peut être servi sous un chemin d'un hôte partagé, comme `https://example.org/kanop/`. Indiquez le même
chemin dans les deux variables :

```bash
KANOP_BASE_PATH=/kanop
KANOP_PUBLIC_URL=https://example.org/kanop
```

Kanop ne répond alors que sous `/kanop/` : pages, `/kanop/api/v1`, `/kanop/mcp`, `/kanop/actuator/health`. Le
proxy transmet le chemin tel quel, préfixe compris : pas de partie URI après `proxy_pass` dans nginx, pas de
middleware `stripPrefix` dans Traefik. Kanop refuse de démarrer quand le chemin de `KANOP_PUBLIC_URL` n'est pas
le chemin de base, si bien que les liens des e-mails, les adresses des webhooks des forges, l'émetteur des
jetons et l'adresse MCP portent tous le préfixe.

Avec nginx, remplacez les blocs `location` du serveur ci-dessus par :

```nginx
location = /kanop {
    absolute_redirect off;
    return 301 /kanop/;
}

location /kanop/ {
    proxy_pass http://kanop;
}

location = /kanop/api/v1/project-imports {
    client_max_body_size 520m;
    proxy_request_buffering off;
    proxy_pass http://kanop;
}

location = /kanop/api/v1/events {
    proxy_pass http://kanop;
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 2m;
}

location = /.well-known/oauth-authorization-server/kanop {
    proxy_pass http://kanop/kanop/.well-known/oauth-authorization-server;
}

location = /.well-known/oauth-protected-resource/kanop/mcp {
    proxy_pass http://kanop/kanop/.well-known/oauth-protected-resource/mcp;
}
```

Avec Traefik, remplacez les labels du service Kanop par :

```yaml
    labels:
      - traefik.enable=true
      - traefik.http.routers.kanop.rule=Host(`example.org`) && (PathPrefix(`/kanop/`) || Path(`/kanop`))
      - traefik.http.routers.kanop.entrypoints=websecure
      - traefik.http.routers.kanop.tls=true
      - traefik.http.routers.kanop.middlewares=kanop-slash
      - traefik.http.middlewares.kanop-slash.redirectregex.regex=^(https?://[^/]+/kanop)$$
      - traefik.http.middlewares.kanop-slash.redirectregex.replacement=$${1}/
      - traefik.http.middlewares.kanop-slash.redirectregex.permanent=true
      - traefik.http.routers.kanop-metadata.rule=Host(`example.org`) && (Path(`/.well-known/oauth-authorization-server/kanop`) || Path(`/.well-known/oauth-protected-resource/kanop/mcp`))
      - traefik.http.routers.kanop-metadata.entrypoints=websecure
      - traefik.http.routers.kanop-metadata.tls=true
      - traefik.http.routers.kanop-metadata.middlewares=kanop-metadata
      - traefik.http.middlewares.kanop-metadata.replacepathregex.regex=^/[.]well-known/([a-z-]+)/kanop(.*)$$
      - traefik.http.middlewares.kanop-metadata.replacepathregex.replacement=/kanop/.well-known/$$1$$2
      - traefik.http.services.kanop.loadbalancer.server.port=8080
```

`$$` est la façon dont Compose écrit un `$` littéral ; dans un fournisseur de fichiers Traefik, les mêmes
règles et middlewares prennent un seul `$`.

Dans les deux cas, la redirection transforme `/kanop` en `/kanop/`. Les deux routes `/.well-known` servent les
clients OAuth et MCP qui cherchent les métadonnées d'un émetteur avec chemin à la racine de l'hôte, là où les
placent les RFC 8414 et 9728. La plupart des clients s'en passent : Kanop sert aussi ces métadonnées sous le
préfixe (`/kanop/.well-known/oauth-authorization-server`, `/kanop/.well-known/openid-configuration`), et son
serveur MCP donne l'adresse de ses métadonnées dans chaque réponse 401.

Ce qui change encore sous un sous-chemin :

- Déclarez les adresses de l'authentification unique avec le préfixe chez le fournisseur d'identité, par
  exemple `https://example.org/kanop/login/oauth2/code/<id>` (voir [Authentification unique](/fr/administration/sso/)).
- Le cookie de session est limité à `/kanop`. Le cookie CSRF `__Host-XSRF-TOKEN` garde le chemin `/`, comme
  l'exige son préfixe.
- Ne partagez l'hôte qu'avec des applications de confiance. Un chemin n'est pas une frontière dans un
  navigateur : les applications d'un même hôte peuvent lire les pages les unes des autres et poser des cookies
  pour tout l'hôte, par exemple un cookie de chemin `/kanop` envoyé avant celui de Kanop.
- La [politique de sécurité du contenu](#en-têtes-de-sécurité) nomme l'adresse de Kanop au lieu de `'self'`,
  par exemple `script-src https://example.org/kanop/`, et les navigateurs refusent les scripts, styles et
  images des autres chemins de l'hôte. Cela ne restreint que les chargements directs : les navigateurs ignorent
  le chemin après une redirection, un proxy qui décode `%2F` peut servir une autre application sous une adresse
  en `/kanop/`, et une application du même hôte déclarée comme client OAuth peut recevoir des redirections de
  `/kanop/oauth2/authorize`. Quand l'hôte de `KANOP_PUBLIC_URL` est une adresse IP, qu'une politique ne peut
  pas nommer, la politique garde `'self'` et Kanop écrit un avertissement au démarrage. Un point final dans le
  nom d'hôte est retiré.
- Ouvrez Kanop à son `KANOP_PUBLIC_URL`. Derrière un proxy qui change l'en-tête `Host`, ou par un second nom
  public pour la même instance, le navigateur refuse les scripts et les styles de Kanop lui-même.
- Le contrôle de santé de l'image ne lit que la variable d'environnement `KANOP_BASE_PATH`, pas
  `kanop.base-path` défini dans un fichier de configuration, et sonde `/kanop/actuator/health`. Vos propres
  sondes doivent utiliser la même adresse.
- Avec un [port de gestion](/fr/administration/operations/#métriques), la santé reste sur le port principal,
  sous le chemin de base : `/kanop/actuator/health`. Le serveur de gestion garde sa propre racine, sans le
  chemin de base : `http://<adresse de gestion>:<KANOP_MANAGEMENT_PORT>/actuator/prometheus` et
  `/actuator/health`. Seul le `MANAGEMENT_SERVER_BASE_PATH` de Spring Boot les déplace, par exemple vers
  `/kanop/actuator/...`.
- La ligne de commande prend l'adresse avec son chemin : `kanop login --url https://example.org/kanop --token-stdin`.

### Qui peut envoyer les en-têtes transférés

Un client qui joint Kanop directement depuis une plage de confiance, comme un autre conteneur du même réseau
Docker ou une machine du même réseau privé, peut envoyer ces en-têtes lui-même et choisir sa propre adresse.
Pour l'éviter :

- ne publiez le port de Kanop que pour le proxy : `-p 127.0.0.1:8080:8080` avec le proxy sur la même machine,
  ou aucun port publié et un réseau Docker partagé avec le proxy ;
- quand d'autres machines de ces plages peuvent joindre Kanop, nommez les proxys dans
  `SERVER_TOMCAT_REMOTEIP_INTERNALPROXIES` (une liste CIDR ou une expression régulière, par exemple
  `10.0.4.12/32`) ;
- quand les clients joignent Kanop sans proxy, indiquez `KANOP_FORWARD_HEADERS=none`.

### Vérifier le proxy

Un visiteur non connecté qui ouvre le point d'autorisation est envoyé vers la page de connexion, à une adresse
construite à partir des en-têtes transférés. Cette commande doit afficher l'adresse publique suivie de
`/login`, ici `https://kanop.example.org/login`. Le `redirect_uri` est la valeur par défaut de
`KANOP_OAUTH_REDIRECT_URIS`.

```bash
curl -s -o /dev/null -w '%{redirect_url}\n' \
  'https://kanop.example.org/oauth2/authorize?response_type=code&client_id=kanop-mcp&scope=openid&redirect_uri=http://127.0.0.1:6274/oauth/callback&code_challenge=abc&code_challenge_method=S256'
```

Vérifiez ensuite le flux des mises à jour en direct avec un [jeton d'accès personnel](/fr/administration/tokens/)
qui a la portée `kanop.api`. La commande doit afficher tout de suite `retry:3000` et `:connected`, puis
`:keep-alive` toutes les 25 secondes, et rester ouverte plus d'une minute :

```bash
curl -N -H "Authorization: Bearer $TOKEN" https://kanop.example.org/api/v1/events
```

### En-têtes de sécurité

Kanop pose lui-même les en-têtes de sécurité du navigateur sur chaque réponse :

```text
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
Referrer-Policy: same-origin
Permissions-Policy: accelerometer=(), autoplay=(), camera=(), ...
X-Frame-Options: DENY
X-Content-Type-Options: nosniff
```

Sous un [sous-chemin](#sous-un-sous-chemin), chaque `'self'` devient l'adresse de Kanop, comme
`https://example.org/kanop/`, sauf si l'hôte est une adresse IP. Avec [draw.io](/fr/administration/drawio/)
activé, la politique se termine par `; frame-src 'self' <origine draw.io>`. La page de redirection SAML et les
images envoyées (logos, photos) portent leur propre politique.

Laissez passer ces en-têtes tels quels : ne les remplacez pas dans le proxy et n'ajoutez pas de second
`Content-Security-Policy`. Un navigateur applique toutes les politiques qu'il reçoit : une politique de plus ne
peut que bloquer davantage, et une politique remplacée perd les exceptions de ces pages.

Le jeton CSRF est le cookie `__Host-XSRF-TOKEN`, que l'application renvoie dans l'en-tête `X-XSRF-TOKEN`. Les
navigateurs ne gardent un tel cookie que de l'hôte qui l'a posé : le proxy ne doit donc pas réécrire son nom,
son chemin ni son domaine. Un jeton envoyé comme paramètre de formulaire (`_csrf`) est refusé.

## Construire depuis les sources

Les versions sont construites par le workflow `Release` du dépôt quand une étiquette `vX.Y.Z` est poussée : il
lance les tests, pousse l'image et joint les fichiers à la release GitHub. Pour construire les mêmes fichiers
vous-même, récupérez l'étiquette et lancez le script de version. Il faut bash avec GNU tar (Linux, Git Bash), git,
un JDK 25, Maven, Node.js 24 ou plus récent et Docker.

```bash
git checkout v0.17.0
scripts/release-build.sh
```

Le script lance la construction complète et ses tests (`--skip-tests` les saute), écrit les deux archives
dans `target/release/`, et construit l'image `kanop:0.17.0`, aussi étiquetée `kanop:0.17` et `kanop:0`
(`--image` change le nom). `docker/Dockerfile` construit l'image à partir du jar Spring Boot, et seul le jar est
envoyé au builder.
