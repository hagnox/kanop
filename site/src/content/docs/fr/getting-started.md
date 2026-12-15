---
title: Démarrage
description: Installer Kanop avec Docker Compose ou depuis l'archive Java, se connecter en administrateur et découvrir le projet d'exemple Peetic.
---

Kanop s'installe sur votre propre serveur, à partir d'une image Docker ou d'une archive Java. Les étapes
ci-dessous lancent une instance sur votre machine ; vous vous connectez ensuite en administrateur et ouvrez
Peetic, un projet d'exemple avec un sprint en cours.

## Avant de commencer

Kanop est une application Java qui stocke ses données dans PostgreSQL. Elle crée le schéma de la base au premier
démarrage et le met à jour à chaque nouvelle version.

Choisissez une seule méthode. Pour un essai local sous Linux, suivez les étapes de la section
[Avec Docker Compose](#avec-docker-compose), puis passez à la [vérification](#vérifier-que-kanop-fonctionne).

| | Docker Compose | Archive Java |
| --- | --- | --- |
| Prérequis | Docker avec Compose | Java 25 (un JRE suffit) et PostgreSQL 16, 17 ou 18 |
| Base pour un essai | Un conteneur PostgreSQL lancé par le même fichier compose | Un conteneur PostgreSQL que vous lancez vous-même |
| Convient pour | Les serveurs qui utilisent déjà Docker | Les serveurs sans Docker ; le zip fonctionne sous Windows |

Les deux méthodes activent le profil `prod`. Kanop signe les jetons avec la clé du keystore et utilise
l'adresse publique de l'instance pour les liens. En local, utilisez `http://localhost:8080`.
Hors des adresses de bouclage, le profil exige HTTPS. Configurez un
[reverse proxy](/fr/administration/deployment/#derrière-un-reverse-proxy).

## Fichiers de la version

Chaque version est publiée sous forme de [release GitHub](https://github.com/hagnox/kanop/releases), avec deux
archives pour Java 25 :

| Fichier | Usage |
| --- | --- |
| `kanop-0.17.0.tar.gz` | Linux et macOS : script de démarrage, application, modèle de configuration, [client en ligne de commande](/fr/api/cli/) |
| `kanop-0.17.0.zip` | La même chose pour Windows |

L'image Docker de la version est `ghcr.io/hagnox/kanop:0.17.0` ; Docker la télécharge pour vous. Son fichier
compose figure sur la page [Docker Compose](/fr/administration/existing-postgresql/#docker-compose), prêt à copier.

Les commandes de cette page utilisent la version 0.17.0. La page de la release indique le SHA-256 de chaque
archive : comparez-le à l'empreinte de votre téléchargement avant d'exécuter quoi que ce soit. Utilisez
`sha256sum kanop-0.17.0.tar.gz` sous Linux, `shasum -a 256 kanop-0.17.0.tar.gz` sous macOS ou
`(Get-FileHash kanop-0.17.0.zip).Hash` dans PowerShell.

## Avec Docker Compose

Travaillez dans un dossier vide. Enregistrez-y le fichier compose de la page
[Docker Compose](/fr/administration/existing-postgresql/#docker-compose) sous le nom `compose.yml`. Pour un
essai, son profil `bundled-db` ajoute un conteneur PostgreSQL ; la même page explique comment utiliser votre
propre serveur.

1. Créez le keystore avec le `keytool` fourni dans l'image. Il vous demande un mot de passe de keystore. L'image
   tourne sous l'uid 10001 : donnez à cet utilisateur le droit de lire le fichier.

   ```bash
   docker run --rm -it -v "$PWD:/out" --user "$(id -u)" --entrypoint keytool ghcr.io/hagnox/kanop:0.17.0 \
     -genkeypair -alias kanop -keyalg RSA -keysize 2048 -storetype PKCS12 \
     -keystore /out/kanop.p12 -validity 3650 -dname CN=kanop
   sudo chown 10001 kanop.p12 && sudo chmod 400 kanop.p12
   ```

2. Créez `kanop.env` et limitez sa lecture à votre compte avec `chmod 600 kanop.env`. Indiquez le mot de
   passe choisi à l'étape 1 dans `KANOP_JWT_KEYSTORE_PASSWORD`. Choisissez des mots de passe distincts pour
   la base et l'administrateur (12 à 128 caractères pour ce dernier). Remplacez `admin@example.org`
   par votre adresse e-mail. Évitez `$` dans les valeurs, car Compose l'interprète comme un début de variable.

   ```properties
   KANOP_PUBLIC_URL=http://localhost:8080
   KANOP_DB_URL=jdbc:postgresql://postgres:5432/kanop
   KANOP_DB_PASSWORD=a-database-password
   KANOP_JWT_KEYSTORE_PASSWORD=the-keystore-password
   KANOP_ADMIN_USERNAME=admin
   KANOP_ADMIN_EMAIL=admin@example.org
   KANOP_ADMIN_PASSWORD=a-password-of-12-chars-or-more
   ```

3. Démarrez Kanop et sa base, puis suivez le journal. `KANOP_ENV_FILE` et `KANOP_KEYSTORE_FILE` indiquent à
   Compose les fichiers de ce dossier à la place de `/etc/kanop` ; exportez-les, car toutes les commandes
   `docker compose` lancées ensuite depuis ce terminal en ont aussi besoin. `--env-file` transmet le mot de passe
   de la base à Compose :

   ```bash
   export KANOP_ENV_FILE=./kanop.env KANOP_KEYSTORE_FILE=./kanop.p12
   docker compose --env-file kanop.env --profile bundled-db up -d
   docker compose logs -f kanop
   ```

:::caution
La base intégrée stocke les données dans le volume `kanop-server_postgres`, sans sauvegarde ni TLS.
Avant la mise en production, [transférez les données sur un serveur PostgreSQL sauvegardé](/fr/administration/existing-postgresql/#passer-à-votre-propre-serveur).
:::

## Avec Java, depuis l'archive

Utilisez Java 25 avec `keytool` et un compte autorisé à créer des tables dans une base
[PostgreSQL 16, 17 ou 18](/fr/administration/existing-postgresql/).

Si vous avez déjà une base, passez à l'étape 1. Pour un essai avec Docker, lancez PostgreSQL depuis
Bash en remplaçant `a-database-password` par le mot de passe que vous utiliserez à l'étape 3.

```bash
docker run -d --name kanop-postgres -e POSTGRES_DB=kanop -e POSTGRES_USER=kanop \
  -e POSTGRES_PASSWORD=a-database-password -p 127.0.0.1:5432:5432 -v kanop-postgres:/var/lib/postgresql \
  postgres:18
```

1. Téléchargez l'archive de la [version 0.17.0](https://github.com/hagnox/kanop/releases/tag/v0.17.0).
   Comparez son empreinte à celle de la release comme indiqué dans [Fichiers de la version](#fichiers-de-la-version).
   Si elles correspondent, décompressez l'archive et ouvrez le dossier obtenu.

   Sous Linux ou macOS, depuis le dossier de téléchargement, exécutez

   ```bash
   tar -xzf kanop-0.17.0.tar.gz && cd kanop-0.17.0
   ```

   Sous Windows, dans PowerShell, exécutez

   ```powershell
   Expand-Archive .\kanop-0.17.0.zip -DestinationPath .
   Set-Location .\kanop-0.17.0
   ```

   Le dossier contient `bin/kanop` (`bin\kanop.cmd` sous Windows), `lib/kanop.jar`, `config/kanop.env.example`
   et le client en ligne de commande dans `cli/`.

2. Créez le keystore. `keytool` est fourni avec Java et vous demande un mot de passe de keystore :

   ```bash
   keytool -genkeypair -alias kanop -keyalg RSA -keysize 2048 -storetype PKCS12 -keystore config/kanop.p12 -validity 3650 -dname CN=kanop
   ```

3. Copiez `config/kanop.env.example` en `config/kanop.env`. Réservez sa lecture au compte qui lance Kanop.
   Adaptez l'URL et le mot de passe de la base. Si le compte PostgreSQL diffère de `kanop`, modifiez
   `KANOP_DB_USER`. Indiquez le chemin absolu du keystore (par exemple `file:/C:/kanop-0.17.0/config/kanop.p12`
   sous Windows) et son mot de passe. Renseignez votre adresse e-mail et choisissez un mot de passe
   administrateur de 12 à 128 caractères.

   ```properties
   KANOP_PUBLIC_URL=http://localhost:8080
   KANOP_DB_URL=jdbc:postgresql://localhost:5432/kanop
   KANOP_DB_PASSWORD=a-database-password
   KANOP_JWT_KEYSTORE=file:/home/me/kanop-0.17.0/config/kanop.p12
   KANOP_JWT_KEYSTORE_PASSWORD=the-keystore-password
   KANOP_ADMIN_USERNAME=admin
   KANOP_ADMIN_EMAIL=admin@example.org
   KANOP_ADMIN_PASSWORD=a-password-of-12-chars-or-more
   ```

4. Lancez `bin/kanop` sous Linux ou macOS, ou `.\bin\kanop.cmd` dans PowerShell. Laissez ce terminal
   ouvert pendant la vérification. `Ctrl+C` arrête Kanop.

`bin/kanop` lit `config/kanop.env`, ou le fichier désigné par `KANOP_ENV_FILE`. Chaque ligne est un couple
`NOM=valeur`, pris tel quel, comme avec `docker --env-file`. Le script lance le `java` de `JAVA_HOME` s'il est
défini, ajoute `JAVA_OPTS` aux options de la JVM et transmet ses propres arguments à Kanop, par exemple
`bin/kanop --spring.mail.host=smtp.example.org`. Pour installer Kanop comme service, voir
[Déploiement](/fr/administration/deployment/#archive).

## Vérifier que Kanop fonctionne

Attendez que le journal affiche `Started KanopApplication`. Avec Docker Compose, quittez le suivi du journal
avec `Ctrl+C`. Les conteneurs continuent de tourner. Avec l'archive Java, ouvrez un second terminal.
Vérifiez que la réponse contient `"status":"UP"` en ouvrant http://localhost:8080/actuator/health ou en lançant
la commande suivante.

```bash
curl http://localhost:8080/actuator/health
```

Avec Docker Compose, lancez `docker compose ps` dans le même terminal. Le conteneur `kanop` doit
afficher l'état `healthy`. Si Kanop s'arrête au démarrage, consultez les dernières lignes du journal.
Vérifiez en priorité l'adresse publique, le chemin du keystore, son mot de passe et la connexion à PostgreSQL.

## Première connexion

Ouvrez http://localhost:8080. Connectez-vous avec l'identifiant indiqué dans `KANOP_ADMIN_USERNAME`
(`admin` dans les exemples) et le mot de passe défini dans `KANOP_ADMIN_PASSWORD`. Kanop crée ce compte
uniquement si l'instance ne compte encore aucun administrateur. Après la première connexion, retirez
`KANOP_ADMIN_PASSWORD` du fichier de configuration.

Pour inviter votre équipe, ouvrez l'onglet **Membres** d'un projet. Les
[invitations](/fr/user-guide/projects-and-roles/#invitations) fonctionnent même si l'inscription libre est fermée.
Pour ouvrir les inscriptions depuis la page de connexion, définissez `KANOP_REGISTRATION_ENABLED=true`
et redémarrez Kanop. Configurez l'[envoi des e-mails](/fr/administration/mail/) pour transmettre les liens
d'activation et de réinitialisation du mot de passe. Sans serveur de messagerie, un administrateur doit
activer les nouveaux comptes.

:::note
Sur une nouvelle instance, les deux options d'[accès](/fr/administration/access/) sont désactivées.
Dans **Paramètres → Instance → Accès**, activez **Jetons d'accès personnels** pour les scripts REST
et **Serveur MCP** pour les clients MCP. Le client en ligne de commande exige les deux.
:::

## Projet d'exemple

Pour découvrir Kanop avant de saisir votre propre travail, choisissez **Créer un projet d'exemple** sur la page
**Projets** tant que vous n'avez aucun projet, ou dans la fenêtre **Nouveau projet**. Kanop crée Peetic et l'ouvre.

Peetic est un site de rencontre pour animaux. Le projet comprend deux releases, quatre features, deux acteurs
et des stories dans tous les états. Vous en êtes Product Owner et Scrum Master. Ouvrez **Releases** pour
retrouver le sprint 1 clos et le sprint 2 en cours, puis **Tableau des tâches** pour suivre ce dernier.

Kanop crée le projet en français ou en anglais selon votre langue. Chaque copie reçoit un nom et une clé
distincts, par exemple Peetic alice 2 et `PETALICE2`.

Un script peut aussi le créer, avec `POST /api/v1/projects/sample` ou l'outil MCP `create_sample_project`. Si
l'administrateur réserve la création de projets aux administrateurs (`KANOP_PROJECT_CREATION_ENABLED=false`), les
autres utilisateurs ne peuvent pas le créer.

## Étapes suivantes

- Commencez par le [backlog](/fr/user-guide/backlog/) de Peetic, puis planifiez un sprint depuis l'onglet
  [Releases](/fr/user-guide/planning/).
- Quand vous passez au travail réel, [créez votre propre projet](/fr/user-guide/projects-and-roles/#créer-un-projet).
- Parcourez la [liste de contrôle de production](/fr/administration/production-checklist/) avant d'inviter les
  premiers utilisateurs.
- La page [Configuration](/fr/administration/configuration/) décrit toutes les variables, et
  [Déploiement](/fr/administration/deployment/) couvre l'image Docker, l'archive installée comme service et le
  reverse proxy.
- Pour travailler depuis un terminal, installez le [client en ligne de commande](/fr/api/cli/).
