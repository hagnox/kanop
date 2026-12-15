---
title: Exploitation
description: Sauvegarder et restaurer Kanop, le mettre à jour et revenir en arrière, surveiller son état et lire ses journaux.
---

Les commandes de cette page utilisent le conteneur `kanop` de [Déploiement](/fr/administration/deployment/#image-docker)
et le conteneur PostgreSQL intégré du [fichier compose](/fr/administration/existing-postgresql/#docker-compose),
`kanop-server-postgres-1`. Avec le fichier compose, le conteneur Kanop s'appelle `kanop-server-kanop-1`, et
avec l'archive le service systemd s'appelle `kanop`. Adaptez les noms à votre installation.

## Quoi sauvegarder

Tout ce que Kanop écrit en fonctionnant est dans la base. Le reste se compose des fichiers et des secrets que
vous avez déposés sur le serveur : sauvegardez-les quand ils changent.

| Élément | Où il se trouve | S'il est perdu |
| --- | --- | --- |
| Base | PostgreSQL, base `kanop` (`KANOP_DB_URL`) | Tous les projets, stories, tâches, commentaires, comptes, photos, jetons et exécutions de scripts disparaissent |
| Keystore de signature des jetons et son mot de passe | `KANOP_JWT_KEYSTORE`, `KANOP_JWT_KEYSTORE_PASSWORD` | Tous les jetons d'accès, personnels ou OAuth, sont refusés : les utilisateurs se reconnectent et créent de nouveaux jetons |
| Clé de chiffrement des forges | `KANOP_SCM_ENCRYPTION_KEY` | Les jetons et secrets de webhook des forges enregistrés dans la base deviennent illisibles : saisissez-les de nouveau sur chaque connexion de forge |
| Clé de chiffrement de l'assistant | `KANOP_ASSISTANT_ENCRYPTION_KEY` (ou la clé des forges si elle est vide) | La clé d'API du fournisseur enregistrée en base ne peut plus être lue : saisissez-la de nouveau sur la page Assistant |
| Dossier de personnalisation | `KANOP_BRANDING_DIR` | L'instance reprend l'apparence de Kanop |
| Dossier des scripts | `KANOP_SCRIPTING_DIR` | Hooks, endpoints, planifications et correspondances de membres s'arrêtent ; leur historique reste dans la base |
| Fichier d'authentification unique et paire de clés SAML | `SPRING_CONFIG_IMPORT` et les fichiers `signing.credentials`, voir [Authentification unique](/fr/administration/sso/) | Les boutons des fournisseurs disparaissent et les utilisateurs liés ne peuvent plus se connecter par eux |
| Fichier d'environnement | par exemple `/etc/kanop/kanop.env` | Tous les secrets ci-dessus, le mot de passe de la base et les autres réglages |

Une partie de l'état ne vit qu'en mémoire : les sessions des navigateurs, les compteurs de tentatives de
connexion, les tampons des mises à jour en direct et les autorisations OAuth des clients MCP. Un redémarrage
déconnecte donc les utilisateurs des navigateurs et oblige les clients MCP à demander une nouvelle
autorisation. Les jetons d'accès personnels sont dans la base et continuent de fonctionner.

Une sauvegarde de la base contient les empreintes des mots de passe et les traces des jetons, et le keystore
signe les jetons. Chiffrez les sauvegardes, et conservez le keystore et le fichier d'environnement à part des
sauvegardes de la base.

## Sauvegarder

Sauvegardez la base pendant que Kanop tourne : `pg_dump` lit un instantané cohérent. Utilisez le format
personnalisé (`-Fc`), compressé et lu par `pg_restore`, et un `pg_dump` de la version majeure du serveur ou
plus récent (18 pour le fichier compose).

Avec le conteneur PostgreSQL du fichier compose :

```bash
docker exec kanop-server-postgres-1 pg_dump -U kanop -d kanop -Fc > kanop-$(date +%F).dump
```

Avec votre propre serveur PostgreSQL, le mot de passe étant dans `~/.pgpass` :

```bash
pg_dump -h db.example.org -U kanop -d kanop -Fc -f kanop-$(date +%F).dump
```

Copiez ensuite les fichiers du tableau ci-dessus : keystore, dossiers, fichiers d'authentification
unique et fichier d'environnement. Lancez les deux depuis la même tâche, au moins chaque jour et juste avant
chaque mise à jour, et gardez plusieurs jours de sauvegardes.

Remplacez `kanop-2026-11-18.dump` dans les exemples par le nom du fichier à vérifier.
[pg_restore --list](https://www.postgresql.org/docs/18/app-pgrestore.html) affiche le sommaire de l'archive.
Le message `readable` confirme la lecture de ce sommaire. Pour vérifier les données, faites un essai
de restauration dans une base vide sur une instance isolée.

```bash
pg_restore --list kanop-2026-11-18.dump > /dev/null && echo readable
```

## Restaurer

Une restauration remplace tout ce qui a été écrit depuis la sauvegarde. Restaurez dans une base vide, puis
démarrez Kanop avec le même keystore, la même clé de forge et le même environnement que la sauvegarde.

:::caution
Conservez la base actuelle jusqu'à ce que vous ayez vérifié les données restaurées. Les commandes ci-dessous
la renomment en `kanop_old`. Vérifiez que ce nom est disponible et que vous avez choisi la bonne sauvegarde
avant d'arrêter Kanop.
:::

1. Arrêtez Kanop : `docker stop kanop`, `docker compose stop kanop` depuis le dossier du fichier compose, ou
   `systemctl stop kanop` avec l'archive.
2. Libérez la place pour une base vide. Renommez la base actuelle plutôt que de la supprimer : elle reste votre
   chemin de retour tant que la restauration n'est pas vérifiée.

   Sur votre serveur, utilisez ici le superutilisateur PostgreSQL `postgres`. Si vous avez séparé les comptes,
   remplacez `-O kanop` par `-O kanop_owner` et lancez `pg_restore` avec `-U kanop_owner` à l'étape 3.

   ```bash
   psql -h db.example.org -U postgres -d postgres -c 'alter database kanop rename to kanop_old'
   createdb -h db.example.org -U postgres -O kanop kanop
   ```

   Dans le conteneur intégré, dont le compte `kanop` est superutilisateur :

   ```bash
   docker exec kanop-server-postgres-1 psql -U kanop -d postgres -c 'alter database kanop rename to kanop_old'
   docker exec kanop-server-postgres-1 createdb -U kanop kanop
   ```

   La nouvelle base appartient au compte qui charge la sauvegarde, ici `kanop`, ou `kanop_owner` avec des
   [comptes séparés](/fr/administration/existing-postgresql/#comptes-séparés-pour-la-migration-et-lexécution) :
   la sauvegarde contient le schéma et ses droits, et ce compte les recrée.

3. Chargez la sauvegarde avec ce compte :

   ```bash
   pg_restore -h db.example.org -U kanop -d kanop --no-owner --exit-on-error kanop-2026-11-18.dump
   ```

   Dans le conteneur intégré :

   ```bash
   docker exec -i kanop-server-postgres-1 pg_restore -U kanop -d kanop --no-owner --exit-on-error < kanop-2026-11-18.dump
   ```

4. Remettez les fichiers aux chemins que donne l'environnement.
5. Démarrez Kanop avec l'image ou l'archive de la version qui a fait la sauvegarde (voir
   [Revenir en arrière](#revenir-en-arrière)), puis vérifiez [les sondes](#état-et-sondes) et connectez-vous.

Une fois que Kanop fonctionne sur les données restaurées, supprimez l'ancienne base
(`drop database kanop_old`) quand vous n'en avez plus besoin.

La sauvegarde garde la version de son schéma : Kanop démarre dessus sans migrer. Une restauration avec un autre
keystore fonctionne aussi, mais tous les jetons d'accès émis avant sont alors refusés.

## Mettre à jour

Kanop migre lui-même sa base au démarrage, avant de servir des requêtes, et seulement vers l'avant. Ne faites
tourner qu'une instance à la fois : arrêtez l'ancienne avant que la nouvelle démarre.

1. Lisez les [notes de mise à jour](/fr/administration/upgrade-notes/) de toutes les versions depuis la vôtre,
   et préparez les réglages qu'elles demandent.
2. Sauvegardez la base et les fichiers, comme ci-dessus. Cette sauvegarde est votre chemin de retour.
3. Récupérez l'image de la nouvelle version, par exemple `ghcr.io/hagnox/kanop:0.17.1`. Avec l'archive,
   décompressez la nouvelle version à côté de l'ancienne, voir [Archive](/fr/administration/deployment/#archive).
4. Remplacez le conteneur, avec le même environnement et les mêmes montages :

   ```bash
   docker stop kanop && docker rm kanop
   docker run -d --name kanop --restart unless-stopped --memory 2g -p 127.0.0.1:8080:8080 \
     --env-file /etc/kanop/kanop.env -v /etc/kanop/kanop.p12:/run/kanop/kanop.p12:ro \
     ghcr.io/hagnox/kanop:0.17.1
   ```

   Avec le fichier compose, remplacez son image par celle de la nouvelle version (ou indiquez `KANOP_IMAGE`),
   puis lancez `docker compose --env-file /etc/kanop/kanop.env up -d` depuis son dossier.

   Avec l'archive, installée comme dans [Archive](/fr/administration/deployment/#archive), en root :

   ```bash
   tar -xzf kanop-0.17.1.tar.gz -C /opt/kanop
   systemctl stop kanop && ln -sfn kanop-0.17.1 /opt/kanop/current && systemctl start kanop
   ```

5. Suivez le journal jusqu'à la fin des migrations : une ligne comme `Successfully applied 1 migration to
   schema "public", now at version v42`, ou `Schema "public" is up to date` quand la version n'en apporte
   aucune. Attendez ensuite que la sonde de disponibilité réponde `UP`, puis connectez-vous. Sous systemd,
   suivez le journal avec `journalctl -u kanop -f`.

Quand la nouvelle version refuse de démarrer, son journal dit pourquoi : un réglage manquant, une migration
en échec. Corrigez et redémarrez, ou revenez en arrière.

## Revenir en arrière

Revenir à la version précédente, c'est revenir à la sauvegarde faite avant la mise à jour. Arrêtez la nouvelle
version, [restaurez](#restaurer) cette sauvegarde dans une base vide, et démarrez l'image précédente, ou
refaites pointer `/opt/kanop/current` vers le dossier précédent de l'archive. Ce que les utilisateurs ont écrit
après la mise à jour est perdu.

Ne démarrez jamais la version précédente sur la base mise à jour. Depuis la 0.9.0, Kanop refuse de démarrer
sur une base migrée par une version plus récente. Il s'arrête avant de migrer quoi que ce soit, et son journal
nomme les deux versions et renvoie ici :

```text
ERROR ... o.t.kanop.config.NewerSchemaCheck : The database schema is at version 43, newer than version 42, the latest this version of Kanop knows: a newer Kanop migrated it. Start that newer version, or restore the backup taken before the upgrade, see the Roll back section of the Operations page (administration/operations/#roll-back).
```

Les versions antérieures à la 0.9.0 ne refusent pas. Elles démarrent avec ce seul avertissement dans leur
journal, puis peuvent échouer sur des tables qu'elles ne connaissent pas, ou abîmer des données :

```text
Schema "public" has a version (42) that is newer than the latest available migration (41) !
```

## État et sondes

Ces points d'accès sont publics et ne donnent rien d'autre que l'état. Un état autre que `UP` s'accompagne
d'un HTTP 503.

| Point d'accès | Répond `UP` quand | Sert à |
| --- | --- | --- |
| `GET /actuator/health/liveness` | l'application tourne | redémarrer un conteneur bloqué (sonde de vivacité) |
| `GET /actuator/health/readiness` | l'application a démarré et accepte les requêtes | lui envoyer du trafic (sonde de disponibilité, répartiteur de charge) |
| `GET /actuator/health` | l'application tourne et joint sa base | le contrôle de santé de l'image, la supervision externe |

Ils répondent sur le port principal, qu'un [port de gestion](#métriques) soit défini ou non. L'image Docker
vérifie elle-même `/actuator/health` toutes les 10 secondes.

Avec Kubernetes, par exemple, une sonde de démarrage laisse le temps aux migrations d'une mise à jour :

```yaml
livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8080 }
startupProbe:
  httpGet: { path: /actuator/health/readiness, port: 8080 }
  failureThreshold: 30
  periodSeconds: 5
```

## Métriques

Kanop ne sert de métriques que sur un port de gestion séparé. Donnez à `KANOP_MANAGEMENT_PORT` un port libre
différent du port du serveur, `9090` par exemple. Kanop lance alors sur ce port un second serveur HTTP, qui
sert :

- `GET /actuator/prometheus`, les métriques au format texte Prometheus, sans authentification ;
- `GET /actuator/health` et ses groupes `liveness` et `readiness`, comme sur le port principal.

Tout autre chemin y répond 404, et `/actuator/prometheus` répond toujours 404 sur le port principal. Le serveur
de gestion écoute sur `KANOP_MANAGEMENT_ADDRESS`, `127.0.0.1` par défaut : seule la machine elle-même peut le
lire. L'image Docker indique `0.0.0.0`, car un port publié du conteneur n'atteint pas l'adresse de bouclage du
conteneur. Kanop refuse de démarrer quand `KANOP_MANAGEMENT_PORT` vaut le port du serveur ou `-1`.

:::caution
Le port de gestion n'a pas d'authentification. Ouvrez-le à votre réseau de supervision seulement : ne le faites
jamais passer par le reverse proxy et ne le publiez jamais sur internet. Avec Docker, publiez-le sur l'adresse
de bouclage ou gardez-le sur un réseau que seul Prometheus rejoint.
:::

```bash
docker run -d --name kanop --env-file /etc/kanop/kanop.env \
  -e KANOP_MANAGEMENT_PORT=9090 \
  --memory 2g -p 127.0.0.1:8080:8080 -p 127.0.0.1:9090:9090 ghcr.io/hagnox/kanop:0.17.0
```

Avec le [fichier compose](/fr/administration/existing-postgresql/#docker-compose), ajoutez
`KANOP_MANAGEMENT_PORT=9090` au fichier d'environnement et `"127.0.0.1:9090:9090"` sous `ports:` du service
`kanop`.

Une tâche de collecte Prometheus :

```yaml
scrape_configs:
  - job_name: kanop
    metrics_path: /actuator/prometheus
    scrape_interval: 30s
    static_configs:
      - targets: ["kanop.internal:9090"]
```

| Domaine | Métriques |
| --- | --- |
| JVM et processus | `jvm_memory_used_bytes`, `jvm_memory_max_bytes`, `jvm_gc_pause_seconds`, `jvm_threads_live_threads`, `process_cpu_usage`, `process_uptime_seconds` |
| Requêtes HTTP | `http_server_requests_seconds` (count, sum, max) par `method`, `status`, `outcome`, `exception` et `uri` |
| Pool de la base | `hikaricp_connections_active`, `_idle`, `_pending`, `_max`, `hikaricp_connections_acquire_seconds`, `hikaricp_connections_timeout_total` |
| Mises à jour en direct | `kanop_sse_connections`, les flux d'événements ouverts sur cette instance, voir [Mises à jour en direct](/fr/administration/configuration/#mises-à-jour-en-direct) |

Le label `uri` est la route de la requête, comme `/api/v1/projects/{id}/stories`, jamais l'adresse appelée.
Les requêtes qui ne correspondent à aucune route comptent comme `NOT_FOUND` ou `UNKNOWN`, et les pages web et
leurs fichiers comme `/**`. Aucun label ne contient de nom d'utilisateur, d'adresse e-mail, d'identifiant ni
de nom de projet.

Pour commencer, alertez sur `hikaricp_connections_pending` au-dessus de zéro pendant plusieurs minutes (le pool
est trop petit pour la charge, voir [Pool de connexions](/fr/administration/existing-postgresql/#pool-de-connexions)),
sur une part croissante de requêtes `status="5xx"`, et sur un `jvm_memory_used_bytes{area="heap"}` proche de
`jvm_memory_max_bytes`.

Sans port de gestion, surveillez l'instance de l'extérieur : les sondes ci-dessus, le processeur et la mémoire
du conteneur (`docker stats`, ou votre orchestrateur), et les statistiques propres à PostgreSQL. Réglez la
mémoire de Kanop avec `JAVA_TOOL_OPTIONS`, par exemple `-Xmx1g` dans un conteneur limité à 2 Go, voir
[Dimensionnement](/fr/administration/production-checklist/#dimensionnement).

## Journaux

Kanop écrit son journal sur la sortie standard, une ligne par événement :

```text
2026-11-18T09:12:03.512+01:00  INFO 1 --- [kanop] [           main] o.t.kanop.KanopApplication               : Started KanopApplication in 41.236 seconds (process running for 43.018)
```

- Avec Docker, lisez-le avec `docker logs kanop` (`-f` pour le suivre, `--since 1h` pour le restreindre).
  Réglez le pilote de journalisation de Docker et sa rotation (`--log-opt max-size=50m --log-opt max-file=5`),
  ou envoyez le journal vers votre outil de journaux.
- Sous systemd, il va dans le journal système : `journalctl -u kanop`.
- Pour écrire aussi un fichier, indiquez `LOGGING_FILE_NAME=/var/log/kanop/kanop.log`, dans un dossier où le
  compte de Kanop peut écrire. Le fichier est renouvelé à 10 Mo et conservé 7 jours.
- Pour plus de détails, indiquez `LOGGING_LEVEL_ORG_TBOUNSIAR_KANOP=DEBUG` pour tout Kanop, ou le paquet d'un
  domaine, par exemple `LOGGING_LEVEL_ORG_TBOUNSIAR_KANOP_SCRIPTING=DEBUG`, puis redémarrez.

Kanop n'écrit jamais dans son journal de mots de passe, de jetons, d'assertions SAML ni le corps des requêtes
de connexion. Lignes qui méritent une alerte : `ERROR` et les avertissements de Flyway au démarrage.
