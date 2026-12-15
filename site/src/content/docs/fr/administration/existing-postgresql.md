---
title: PostgreSQL existant
description: La base, le compte et les droits dont Kanop a besoin sur un serveur PostgreSQL que vous exploitez déjà, avec les réglages TLS et du pool.
---

Kanop stocke toutes ses données dans une seule base PostgreSQL. À chaque démarrage, Flyway crée ou migre les tables avec le
compte de connexion de Kanop : ce compte doit donc pouvoir créer des tables dans un schéma. Il n'a besoin ni de
superutilisateur, ni de `CREATEDB` ou `CREATEROLE`, ni du droit `TEMP`, ni d'extension.

Kanop est testé avec PostgreSQL 18.7, 17.11 et 16.14. Les versions plus anciennes ne sont pas testées.

## Créer la base et le compte

Lancez l'une des trois configurations ci-dessous dans `psql`, en superutilisateur PostgreSQL ou avec un rôle
qui a `CREATEDB` et `CREATEROLE`. `\password` demande le mot de passe, qui ne finit donc pas dans l'historique
du shell. Les trois configurations ne diffèrent que par ce que possède le compte autour des tables qu'il crée.

Le compte possède la base. C'est le plus simple :

```sql
create role kanop login;
\password kanop
create database kanop owner kanop;
```

La base reste à vous et le compte possède un schéma qui porte son nom. PostgreSQL trouve ce schéma grâce à
`$user` dans le `search_path` par défaut, et l'URL JDBC n'a besoin de rien de plus :

```sql
create role kanop login;
\password kanop
create database kanop;
revoke all on database kanop from public;
grant connect on database kanop to kanop;
\c kanop
create schema kanop authorization kanop;
```

Le compte ne possède rien et reçoit seulement des droits sur le schéma `public` :

```sql
create role kanop login;
\password kanop
create database kanop;
revoke all on database kanop from public;
grant connect on database kanop to kanop;
\c kanop
grant usage, create on schema public to kanop;
```

Depuis PostgreSQL 15, `public` ne laisse plus tous les rôles créer des tables. Sans l'une de ces
configurations, Kanop s'arrête dès son premier démarrage avec :

```text
Message    : ERROR: permission denied for schema public
```

Indiquez ensuite la base à Kanop dans son fichier d'environnement. Les paramètres `sslmode` et `sslrootcert`
activent le TLS avec vérification du certificat ; le fichier de l'autorité doit exister à ce chemin, voir
[TLS](#tls) :

```properties
KANOP_DB_URL=jdbc:postgresql://db.example.org:5432/kanop?sslmode=verify-full&sslrootcert=/run/kanop/db-ca.crt
KANOP_DB_USER=kanop
KANOP_DB_PASSWORD=...
```

Au premier démarrage, Kanop crée les tables : le journal affiche `Successfully applied`, le nombre de
migrations et le schéma, puis `Started KanopApplication`.

### Comptes séparés pour la migration et l'exécution

Pour que l'application en service ne puisse pas modifier le schéma, donnez à Flyway son propre compte.
Ici, `kanop_owner` possède le schéma et lance les migrations, et `kanop_app` se contente de lire et d'écrire
des lignes :

```sql
create role kanop_owner login;
\password kanop_owner
create role kanop_app login;
\password kanop_app
create database kanop;
revoke all on database kanop from public;
grant connect on database kanop to kanop_owner, kanop_app;
\c kanop
create schema kanop authorization kanop_owner;
grant usage on schema kanop to kanop_app;
alter default privileges for role kanop_owner in schema kanop
  grant select, insert, update, delete on tables to kanop_app;
alter default privileges for role kanop_owner in schema kanop
  grant usage, select on sequences to kanop_app;
```

Les privilèges par défaut couvrent les tables que Flyway créera plus tard, à chaque mise à jour : définissez-les
avant le premier démarrage. Sur une base déjà migrée, lancez aussi `grant select, insert, update, delete on all
tables in schema kanop to kanop_app` et `grant usage, select on all sequences in schema kanop to kanop_app`.

Le schéma ne porte pas le nom du compte d'exécution : l'URL doit donc le nommer. Flyway utilise la même URL avec
le compte de `SPRING_FLYWAY_USER` et `SPRING_FLYWAY_PASSWORD` :

```properties
KANOP_DB_URL=jdbc:postgresql://db.example.org:5432/kanop?currentSchema=kanop&sslmode=verify-full&sslrootcert=/run/kanop/db-ca.crt
KANOP_DB_USER=kanop_app
KANOP_DB_PASSWORD=...
SPRING_FLYWAY_USER=kanop_owner
SPRING_FLYWAY_PASSWORD=...
```

Flyway ferme sa connexion une fois les migrations faites ; le pool de connexions n'utilise que `kanop_app`.

## TLS

Le pilote est pgJDBC, et le `sslmode` de l'URL détermine comment il utilise TLS. Sa valeur par défaut se rabat
sur le texte en clair sans prévenir : indiquez-le toujours.

| `sslmode` | Comportement |
| --- | --- |
| absent (`prefer`) | TLS si le serveur le propose, texte en clair sinon |
| `require` | TLS ou pas de connexion, mais le certificat du serveur n'est pas vérifié |
| `verify-full` | TLS, et le certificat doit être signé par l'autorité de `sslrootcert` et nommer l'hôte de l'URL |

Avec `verify-full`, fournissez le certificat de l'autorité du serveur de base sous forme de fichier. Avec
Docker, montez-le, par exemple avec `-v /etc/kanop/db-ca.crt:/run/kanop/db-ca.crt:ro`, et indiquez
`sslrootcert=/run/kanop/db-ca.crt`. Avec le [fichier compose](#docker-compose), ajoutez
`- /etc/kanop/db-ca.crt:/run/kanop/db-ca.crt:ro` sous les `volumes` du service `kanop`. Avec l'archive,
`sslrootcert` donne le chemin sur la machine, comme `/etc/kanop/db-ca.crt`. Un certificat signé par une autre
autorité arrête Kanop au démarrage avec `SSL error: (certificate_unknown) PKIX path building failed`.

## Pool de connexions

Kanop utilise HikariCP avec les valeurs par défaut de Spring Boot. Comme le nombre minimal de connexions
inactives égale le maximum, il ouvre toutes ses connexions au démarrage.

| Réglage | Variable | Par défaut |
| --- | --- | --- |
| Taille maximale du pool | `SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE` | `10` |
| Connexions inactives minimales | `SPRING_DATASOURCE_HIKARI_MINIMUM_IDLE` | égal au maximum |
| Attente d'une connexion libre | `SPRING_DATASOURCE_HIKARI_CONNECTION_TIMEOUT` | `30000` ms |
| Fermeture d'une connexion inactive au-delà du minimum | `SPRING_DATASOURCE_HIKARI_IDLE_TIMEOUT` | `600000` ms (10 min) |
| Remplacement d'une connexion | `SPRING_DATASOURCE_HIKARI_MAX_LIFETIME` | `1800000` ms (30 min) |
| Maintien d'une connexion inactive | `SPRING_DATASOURCE_HIKARI_KEEPALIVE_TIME` | `120000` ms (2 min) |

Quand un pare-feu ou un pooler entre Kanop et PostgreSQL ferme les connexions inactives, gardez `MAX_LIFETIME`
quelques minutes sous sa limite. Le pool doit tenir dans le `max_connections` du serveur (100 par défaut), à
côté de ses autres clients. Avec des comptes séparés, Flyway ouvre une connexion de plus au démarrage, et une
limite posée avec `alter role ... connection limit` compte aussi ces connexions.

## Docker Compose

Ce fichier compose lance l'image de la [version](/fr/getting-started/#fichiers-de-la-version) sur votre
PostgreSQL. Enregistrez-le sous le nom `compose.yml` dans un dossier à part :

```yaml
name: kanop-server

services:
  kanop:
    image: ${KANOP_IMAGE:-ghcr.io/hagnox/kanop:0.17.0}
    restart: unless-stopped
    mem_limit: ${KANOP_MEMORY_LIMIT:-2g}
    env_file: ${KANOP_ENV_FILE:-/etc/kanop/kanop.env}
    environment:
      KANOP_JWT_KEYSTORE: file:/run/kanop/kanop.p12
    ports:
      - "127.0.0.1:${KANOP_HTTP_PORT:-8080}:8080"
    volumes:
      - ${KANOP_KEYSTORE_FILE:-/etc/kanop/kanop.p12}:/run/kanop/kanop.p12:ro
    depends_on:
      postgres:
        condition: service_healthy
        # Sans le profil bundled-db, le service postgres n'existe pas et Kanop démarre seul.
        required: false

  postgres:
    profiles: ["bundled-db"]
    image: postgres:18-alpine@sha256:b6972e1115a4ff8eba5d7f7d19184926d1e16d7d1136ae1e1a7ebf286da0f015
    restart: unless-stopped
    environment:
      POSTGRES_DB: kanop
      POSTGRES_USER: ${KANOP_DB_USER:-kanop}
      POSTGRES_PASSWORD: ${KANOP_DB_PASSWORD:-}
    volumes:
      - postgres:/var/lib/postgresql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d kanop"]
      interval: 5s
      timeout: 5s
      retries: 10

volumes:
  postgres:
```

`KANOP_DB_URL` et les autres variables viennent du fichier d'environnement décrit
dans [Déploiement](/fr/administration/deployment/#image-docker). Ce fichier sert deux fois : `env_file` le
transmet au conteneur Kanop, et `--env-file` le donne à Compose, qui y prend les valeurs des variables de `compose.yml`,
comme le mot de passe de la base intégrée. Lancez la commande depuis le dossier qui contient `compose.yml` :

```bash
docker compose --env-file /etc/kanop/kanop.env up -d
docker compose logs -f kanop
```

Kanop est prêt quand le journal affiche `Started KanopApplication` ; `docker compose ps` montre alors le
conteneur `kanop` `healthy`.

Compose interprète un `$` de ce fichier comme le début d'une variable : évitez le `$` dans ses valeurs, mots
de passe compris.

Cinq variables changent les valeurs par défaut du fichier :

| Variable | Par défaut |
| --- | --- |
| `KANOP_ENV_FILE`, le fichier d'environnement | `/etc/kanop/kanop.env` |
| `KANOP_KEYSTORE_FILE`, le keystore | `/etc/kanop/kanop.p12` |
| `KANOP_IMAGE`, l'image | `ghcr.io/hagnox/kanop:0.17.0` |
| `KANOP_HTTP_PORT`, le port publié sur `127.0.0.1` | `8080` |
| `KANOP_MEMORY_LIMIT`, la limite de mémoire du conteneur | `2g` |

Quand PostgreSQL tourne sur l'hôte Docker lui-même, `localhost` dans l'URL désigne le conteneur, pas l'hôte.
Utilisez `host.docker.internal`, ajoutez `extra_hosts: ["host.docker.internal:host-gateway"]` au service
`kanop` sous Linux, et laissez PostgreSQL accepter les connexions du réseau Docker (`listen_addresses` et
`pg_hba.conf`).

### Base intégrée, pour un essai

Le profil `bundled-db` ajoute un conteneur PostgreSQL 18. Son mot de passe est le `KANOP_DB_PASSWORD` du même
fichier d'environnement, qui indique aussi :

```properties
KANOP_DB_URL=jdbc:postgresql://postgres:5432/kanop
```

```bash
docker compose --env-file /etc/kanop/kanop.env --profile bundled-db up -d
```

Ses données sont dans le volume `kanop-server_postgres`.

:::caution
Le conteneur intégré n'a ni sauvegarde, ni TLS, ni réglage. Réservez-le à un essai et utilisez votre propre
serveur PostgreSQL en production.
:::

### Passer à votre propre serveur

Pour garder ce qui a été saisi pendant l'essai, copiez la base intégrée sur votre serveur. Prenez-y
PostgreSQL 18, comme le conteneur intégré : un dump fait par `pg_dump` 18 ne se charge pas proprement dans un
serveur plus ancien. La machine qui lance `pg_restore` a aussi besoin des outils clients de PostgreSQL 18.
Lancez les commandes depuis le dossier qui contient `compose.yml`, et donnez à `--env-file` le fichier
d'environnement avec lequel vous avez démarré Kanop : `/etc/kanop/kanop.env` ci-dessous, ou `kanop.env` dans ce
dossier si vous avez suivi le guide de [démarrage](/fr/getting-started/).

1. Créez la base et le compte sur votre serveur avec la première ou la troisième configuration de
   [Créer la base et le compte](#créer-la-base-et-le-compte). La base intégrée garde ses tables dans le schéma
   `public`, et le dump les y remet.
2. Arrêtez Kanop et faites un dump de la base intégrée :

   ```bash
   docker compose --env-file /etc/kanop/kanop.env stop kanop
   docker exec kanop-server-postgres-1 pg_dump -U kanop -d kanop -Fc > kanop-essai.dump
   ```

3. Chargez le dump dans la nouvelle base, avec le compte qui possédera les tables :

   ```bash
   pg_restore -h db.example.org -U kanop -d kanop --no-owner --exit-on-error kanop-essai.dump
   ```

4. Dans le fichier d'environnement, faites pointer `KANOP_DB_URL` vers votre serveur et indiquez son mot de
   passe dans `KANOP_DB_PASSWORD`. Démarrez ensuite Kanop sans le profil, et arrêtez le conteneur intégré :

   ```bash
   docker compose --env-file /etc/kanop/kanop.env up -d
   docker compose --env-file /etc/kanop/kanop.env --profile bundled-db stop postgres
   ```

5. Connectez-vous et vérifiez que vos projets sont là.

Le volume `kanop-server_postgres` reste sur la machine. Gardez-le jusqu'à ce que la nouvelle base soit
sauvegardée : le supprimer, avec `docker volume rm kanop-server_postgres`, efface définitivement les données
de l'essai.
