---
title: Client en ligne de commande
description: La commande kanop pilote un serveur Kanop depuis un terminal ou un script, par l'endpoint MCP et un jeton d'accès personnel.
---

`kanop` permet de consulter et de modifier vos projets depuis un terminal ou un script. Le client
interroge le [serveur MCP](/fr/api/mcp/) sur `/mcp` pour obtenir les commandes et leurs options.
Chaque commande s'exécute avec les droits du titulaire du jeton.

Installez Node.js 24 ou une version ultérieure. Sur une nouvelle instance, demandez à un administrateur
d'activer les deux options dans **Paramètres → Instance → Accès**. Si la connexion échoue, le code
d'erreur indique quel [réglage](/fr/administration/access/) vérifier.

| Erreur | Option à activer |
| --- | --- |
| `PERSONAL_TOKENS_DISABLED` | Jetons d'accès personnels |
| `MCP_SERVER_DISABLED` | Serveur MCP |

## Installation

L'archive de chaque [version](/fr/getting-started/#fichiers-de-la-version) contient le client sous forme de
paquet npm, `cli/kanop-cli-0.17.0.tgz` ; il n'est pas publié sur le registre npm. Installez-le globalement
depuis l'archive décompressée pour mettre `kanop` dans le PATH :

```bash
npm install -g ./cli/kanop-cli-0.17.0.tgz
kanop version
```

Comme les commandes viennent du serveur, un client d'une version plus ancienne reçoit quand
même les outils d'un serveur plus récent.

## Connexion

Avec un compte qui a un mot de passe, le client se connecte et crée lui-même son jeton :

```bash
kanop login --url https://kanop.example.org --username alice --password-stdin < password.txt
kanop whoami
```

Il se connecte comme le navigateur, crée un [jeton d'accès personnel](/fr/administration/tokens/) avec les
portées `kanop.mcp` et `kanop.api`, puis se déconnecte. Le jeton s'appelle `kanop-cli <profil> <date>` et
reçoit l'expiration par défaut du serveur, 30 jours sauf réglage contraire ; `--token-name` et
`--expires-in-days` les changent. Le mot de passe n'est jamais enregistré.

Un compte qui ne se connecte que par SSO n'a pas de mot de passe. Créez un jeton dans le navigateur, sous
**Paramètres → Mon compte → Jetons d'accès**, et connectez-vous avec :

```bash
kanop login --url https://kanop.example.org --token-stdin < token.txt
```

Le jeton doit avoir la portée `kanop.mcp`, et aussi `kanop.api` pour `kanop user set-password`.

Mots de passe et jetons ne sont lus que sur l'entrée standard : ils restent ainsi hors de l'historique du
shell. Le jeton est vérifié auprès du serveur, puis enregistré dans `config.json`, sous `%APPDATA%\kanop` sous
Windows, et sous `$XDG_CONFIG_HOME/kanop` ou `~/.config/kanop` ailleurs. Sous Linux et macOS, le fichier a le
mode 0600 ; sous Windows, il dépend des droits du dossier de profil. Le client n'affiche jamais le jeton.

Le fichier est écrit dans un fichier temporaire du même dossier, puis renommé par-dessus l'ancien. S'il est
illisible ou invalide, chaque commande s'arrête avec `CONFIG_ERROR` et laisse le fichier en l'état :
corrigez-le ou supprimez-le.

`kanop logout` révoque le jeton enregistré sur le serveur, oublie la connexion et supprime le fichier quand il
ne reste plus de connexion. Se reconnecter sous le même profil révoque l'ancien jeton une fois le nouveau
enregistré. Si le serveur est injoignable, la connexion est oubliée quand même et un avertissement vous
demande de révoquer le jeton vous-même, sous **Paramètres → Mon compte → Jetons d'accès** (voir
[Jetons](/fr/administration/tokens/)).

### Adresse du serveur

Le HTTP en clair n'est accepté que pour `localhost`, `127.0.0.0/8` et `[::1]`. Toute autre adresse `http://`
arrête la commande avec `PLAIN_HTTP` avant l'envoi d'un jeton ou d'un mot de passe. Mettez
`KANOP_INSECURE_HTTP=1` pour l'autoriser sur un réseau de confiance ; la connexion et `user set-password`
affichent quand même un avertissement. Les redirections ne sont pas suivies : un serveur qui répond 301, 302,
303, 307 ou 308 donne `REDIRECT_REFUSED` avec l'adresse visée, à passer ensuite avec `--url`.

`KANOP_URL` et `KANOP_TOKEN` passent avant le fichier de configuration, ce qui convient aux travaux de CI, et
`--url` change l'adresse pour une seule commande. Un jeton enregistré n'est envoyé qu'à l'adresse avec laquelle
il a été obtenu (même schéma, hôte, port et chemin). Avec une autre `--url` ou un autre `KANOP_URL`, la commande
s'arrête avec `URL_MISMATCH` avant d'envoyer quoi que ce soit : connectez-vous à ce serveur sous un autre
profil, ou passez son jeton dans `KANOP_TOKEN`. `KANOP_CONFIG_DIR` et `KANOP_CACHE_DIR` déplacent les dossiers
de configuration et de cache.

## Profils

Un fichier de configuration garde une connexion par utilisateur, chacune sous un nom de profil. Sans
`--profile`, le client utilise le profil `default`.

```bash
kanop login --url https://kanop.example.org --username alice --password-stdin --profile po < alice.txt
kanop login --url https://kanop.example.org --username bob --password-stdin --profile dev < bob.txt
kanop use PAY --profile po
kanop use PAY --profile dev
kanop story accept 41 --profile po
kanop task take 88 --profile dev
kanop profiles
```

```text
profile	url	project
default *	https://kanop.example.org	PAY
dev	https://kanop.example.org	PAY
po	https://kanop.example.org	PAY
```

`*` marque le profil actif. `--profile` peut se placer n'importe où dans la ligne de commande, et
`KANOP_PROFILE` le fixe pour tout un shell. `kanop whoami` affiche le nom du profil et les limites de son jeton
(voir [Sortie et erreurs](#sortie-et-erreurs)), et `kanop logout --profile dev` n'oublie que cette connexion.
Chaque profil garde son propre projet par défaut. Un nom compte de 1 à 32 lettres, chiffres, `_` ou `-`, et
commence par une lettre ou un chiffre. `KANOP_URL` et `KANOP_TOKEN` passent toujours avant les profils.

## Projet

`--project` prend un identifiant numérique ou une clé de projet comme `PAY`. Fixez un projet par défaut pour ne
plus le répéter :

```bash
kanop use PAY        # enregistré dans le fichier de configuration
kanop use            # affiche le projet par défaut
kanop use --clear
```

`KANOP_PROJECT` passe avant le projet enregistré, et `--project` avant les deux.

Les pages d'un espace de documentation n'appartiennent à aucun projet. Les commandes de documentation prennent
alors `--space` avec l'identifiant ou la clé de l'espace, et le projet par défaut est ignoré :

```bash
kanop doc-space list
kanop doc-page list --space ARCH
kanop doc-page get --space ARCH --page 12
kanop doc-page-version compare --space ARCH --page 12 --from 1 --to 3
kanop comment add --space ARCH --target-type doc_page --target 12 --body "Toujours vrai ?"
kanop doc-space-member set --space ARCH --user 7 --role writer
```

## Commandes

```bash
kanop help                  # toutes les commandes avec une ligne de description
kanop tools                 # noms bruts des outils
kanop schema story create   # options d'une commande (ou : kanop story create --help)
kanop story --help          # les verbes d'un groupe
kanop help --compact        # conventions et une ligne par commande avec ses options
```

Le nom d'une commande vient du nom de son outil : `create_story` devient `kanop story create`,
`update_task_state` devient `kanop task update-state`. Les objets en deux mots gardent les deux :
`create_story_template` devient `kanop story-template create`, `create_story_branches` devient
`kanop story-branch create`, `get_scripting_status` devient `kanop scripting get-status`. `board-column`,
`kanban-story`, `scm-connection`, `scm-setting`, `recurrent-task` et `my-activity` suivent le même principe.
Tout outil peut aussi s'appeler par son nom : `kanop call create_story --projectId 3 ...`.

Quand plusieurs outils listent la même chose, une option d'identifiant choisit l'outil : `list_sprint_tasks`
est `kanop task list --sprint 12`, `list_story_tasks` est `kanop task list --story 40`, et `get_project_team`
est `kanop team get --project PAY`. `report get --sprint|--release` et `follower list --story` fonctionnent de
la même façon.

### Identifiants et références

Les options d'identifiant acceptent aussi les références affichées dans l'application et dans les tableaux :
`--project PAY`, `--story PAY-41`, `--task PAY-T88`, `--sprint S7` (ou `current`, `next`, `last`),
`--release R2`. Un nombre reste un identifiant. Le serveur résout une référence dans le projet de la commande
et la nomme quand elle n'existe pas (`STORY_NOT_FOUND: No story PAY-99`). Les tableaux placent la colonne `ref`
juste après l'identifiant.

Un identifiant ou une référence passé seul remplace l'option d'identifiant de la commande :
`kanop story get PAY-7` équivaut à `kanop story get --story PAY-7`. Avec deux identifiants, il remplit celui qui
n'est pas donné en option : `kanop story plan PAY-41 --sprint S12`.

### Options

Les options se placent après la commande : `kanop task update --project PAY --task 12`. Une option écrite avant
le groupe, comme dans `kanop --project PAY task update ...`, est refusée avec le code de sortie 2 : le client ne
sait si une option prend une valeur qu'une fois la commande connue. `--help` ou `--version` seuls, et
`--profile`, font exception.

Les options viennent des paramètres des outils. Les valeurs d'énumération ne tiennent pas compte de la casse,
les booléens s'écrivent `--option` ou `--no-option`, les listes `a,b` ou en répétant l'option, et les dates
`aaaa-mm-jj`.

Une valeur texte `@fichier` lit un fichier relatif au dossier courant, `-` lit l'entrée standard, et `@@x`
passe le texte `@x` tel quel. Les chemins absolus et ceux qui sortent du dossier courant demandent
`KANOP_ALLOW_FILE_READ=1` dans l'environnement. Il n'existe pas d'option pour cela, car un texte copié d'une
story pourrait l'ajouter lui-même. Les fichiers de plus de 1 Mo et ceux qui ressemblent à des secrets ne sont
jamais lus : `.env*`, `.npmrc`, `.netrc`, `.git-credentials`, `.docker/config.json`, tout ce qui est sous
`.git/`, `.ssh/`, `.aws/`, `.gnupg/` ou `.kube/`, les clés `id_*`, `*.pem`, `*.key`, `*.p12`, `*.pfx`,
`*.jks`, `*.kdbx`.

Un paramètre qui prend un fichier en base64, comme une photo, une pièce jointe de documentation ou un export de
projet à importer, accepte `@base64:fichier`. Le fichier est lu en octets et envoyé en base64, avec les mêmes
règles de chemin, jusqu'à 32 Mo. Le serveur applique quand même sa propre limite pour chaque type de fichier,
4 Mo pour une pièce jointe par exemple.

La liste des outils est gardée en cache une heure. `--refresh` la recharge, et `KANOP_CACHE_TTL` fixe la durée
en secondes.

Un outil du serveur dont la commande masquerait une commande intégrée, comme `login`, n'a pas de commande
propre : lancez-le avec `kanop call <outil>`. Avec `KANOP_DEBUG=1`, le client nomme sur stderr chaque outil
écarté ainsi.

### Exemples

```bash
kanop project list
kanop use PAY
kanop item search --query "mot de passe"   # stories, tâches, features et pages de vos projets
kanop item search --query keycloak --project-key PAY --types DOC_PAGE --page 1   # un projet, pages seulement, éléments 6 à 10
kanop story create --name "Réinitialiser le mot de passe" --type user_story --description @reset.md
kanop story list --bucket backlog --fields id,uid,name,effort
kanop story estimate --story PAY-41 --effort 5
kanop story plan --story PAY-41 --sprint next
kanop task list --sprint current
kanop my-photo set --content @base64:avatar.jpg   # votre photo de profil, PNG ou JPEG
kanop acceptance-test list --story 41
kanop acceptance-test get --story 41 --acceptance-test 7
kanop task create --story 41 --name "Modèle d'e-mail" --estimation 2
kanop task update-state --task 88 --state in_progress
kanop task move --task 88 --story PAY-42          # sous une autre story du projet
git log -1 --format=%B | kanop comment add --target-type story --target 41 --body -
kanop story-template list
kanop story-template apply 41 --template 2
kanop saved-filter create --name "Défauts" --story-type DEFECT
kanop story-branch create 41
```

Quand l'app planning poker est active, un vote se mène aussi depuis le terminal (`poker-vote list`, `get`,
`open`, `play-card`, `reveal`, `start-round`, `estimate`, `close`) :

```bash
kanop poker-vote open --project PAY --story 42
kanop poker-vote play-card --project PAY --vote 7 --card 5
kanop poker-vote reveal --project PAY --vote 7
kanop poker-vote estimate --project PAY --vote 7 --effort 5
```

## Type de projet et équipes

`project create` et `project update` prennent `--type scrum|kanban` ; sans cette option, un nouveau projet est
Scrum. `project create --team 5` place le projet dans une équipe existante dont vous êtes propriétaire. Sans
`--team`, une nouvelle équipe au nom du projet est créée, avec vous comme propriétaire et Scrum Master.

```bash
kanop project create --pkey OPS --name Operations --start-date 2026-11-16 --type kanban
kanop use OPS
kanop story create --name "Renouveler les certificats" --type technical
kanop story accept 1
kanop board-column list --board kanban
kanop kanban-story move 1 --column 14
```

Les commandes sont les mêmes pour tous les projets, puisqu'elles viennent de la liste d'outils. Une commande
qui ne convient pas au type du projet échoue avec le code de sortie 1 et ne change rien :

```text
$ kanop sprint list --project OPS
PROJECT_TYPE_MISMATCH: This operation requires a SCRUM project
```

| Fonctionne dans | Commandes |
| --- | --- |
| Projets Scrum seulement | `release ...`, `sprint ...`, `story plan`, `unplan`, `shift-to-next-sprint`, `mark-done`, `mark-undone`, `task list --sprint`, `task create --sprint`, `recurrent-task copy`, `report get`, et `task update-state` avec `--column`, `--story` ou `--target-type`. `story turn-into-task` demande un sprint en cours. |
| Projets Kanban seulement | `kanban-story list`, `kanban-story move`, `kanban-metric get` |
| Les deux | tout le reste. Dans un projet Kanban, `task update-state 88 --state done` fait avancer une tâche de story sans sprint. |

La page [Serveur MCP](/fr/api/mcp/#type-de-projet) donne la même liste par nom d'outil.

Les équipes ont leurs propres commandes : `team list`, `team create`, `team set-member-role --team 5 --user 12
--role scrum_master`, `team leave`, `project change-team --team 6`. `member set-roles` écrit les rôles Scrum
Master et Membre de l'équipe sur l'équipe du projet : ils valent donc pour tous les projets de l'équipe. Voir
[Projets, équipes et rôles](/fr/user-guide/projects-and-roles/).

## Administration

Les administrateurs fixent le mot de passe d'un compte, par exemple d'un compte créé sans mot de passe :

```bash
kanop user set-password --user alice --password-stdin < password.txt
```

`--user` prend un nom d'utilisateur ou un identifiant numérique, et le jeton doit avoir la portée `kanop.api`.
Les jetons d'accès, les sessions de navigateur et les accès OAuth de l'utilisateur prennent fin. Changer votre
propre mot de passe révoque aussi le jeton du client : reconnectez-vous ensuite. Les autres utilisateurs
reçoivent `FORBIDDEN: Access denied`. Les mots de passe ne passent jamais par les outils MCP.

Les administrateurs donnent ou retirent aussi le droit d'administrateur d'un compte. Le dernier administrateur
actif garde ce droit (`LAST_ADMINISTRATOR`). Voir [Administrateurs](/fr/administration/users/#administrateurs).

```bash
kanop user set-admin --user 12 --admin
kanop user set-admin --user 12 --no-admin
```

Les administrateurs lisent le [journal d'audit](/fr/administration/audit-log/). Tout le monde lit la
[personnalisation](/fr/administration/branding/) de l'instance, qui se règle dans le dossier de personnalisation du
serveur et non en ligne de commande. Tous ceux qui lisent un projet listent ses apps, et son Product Owner ou son
Scrum Master les active.

```bash
kanop audit-event list --outcome FAILURE --from 2026-11-01
kanop branding get
kanop app list --project PAY
kanop app enable --project PAY --app forge-automation
```

## Sortie et erreurs

Les listes s'affichent en valeurs séparées par des tabulations, avec une ligne d'en-tête, alignées dans un
terminal. Seules les colonnes courtes sont affichées par défaut : `--fields id,name,creator.username` choisit
les colonnes, `--json` affiche le résultat complet, et `-q` n'affiche que les identifiants.

`--save <fichier>` écrit le fichier renvoyé par une commande (son `content` en base64) dans un nouveau fichier
et affiche le reste du résultat : `kanop project export --project PAY --save PAY.zip`,
`kanop attachment get --project PAY --attachment 12 --save spec.pdf`. Le fichier doit se trouver sous le
dossier courant et ne pas exister encore.

Les caractères de contrôle de ce qu'envoie le serveur, comme les noms, les descriptions et les textes
d'erreur, sont affichés échappés : un nom de story ne peut donc pas déplacer le curseur, changer le titre du
terminal ni écrire dans le presse-papiers. La sortie `--json` reste du JSON valide avec les mêmes valeurs.

Une erreur tient sur une ligne de la sortie d'erreur, `CODE: message`, par exemple `FORBIDDEN: Access denied`.
Une erreur de validation nomme le champ et sa limite, par exemple
`VALIDATION_ERROR: name: at most 100 characters`.

Un [jeton](/fr/administration/tokens/#niveau-daccès-et-projets) peut être en lecture seule ou limité à certains
projets. `kanop whoami` l'affiche :

```text
level	read only
projects	PAY, OLD (archived)
```

Quand une de ces limites provoque un refus, l'erreur le précise. Une écriture avec un jeton en lecture seule se termine par
`(this token only reads; create a read and write token in Settings > My account > Access tokens and log in with it)`. Un
projet hors d'un jeton limité répond `PROJECT_NOT_FOUND`, comme un projet qui n'existe pas, suivi de
`(this token only reaches PAY, OLD (archived); kanop whoami shows its limits)`.

| Code de sortie | Sens |
| --- | --- |
| 0 | succès |
| 1 | l'outil a renvoyé une erreur, ou le serveur a refusé la requête (`HTTP_404`...) |
| 2 | erreur d'usage : commande ou option inconnue, option placée avant la commande, commande ou verbe manquant, valeur manquante ou invalide, `HTTP_400`, `CONFIG_ERROR` |
| 3 | authentification : pas connecté, jeton refusé, portée manquante, connexion refusée (`BAD_CREDENTIALS`, `ACCOUNT_DISABLED`, `RATE_LIMITED`), pas administrateur, `URL_MISMATCH`, `PLAIN_HTTP` |
| 4 | réseau : serveur injoignable, délai dépassé (30 s), HTTP 5xx, `REDIRECT_REFUSED` |
