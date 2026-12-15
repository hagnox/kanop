---
title: Projets, équipes et rôles
description: Créer un projet Scrum ou Kanban, lui donner une équipe, ajouter des membres et savoir ce que permet chaque rôle.
---

Un projet réunit le backlog, le plan, les tableaux et la documentation d'un produit, ainsi que l'équipe qui y
travaille. Tout utilisateur connecté peut en créer un, sauf si l'administrateur réserve la création de projets
aux administrateurs. Pour découvrir Kanop sur des données toutes prêtes, créez d'abord le projet d'exemple
Peetic, voir [Démarrage](/fr/getting-started/#projet-dexemple).

## Créer un projet

1. Sur la page **Projets**, cliquez sur **Nouveau projet**. Tant que vous n'avez aucun projet, le même bouton
   figure aussi au milieu de la page, à côté de **Créer un projet d'exemple** et d'**Importer**.
2. Saisissez la **Clé** et le **Nom**. La clé compte 1 à 10 lettres majuscules ou chiffres, comme `SHOP`, et ne
   doit pas être déjà prise sur l'instance. Choisissez-la avec soin : elle ne change plus une fois le projet
   créé, car elle préfixe la référence de chaque story et l'adresse de chaque page.
3. Vérifiez les autres champs. Leurs valeurs par défaut conviennent à un premier projet :

   | Champ | Valeur par défaut |
   | --- | --- |
   | Date de début | aujourd'hui |
   | Planning poker | Fibonacci, voir [Planning poker](#planning-poker) |
   | Type de projet | Scrum, voir [Type de projet](#type-de-projet) |
   | Équipe | une nouvelle équipe au nom du projet, voir [Équipes](#équipes) |
   | Projet privé | activé : seuls les membres lisent le projet |

4. Cliquez sur **Créer le projet**. Kanop ouvre le backlog, vide, du nouveau projet.

En tant que propriétaire du projet, vous êtes à la fois Product Owner et Scrum Master. Si Kanop affiche
« La création de projets est réservée aux administrateurs », demandez à un administrateur de créer le projet.

Pour préparer le premier sprint d'un projet Scrum, procédez dans cet ordre.

1. Dans l'onglet [Backlog](/fr/user-guide/backlog/), cliquez sur **Nouvelle story** pour saisir les premières
   stories. Acceptez-les et estimez leur effort.
2. Dans [Releases](/fr/user-guide/planning/), créez une release et ses sprints. Faites glisser les stories
   estimées dans le premier sprint.
3. Ajoutez votre équipe dans [Membres](#membres) ou invitez ses membres par e-mail.
4. Sur le [Tableau des tâches](/fr/user-guide/board/), créez et estimez les tâches avec l'équipe.
5. Activez le sprint dans **Releases**. Les stories planifiées passent à l'état En cours.

Dans un projet Kanban, les stories acceptées arrivent directement sur le [tableau Kanban](/fr/user-guide/kanban/).

## Propriétaire et visibilité

Le propriétaire de l'équipe du projet est le propriétaire du projet. Il compte comme Product Owner et Scrum
Master. Seuls lui et un administrateur peuvent supprimer le projet.

Un projet public est lisible par tout utilisateur connecté ; la liste des projets le range sous **Projets
publics**. Un projet privé n'est lisible que par ses membres. Seuls le propriétaire de l'équipe et un
administrateur changent la visibilité. Les autres Scrum Masters la voient en lecture seule et modifient le
reste des paramètres.

## Paramètres du projet

Les **Paramètres du projet** ont une page par section : **Général**, **Préférences**, **Équipe**, **Colonnes du
tableau** (**Colonnes du Kanban** dans un projet Kanban), **Modèles**,
[Modèles de notes](/fr/user-guide/release-notes/#modèles-de-notes) dans un projet Scrum,
[Acteurs](/fr/user-guide/actors/), [Tags](/fr/user-guide/tags/) pour le Product Owner et le Scrum Master,
**Apps**, et **Code** pour les dépôts liés. L'archivage et la suppression du projet se trouvent dans la
**Zone de danger**, en bas de **Général**, voir [Archiver ou supprimer](#archiver-ou-supprimer). Chaque page a sa propre adresse, comme `/projects/SHOP/settings/team`, que vous pouvez
mettre en favori ou partager.

## Préférences

La page **Préférences** fixe les règles de travail du projet. Tous les membres la lisent ; le Product Owner et le
Scrum Master la modifient. Un projet qui n'a jamais enregistré ses préférences suit les valeurs par défaut
ci-dessous.

| Préférence | Par défaut | Effet |
| --- | --- | --- |
| Sans estimation | non | Accepter une story l'estime à 1 point : l'équipe n'estime pas. |
| Story terminée avec sa dernière tâche | oui | Terminer la dernière tâche d'une story termine la story. Sinon, la story reste en cours jusqu'à ce que le Product Owner la marque terminée. |
| Assigner les nouvelles tâches à leur créateur | non | Une nouvelle tâche revient au membre qui la crée. |
| Assigner une tâche à son démarrage | oui | Une tâche démarrée sans responsable revient au membre qui la démarre. Une tâche passée à Terminé a toujours un responsable. |
| Tâches urgentes en cours en même temps | 0 (sans limite) | La limite vaut par sprint. Démarrer une tâche urgente de trop, ou déplacer une tâche en cours dans la ligne des urgences, est refusé. |
| Durée des sprints (jours) | 14 jours | Proposée par Générer des sprints, de 1 à 60 jours. |
| Fuseau horaire | celui du serveur | Fixe le jour des instantanés du burndown, le « aujourd'hui » des rapports et les semaines du Kanban. |
| Afficher la ligne des tâches urgentes, Afficher la ligne des tâches récurrentes | oui | Lignes en haut du tableau des tâches. Masquer une ligne masque ses tâches, qui restent dans le sprint. |

En ligne de commande : `kanop preference get --project SHOP` et
`kanop project update-preferences --project SHOP --urgent-task-limit 2`.

## Navigation

La barre du haut contient **Projets**, pour passer à un autre projet, **Équipes**, **Créer**, pour une story ou
une tâche urgente du sprint en cours, la recherche, les notifications et votre menu. En changeant de projet, vous restez
sur la même page si l'autre projet l'a aussi.

Dans un projet, la barre latérale de gauche liste les pages que vous pouvez ouvrir : les entrées de
Planification (Releases, Backlog, Features, Tableau des tâches ou Kanban, Rapports, et Rétrospective quand son
app est active), celles de Développement (Code, Docs, Apps), puis Membres et Paramètres du projet. Chaque page a
en haut une barre sombre avec ses vues, ses filtres et son bouton principal. Glisser une carte vers le haut,
sur cette barre, fait défiler la page.

Le bouton en bas de la barre latérale, ou `[` hors d'un champ de saisie, la replie en un rail d'icônes. Kanop
retient ce choix pour votre compte. Sur une fenêtre étroite, la barre démarre repliée ; sur un téléphone, elle
s'ouvre par-dessus la page depuis le bouton de menu de la barre du haut.

Les adresses des pages désignent le projet par sa clé, comme `/projects/SHOP/backlog`. Les anciens liens qui
portent le numéro du projet ouvrent toujours la bonne page.

Au clavier, la première tabulation d'une page affiche **Aller au contenu**, qui passe la barre du haut et la barre
latérale.

Les **Paramètres**, dans votre menu utilisateur, ont le même genre de barre latérale : voir
[Votre compte](/fr/user-guide/account/).

![Backlog avec la barre latérale repliée en rail](../../../../assets/screenshots/fr/light/sidebar-rail.png)

## Type de projet

**Nouveau projet** demande comment l'équipe travaille :

| Type | Fonctionnement | Entrées de la barre latérale |
| --- | --- | --- |
| Scrum (par défaut) | Releases et sprints : les stories sont planifiées dans des sprints et suivies sur un tableau des tâches. | Releases, Backlog, Features, Tableau des tâches, Rapports, Rétrospective quand son app est activée, Code, Docs, Apps, Membres, Paramètres du projet |
| Kanban | Flux continu : les stories avancent dans les colonnes du [tableau Kanban](/fr/user-guide/kanban/), sans sprint ni release. | Backlog, Features, Kanban, Rapports, Code, Docs, Apps, Membres, Paramètres du projet |

Le backlog, le bac à sable, les features, les tags, les commentaires, les abonnés, l'historique, les modèles de
story et les tâches existent dans les deux types. Dans un projet Kanban, une tâche appartient à sa story et
passe de À faire à En cours puis à Terminé dans l'onglet Tâches de la story.

Le Scrum Master peut changer le type sur la page **Général** des Paramètres du projet, après confirmation.
Rien n'est supprimé : sprints, releases,
tâches et données Kanban sont gardés, seulement masqués tant que le projet a l'autre type. Un lien vers une
page masquée ouvre le backlog, et l'API, les outils MCP et la ligne de commande refusent les opérations de
l'autre type.

## Équipes

Une équipe regroupe les Scrum Masters et les membres de l'équipe d'un ou de plusieurs projets. Un projet a une
seule équipe, et une équipe garde les mêmes personnes dans tous ses projets.

**Nouveau projet** propose **Nouvelle équipe**, au nom du projet, ou l'une des équipes dont vous êtes
propriétaire. **Paramètres → Mes équipes** liste les équipes dont vous êtes propriétaire ou Scrum Master, et
**Nouvelle équipe** en crée une. Dans les deux cas, vous devenez propriétaire et Scrum Master de la nouvelle équipe. Deux équipes
ne peuvent pas porter le même nom.

La page d'une équipe montre son propriétaire, ses projets et sa vélocité : la moyenne des 3 derniers sprints
clos de ses projets. Le propriétaire et les Scrum Masters renomment l'équipe et ajoutent, changent ou retirent
ses membres.

Quitter une équipe, c'est quitter tous ses projets :

- retirer quelqu'un de l'équipe le retire de chaque projet de l'équipe, rôles de Product Owner et de partie
  prenante compris ;
- un Scrum Master part avec **Quitter l'équipe** ; un membre de l'équipe part depuis l'onglet **Membres** d'un
  projet ;
- le propriétaire ne peut ni partir ni être retiré. Seul un administrateur change le propriétaire. Le nouveau
  devient propriétaire de chaque projet de l'équipe, et l'ancien reste Scrum Master.

Une équipe qui a des projets ne peut pas être supprimée : déplacez d'abord ses projets. Le propriétaire déplace
un projet vers une autre de ses équipes avec **Changer d'équipe**, sur la page **Équipe** des Paramètres du projet. Les
Scrum Masters et les membres de la nouvelle équipe remplacent ceux de l'ancienne, les Product Owners et parties
prenantes qui sont dans la nouvelle équipe perdent ce rôle dans le projet, et les stories et les tâches sont
gardées.

La planification automatique d'un sprint ou d'une release, par l'API ou les outils MCP, prend la vélocité de
l'équipe quand aucune vélocité n'est donnée.

## Rôles

Chaque membre a l'un de ces jeux de rôles : Product Owner, Scrum Master, Product Owner et Scrum Master, Membre
de l'équipe, ou Partie prenante. Scrum Master et Membre de l'équipe sont des rôles d'équipe : ils valent dans
tous les projets de l'équipe. Product Owner et Partie prenante se donnent projet par projet.

| Action | Product Owner | Scrum Master | Membre de l'équipe | Partie prenante |
| --- | --- | --- | --- | --- |
| Lire le projet, le backlog, le plan et le tableau | oui | oui | oui | oui |
| Proposer une story | oui | oui | oui | oui |
| Accepter, classer, renvoyer des stories au bac à sable | oui | | | |
| Créer et modifier les features | oui | | | |
| Estimer les stories | oui | oui | oui | |
| Planifier releases et sprints, planifier les stories | oui | oui | | |
| Gérer les membres, archiver le projet | | oui | | |
| Exporter le projet | oui | oui | | |
| Créer, prendre et mettre à jour des tâches | oui | oui | oui | |
| Libérer une tâche tenue par un autre membre | oui | oui | | |
| Déplacer les stories sur le tableau Kanban | oui | oui | oui | |
| Modifier les colonnes du tableau | | oui | | |
| Modifier les modèles de story et les réglages des dépôts | oui | oui | | |
| Modifier les modèles de notes | oui | oui | | |
| Générer les notes de release et de sprint | oui | oui | oui | oui |

Un Product Owner qui devient simple membre de l'équipe perd son rôle de Product Owner dans les projets de
l'équipe, et une partie prenante qui rejoint l'équipe cesse d'être partie prenante. Les parties prenantes
n'existent que sur les projets privés : rendre un projet public les retire, et elles ne reviennent pas s'il
redevient privé.

## Membres

L'onglet **Membres** d'un projet sert à ajouter des membres, changer leurs rôles et les retirer. Il sépare le rôle
d'équipe et les rôles de projet de chaque personne. Le propriétaire de l'équipe est marqué **Propriétaire de
l'équipe** et ne peut être ni modifié ni retiré : un projet garde donc toujours son Scrum Master. Donner Scrum
Master ou Membre de l'équipe ajoute la personne à l'équipe. Tout membre peut quitter un projet ; un membre de
l'équipe quitte alors toute l'équipe.

La recherche de membres trouve les personnes avec qui vous partagez une équipe ou un projet, par
identifiant, prénom ou nom, dès 2 caractères. Une autre personne ne se trouve que par son identifiant
exact. Sa photo n'est pas montrée non plus : une personne hors de vos équipes et projets apparaît avec ses
initiales.

Certains membres ne se modifient pas à la main. « Géré par » suivi du nom d'un mapping signifie que leurs rôles
viennent d'un [mapping des membres](/fr/use-cases/entitlement-reconciliation/). « Géré par scim » signifie que
l'annuaire de votre organisation les a ajoutés par le [provisionnement](/fr/administration/provisioning/).

![Onglet Membres : le propriétaire en Product Owner et Scrum Master, un Scrum Master, deux membres de l'équipe et une partie prenante](../../../../assets/screenshots/fr/light/members.png)

### Invitations

Pour ajouter une personne qui n'a pas de compte, ou dont vous ne trouvez pas le compte, invitez-la par e-mail
sous **Invitations**. Dans l'onglet Membres d'un projet, le Scrum Master ou le propriétaire de l'équipe invite un
Product Owner, ou une partie prenante sur un projet privé. Sur la page d'une équipe, il invite un Scrum Master
ou un membre de l'équipe, pour tous les projets de l'équipe.

L'adresse reçoit un lien pour créer un compte avec elle, même quand l'inscription libre est fermée. Le nouveau
compte est actif tout de suite et a le rôle. Si l'adresse appartient déjà à un compte, son titulaire se
connecte comme d'habitude et reçoit le rôle à ce moment-là. Dans les deux cas, le projet apparaît ensuite sous
**Mes projets**, sur la page **Projets**.

Un lien vaut 14 jours. La liste montre les invitations en attente, qui les a envoyées et quand elles expirent.
Inviter de nouveau la même adresse change le rôle et envoie un nouveau lien ; l'ancien ne marche plus. **Révoquer**
met fin à une invitation. Une invitation ne retire jamais un rôle : un Scrum Master invité comme membre de
l'équipe reste Scrum Master. Chaque personne peut envoyer 30 invitations par heure.

Quand le serveur n'envoie pas d'e-mail, Kanop affiche le lien avec un bouton de copie après l'invitation :
envoyez-le vous-même. Il n'est affiché qu'une fois ; **Nouveau lien**, sur l'invitation en attente, en crée un
autre. Comme un tel lien ne prouve rien sur l'adresse, le compte créé avec lui attend qu'un administrateur
l'active.

## Archiver ou supprimer

**Archiver le projet**, dans la **Zone de danger** de la page **Général** des paramètres, met le projet en
lecture seule pour tout le monde : rien n'est perdu, et le projet reste dans la liste avec le badge **Archivé**.
Seul un administrateur peut le désarchiver. Archivez un projet terminé que d'autres auront encore besoin de
consulter.

:::danger
**Supprimer le projet** efface le projet et toutes ses données : stories, tâches, sprints, documentation,
commentaires et fichiers joints. Cette action est irréversible. [Exportez le projet](#exporter) avant si vous
risquez d'en avoir besoin. Seuls le propriétaire de l'équipe et un administrateur peuvent supprimer un projet.
:::

## Exporter

Un Product Owner ou un Scrum Master télécharge tout le projet avec **Exporter le projet**, sur la page **Général** des
paramètres, y compris un projet archivé. Le fichier est un zip nommé d'après la clé et le jour, comme
`SHOP-2026-12-06.zip`.

Le zip contient `project.json` et les fichiers joints. `project.json` reprend le projet, ses préférences,
membres, tags, colonnes du tableau, modèles de story, releases, sprints, features, stories, tâches, tests
d'acceptation, pages de documentation, commentaires et pièces jointes. Chaque personne y figure une fois, avec
son identifiant, son e-mail et son nom, jamais son mot de passe. Les fichiers des éléments sont sous
`attachments/items/`, ceux des pages de documentation sous `attachments/docs/`.

Ne sont pas exportés : l'historique des modifications, l'historique du burndown, les versions et les liens des
pages, les tours de planning poker, les rétrospectives, les apps du projet, les connexions aux forges et les
filtres personnels. Chaque export est inscrit au [journal d'audit](/fr/administration/audit-log/).

![Carte Export des paramètres Général : le contenu du zip et le bouton Exporter le projet](../../../../assets/screenshots/fr/light/project-export.png)

En ligne de commande, `kanop project export --project SHOP --save SHOP.zip` écrit le même zip. L'outil MCP
`export_project` le renvoie jusqu'à 32 Mio de fichiers joints ; au-delà, téléchargez-le depuis l'application ou
par `GET /api/v1/projects/{projectId}/export`.

## Importer

Tout utilisateur connecté peut créer un projet à partir d'un export Kanop, ou d'un
[export iceScrum](#depuis-icescrum), avec **Importer**, à côté de **Nouveau projet** sur la page des projets. Kanop lit
le fichier et affiche un aperçu ; rien n'est encore créé.

- L'aperçu compte les releases, sprints, features, stories, tâches, pages et autres éléments. Une valeur que
  Kanop ne peut pas prendre, comme un nom trop long ou une date avant 1900, est listée avec sa place dans le
  fichier et bloque l'import jusqu'à ce que le fichier soit corrigé. De même pour un plan que les tableaux ne
  pourraient pas montrer : une story suggérée dans un sprint, une tâche hors du sprint de sa story, un élément
  dans une colonne de l'autre tableau. Les avertissements, comme un projet
  archivé qui revient ouvert, ne bloquent pas.
- La clé et le nom du fichier sont proposés. Une clé déjà prise sur cette instance doit être changée. Si vous
  choisissez une autre clé et que le fichier a des pages de documentation, l'aperçu prévient que les liens
  écrits dans ces pages gardent l'ancienne clé.
- Le projet va dans une nouvelle équipe au nom de l'équipe du fichier, ou dans une équipe dont vous êtes
  propriétaire.
- Choisissez l'utilisateur Kanop que devient chaque personne du fichier. Un utilisateur qui a le même e-mail
  est proposé si vous travaillez déjà avec lui, mais personne n'est choisi à votre place et aucun compte n'est
  créé. Sans utilisateur, ce que la personne a écrit vous est attribué, et ses tâches n'ont pas de responsable.
  Les fichiers joints comptent dans l'[espace accordé à chaque utilisateur](/fr/user-guide/attachments/), pour
  celui qui les reçoit.

![Aperçu de l'import : les décomptes, la clé et le nom, l'équipe et les personnes du fichier](../../../../assets/screenshots/fr/light/project-import.png)

**Importer le projet** crée tout d'un coup, avec les numéros, les rangs et les dates de création du fichier, et
ouvre le nouveau projet, dont vous êtes Product Owner et Scrum Master. L'import est inscrit au
[journal d'audit](/fr/administration/audit-log/) avec les rôles donnés à chaque membre.

Le fichier attend sur le serveur une heure au plus ; quitter la page ou choisir un autre fichier l'abandonne.
Les fichiers jusqu'à 512 Mo sont acceptés, une limite que l'administrateur peut changer
(`KANOP_IMPORT_MAX_SIZE`, voir [Configuration](/fr/administration/configuration/)).

En ligne de commande, `kanop project import --content @base64:SHOP.zip --dry-run` affiche l'aperçu. Sans
`--dry-run`, la commande crée le projet, avec `--pkey`, `--name` et les personnes en
`--users '[{"fileUserId": 3, "userId": 7}]'`. L'outil MCP `import_project` fait de même jusqu'à 32 Mio ;
au-delà, envoyez le fichier par `POST /api/v1/project-imports`.

### Depuis iceScrum

Importer accepte aussi l'export d'un projet iceScrum 7 ou plus récent : le fichier `.xml`, ou le `.zip` qui
contient le XML et son dossier `attachments/`. Seul le zip apporte les fichiers joints aux stories, tâches,
features et sprints. Les exports d'iceScrum R6 sont refusés : ouvrez le projet dans iceScrum 7 et exportez-le
de nouveau.

L'aperçu affiche « Export iceScrum » avec sa version, et ses avertissements disent ce qui change en route :

- les stories gelées reviennent suggérées, les stories en revue reviennent en cours ;
- les pièces jointes de type lien, les pièces jointes du projet, l'historique d'activité et les instantanés du
  burndown sont laissés de côté ;
- le Textile des descriptions et des notes reste du texte, il n'est pas converti en Markdown ;
- les textes plus longs que ce que Kanop accepte, comme une longue rétrospective, sont coupés ;
- les mots de passe, les réglages de compte et les préférences des utilisateurs du fichier ne sont jamais lus.

## Planning poker

Le champ **Planning poker**, dans **Nouveau projet** et sur la page **Général** des paramètres, choisit l'échelle
des cartes : Fibonacci (0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89) ou Entiers.
