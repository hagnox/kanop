---
title: Votre compte
description: Profil, paramètres (affichage, notifications, sécurité, jetons d'accès, comptes de forge), et où se trouvent les paramètres des équipes, des projets et de l'instance.
---

Votre avatar, en haut à droite, ouvre le menu utilisateur : [**Mes tâches**](/fr/user-guide/my-tasks/), **Profil**,
**Paramètres**, **Code source** et **Se déconnecter**. Le profil, c'est ce que les autres membres voient de vous. Les paramètres
regroupent le reste de votre compte, les équipes et les projets que vous gérez et, pour les administrateurs,
l'instance.

**Code source** ouvre, dans un nouvel onglet, le code source de la version de Kanop que fait tourner votre
serveur. Kanop est un logiciel libre sous [licence publique générale GNU Affero v3.0](https://www.gnu.org/licenses/agpl-3.0.html),
et l'article 13 de cette licence donne à chaque utilisateur d'une instance le droit d'en obtenir le code source.
Par défaut, le lien ouvre le tag de la version dans le [dépôt public](https://github.com/hagnox/kanop) ; un
administrateur qui fait tourner un Kanop modifié le fait pointer vers le code modifié avec
`KANOP_SOURCE_CODE_URL`, voir [Configuration](/fr/administration/configuration/).

## Créer un compte

Quand l'inscription libre est ouverte, **Créer un compte**, sur la page de connexion, demande un nom
d'utilisateur, vos prénom et nom, un e-mail et un mot de passe. Kanop envoie alors un lien à cette adresse :
suivez-le pour activer le compte avant de vous connecter. Le lien sert une fois, pendant 24 heures par défaut.
S'il n'arrive pas, **Renvoyer le lien** sur la confirmation, ou **E-mail d'activation non reçu ?** sur la page
de connexion, en envoie un nouveau. Un compte toujours pas activé 30 jours après l'inscription (par défaut) est
supprimé : il faut alors s'inscrire de nouveau.

Le lien d'une [invitation](/fr/user-guide/projects-and-roles/#invitations) ouvre la même page avec l'adresse
invitée déjà remplie, même quand l'inscription libre est fermée. Ce compte est actif tout de suite, sauf si le
lien a été transmis à la main parce que le serveur n'envoie pas d'e-mail : un administrateur l'active alors.

## Profil

Le **Profil** contient votre prénom, votre nom, votre e-mail et votre photo, tels que les autres membres les
voient.

La photo est un PNG ou un JPEG de 2 Mo et 4096 × 4096 pixels au plus, 4 mégapixels pour un JPEG progressif.
Kanop la réduit et retire ses métadonnées. Le WebP est refusé. En ligne de commande :
`kanop my-photo set --content @base64:avatar.jpg` (voir [Ligne de commande](/fr/api/cli/)).

Changer votre e-mail demande votre mot de passe actuel, et la nouvelle adresse ne s'applique qu'une fois
confirmée. Kanop envoie un lien à la nouvelle adresse et garde l'actuelle, pour la connexion, les
réinitialisations de mot de passe et les notifications, jusqu'à ce que vous suiviez ce lien. Le lien sert une
fois, pendant 24 heures par défaut. Kanop prévient aussi l'adresse actuelle de la demande, puis du changement
une fois fait : vous apprenez ainsi un changement que vous n'avez pas demandé.

Tant que vous n'avez pas confirmé, le profil affiche l'adresse en attente avec **Renvoyer le lien**, trois fois par
heure au plus, et **Annuler le changement**. Demander une autre adresse remplace celle en attente, et les liens
précédents ne fonctionnent plus.

Un mauvais mot de passe saisi ici compte comme un échec de connexion : après 5 échecs depuis la même adresse,
les vérifications de mot de passe depuis celle-ci attendent une minute, puis plus longtemps à chaque nouvel
échec. Vos jetons et l'authentification unique continuent de fonctionner.

Un compte qui se connecte uniquement par authentification unique n'a pas de mot de passe et affiche son e-mail
en lecture seule : demandez à un administrateur de le changer. Le changement fait par un administrateur
s'applique aussitôt et remplace celui que vous aviez demandé. L'e-mail ne se change que dans le navigateur,
jamais avec un jeton ni par les outils MCP.

## Paramètres

La barre latérale des **Paramètres** est groupée par portée, et chaque groupe n'apparaît qu'aux utilisateurs
concernés :

- **Mon compte** : **Affichage**, **Notifications**, **Sécurité**, **Jetons d'accès** et **Comptes de forge**,
  pour tout le monde.
- **Équipes** : **Mes équipes**, avec les équipes dont vous êtes propriétaire ou Scrum Master (toutes pour un
  administrateur) et **Nouvelle équipe**. Voir [Projets, équipes et rôles](/fr/user-guide/projects-and-roles/#équipes).
- **Projets** : **Projets que j'administre**, avec les projets où vous êtes Product Owner ou Scrum Master et un
  bouton **Paramètres** pour chacun. Les paramètres eux-mêmes restent dans le projet.
- **Instance** : **Accès**, **Utilisateurs**, **Personnalisation**, **Tags**, **Journal d'audit**,
  **Provisionnement** et **Assistant**, et **Scripts** quand les [scripts](/fr/integrations/scripting/) sont
  activés. Réservé aux administrateurs.

La barre se replie comme la [barre latérale du projet](/fr/user-guide/projects-and-roles/#navigation).

## Affichage

Choisissez le **Thème** (Système, Clair ou Sombre) et la **Langue** (Système, anglais ou français) de Kanop dans
ce navigateur.
Avec Système, Kanop suit la langue du navigateur quand c'est le français ou l'anglais, et l'anglais sinon. La
page de connexion a son propre choix de langue.

Les e-mails sont écrits dans la dernière langue que vous avez utilisée dans Kanop.

![Page Affichage avec le thème et la langue sur Système](../../../../assets/screenshots/fr/light/preferences.png)

## Notifications

**M'envoyer un e-mail pour les stories que je suis** active ou coupe les e-mails des stories. Voir
[Suivre des stories](/fr/user-guide/notifications/).

## Sécurité

Cette page regroupe votre mot de passe et les identités externes avec lesquelles vous vous connectez.

### Mot de passe

Pour changer votre mot de passe, saisissez d'abord l'actuel. Le changement :

- révoque vos jetons d'accès ;
- déconnecte vos autres sessions de navigateur, et donne à celle-ci un nouveau cookie de session : une copie de
  l'ancien ne fonctionne plus ;
- coupe l'accès de vos clients OAuth, comme un client MCP connecté par OAuth, qui doivent de nouveau être
  autorisés.

**Mot de passe oublié ?** sur la page de connexion envoie un lien de réinitialisation. Une réinitialisation fait de
même et déconnecte aussi la session qui a suivi le lien. Quand un administrateur définit votre mot de passe,
vos jetons, toutes vos sessions et l'accès de vos clients OAuth prennent fin.

### Comptes liés

Cette section liste les identités externes, OIDC ou SAML2, avec lesquelles vous pouvez vous connecter.
**Lier**, suivi du nom du fournisseur, vous envoie chez le fournisseur d'identité, et l'identité avec laquelle vous vous y connectez est liée à votre compte Kanop.
**Délier** demande une confirmation. Les deux se font dans une session de navigateur, jamais avec un jeton. Voir
[Authentification unique](/fr/administration/sso/).

## Jetons d'accès

Les jetons d'accès personnels permettent aux scripts, au [client en ligne de commande](/fr/api/cli/) et aux
clients MCP d'agir en votre nom. Créez-les dans le navigateur : un jeton ne peut pas en créer un autre. Voir
[Jetons](/fr/administration/tokens/#jetons-daccès-personnels).

Quand un administrateur coupe les jetons d'accès personnels sur la page [Accès](/fr/administration/access/),
vous ne pouvez plus en créer et vos jetons sont suspendus. Ils reviennent quand l'accès est rouvert, et vous
pouvez les révoquer en attendant. Quand le serveur MCP est coupé, la configuration des clients MCP est masquée
et la portée MCP est indiquée comme indisponible.

## Comptes de forge

Les pull requests sur GitHub, Gitea, Forgejo et Bitbucket, et les branches poussées sans commit de vous, ne
portent aucun e-mail auquel Kanop puisse se fier : il ne peut vous les attribuer que par votre compte de forge.
Sur Gitea, Forgejo et Bitbucket, il en va de même des commits.

Pour chaque connexion de forge de vos projets, saisissez votre identifiant et choisissez **Lier** : un identifiant
GitHub, Gitea ou Forgejo, ou un nom d'utilisateur GitLab. Kanop le cherche sur la forge et garde l'identifiant
de compte de la forge : un identifiant renommé correspond toujours, et un identifiant repris plus tard par
quelqu'un d'autre ne correspond pas.

Bitbucket Cloud ne trouve pas un compte par son nom d'utilisateur : saisissez plutôt votre identifiant de compte
Atlassian, l'`account_id` que renvoie `GET https://api.bitbucket.org/2.0/user`, comme `557058:1a2b3c4d-...`. Kanop
affiche alors votre pseudo Bitbucket.

Un compte lié attend que le Product Owner ou le Scrum Master le confirme sur la page **Code** du projet (voir
[Comptes des membres](/fr/user-guide/repositories/#comptes-des-membres)) ; d'ici là, les liens qui en viennent
restent non vérifiés. **Changer** remplace l'identifiant, et un autre compte doit être confirmé de nouveau. **Délier**
demande une confirmation. Les liens qui vous sont déjà attribués gardent votre nom comme auteur.

![Page Comptes de forge avec un identifiant GitHub confirmé et une connexion GitLab sans compte](../../../../assets/screenshots/fr/light/forge-accounts.png)
