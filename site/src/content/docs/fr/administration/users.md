---
title: Utilisateurs
description: Créer, modifier, désactiver et réactiver les comptes d'une instance Kanop, définir leur mot de passe et choisir les administrateurs.
---

Les administrateurs gèrent les comptes dans **Paramètres → Instance → Utilisateurs**. Chaque ligne donne
l'identifiant, le nom, l'e-mail, l'état et la dernière connexion. Un bouclier signale un administrateur,
**Sans mot de passe** un compte qui n'en a pas encore, et **En attente** un compte créé par inscription dont le
lien d'activation n'a pas encore été suivi.

![Page Utilisateurs : le champ de recherche, le filtre État et le bouton Nouvel utilisateur au-dessus du tableau des comptes, chaque ligne avec son état, sa dernière connexion, son bouton de modification et son menu](../../../../assets/screenshots/fr/light/admin-users.png)

Le champ de recherche porte sur l'identifiant, le nom et l'e-mail, à partir de 2 caractères. Le filtre
**État** garde les comptes actifs, désactivés ou en attente. Les deux s'appliquent ensemble.

## Créer et modifier un compte

**Nouvel utilisateur** demande un identifiant, un prénom et un nom, un e-mail et, si vous le souhaitez, un mot
de passe. Le compte peut se connecter tout de suite : il n'attend pas d'e-mail d'activation comme un compte créé
par inscription. Sans mot de passe, l'utilisateur se connecte après une
[réinitialisation](/fr/user-guide/account/), par [authentification unique](/fr/administration/sso/), ou une
fois que vous lui en avez défini un.

Le crayon d'une ligne modifie l'identifiant, le prénom, le nom et l'e-mail.

## Menu d'une ligne

Le bouton « ... » d'une ligne ouvre son menu :

- **Définir le mot de passe** : choisissez un nouveau mot de passe. Les jetons d'accès du compte sont révoqués et
  ses sessions ouvertes sont fermées.
- **Désactiver** : l'utilisateur ne peut plus se connecter. Ses sessions sont fermées, ses jetons d'accès révoqués
  et les autorisations données aux clients OAuth retirées. Il reste membre de ses projets.
- **Activer** : l'utilisateur peut de nouveau se connecter. Les jetons et autorisations retirés par la
  désactivation ne reviennent pas.
- **Valider l'inscription**, sur un compte en attente : le compte peut se connecter tout de suite, et les liens
  d'activation déjà envoyés ne fonctionnent plus. L'utilisateur n'a jamais confirmé son adresse : ne le faites
  que si vous savez qu'elle est bien la sienne, par exemple quand l'e-mail d'activation s'est perdu.
- **Nommer administrateur**, ou **Retirer le droit d'administration** : voir [Administrateurs](#administrateurs).

Vous ne pouvez désactiver ni votre propre compte ni un administrateur. Retirez d'abord le droit
d'administration.

## Administrateurs

Un administrateur a tous les droits dans Kanop : toutes les équipes et tous les projets, les utilisateurs et
les paramètres de l'instance. Le premier est le compte d'amorçage (`KANOP_ADMIN_USERNAME`, voir
[Configuration](/fr/administration/configuration/)). Ensuite, tout administrateur donne ou retire le droit
depuis le menu d'une ligne, après confirmation. Les comptes qui se connectent par
[authentification unique](/fr/administration/sso/) le reçoivent de la même façon.

Le changement s'applique tout de suite. Les sessions de l'utilisateur dans le navigateur sont fermées, et sa
prochaine connexion porte le nouveau droit ; ses jetons d'accès personnels et ses accès OAuth le suivent dès
leur prochain appel. Les autres administrateurs reçoivent un e-mail qui dit qui a changé le droit de qui, si
l'[envoi d'e-mails](/fr/administration/mail/) est configuré.

Quelques règles gardent l'instance administrable :

- Seul un compte qui peut se connecter reçoit le droit : le menu ne le propose pas sur un compte désactivé ou
  en attente.
- Le dernier administrateur actif garde son droit. Nommez d'abord un autre administrateur.
- Vous pouvez retirer votre propre droit tant qu'il reste un autre administrateur. Vous êtes alors déconnecté.
- Un utilisateur au nom duquel s'exécutent des scripts ne doit pas être administrateur : ses scripts s'arrêtent dès
  qu'il reçoit le droit, voir [Identité d'exécution](/fr/integrations/scripting/#identité-dexécution).

Une connexion en cours à l'instant précis où le droit est retiré peut encore ouvrir une session avec l'ancien
droit. C'est une limite connue, que partage la désactivation d'un compte.

## Comptes en attente

Un compte créé par inscription attend le lien envoyé à son adresse. D'ici là, il ne peut pas se connecter, la
recherche d'utilisateurs ne le trouve pas, même par son identifiant exact, et il ne peut rejoindre ni équipe
ni projet.

Un compte encore en attente 30 jours après son inscription est supprimé, ce qui libère son identifiant et son
adresse. Un compte qui avait déjà reçu une place dans une équipe ou un projet est gardé. Le délai se règle
avec `kanop.auth.email-verification.pending-account-ttl`, voir
[Inscription](/fr/administration/configuration/#inscription).

## Appartenances gérées hors de Kanop

Deux sources peuvent attribuer les rôles dans les projets et les équipes à la place de l'onglet Membres :

- un [mapping des membres](/fr/use-cases/entitlement-reconciliation/) des scripts, qui lit un fournisseur
  d'identité ou un autre système à la connexion ou selon un planning. Ses membres affichent **Géré par** et le
  nom du mapping ;
- le [provisionnement](/fr/administration/provisioning/) de votre annuaire par SCIM. Ses membres affichent
  **Géré par scim**.

Personne ne modifie ni ne retire ces appartenances à la main, depuis l'application web, l'API REST ou les outils
MCP : changez-les à leur source. Supprimer le fichier du mapping en fait des appartenances ordinaires.

## API, MCP et ligne de commande

L'API REST offre les mêmes opérations aux administrateurs :

| Opération | Requête |
| --- | --- |
| Lister et rechercher | `GET /api/v1/admin/users?query=&state=ALL&page=0&size=20` (`state` : `ALL`, `ENABLED`, `DISABLED`, `PENDING`) |
| Créer | `POST /api/v1/admin/users` |
| Modifier | `PUT /api/v1/admin/users/{id}` |
| Désactiver ou activer | `PUT /api/v1/admin/users/{id}/enabled` avec `{"enabled": false}` |
| Donner ou retirer le droit d'administration | `PUT /api/v1/admin/users/{id}/admin` avec `{"admin": true}` |
| Valider une inscription en attente | `POST /api/v1/admin/users/{id}/activation` |
| Définir le mot de passe | `PUT /api/v1/admin/users/{id}/password` avec `{"password": "..."}` |

Chaque compte de la réponse porte `registrationPending`. Retirer le droit au dernier administrateur répond
`LAST_ADMINISTRATOR`, et le donner à un compte qui ne peut pas se connecter `ACCOUNT_NOT_ACTIVE`.

Le [serveur MCP](/fr/api/mcp/) a les mêmes outils, `activate_user` et `set_user_admin` compris, tout comme le
[client en ligne de commande](/fr/api/cli/), par exemple `kanop user set-admin --user <id> --admin` (ou
`--no-admin`). Ils ne définissent jamais de mot de passe : `create_user` crée donc un compte sans mot de passe.

Chaque changement du droit d'administration est aussi écrit dans le journal de l'application avec les
identifiants de l'utilisateur et de l'administrateur.
