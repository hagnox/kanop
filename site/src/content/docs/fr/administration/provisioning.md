---
title: Provisionnement
description: Laisser Microsoft Entra ID ou Okta créer, mettre à jour et désactiver les comptes Kanop et aligner les équipes sur les groupes de l'annuaire par SCIM 2.0.
---

Avec le provisionnement, votre annuaire gère les comptes Kanop. Microsoft Entra ID, Okta ou un autre annuaire
SCIM 2.0 crée un compte pour chaque personne que vous affectez à Kanop, tient à jour son nom et son e-mail,
désactive le compte quand elle part, et aligne les équipes sur ses groupes.

Avant de commencer, vérifiez que :

- l'annuaire peut joindre `/scim/v2` sur l'adresse publique de Kanop : si votre reverse proxy ou votre pare-feu
  ne laisse passer que certains chemins, ajoutez celui-ci, depuis les adresses de l'annuaire ;
- un compte administrateur peut créer le jeton et en rester propriétaire tant que le provisionnement tourne.

Les administrateurs trouvent l'adresse SCIM et les étapes de mise en place dans
**Paramètres → Instance → Provisionnement**.

![Page Provisionnement : l'adresse SCIM avec son bouton de copie, l'authentification par jeton Bearer, les étapes du jeton et la correspondance du nom d'utilisateur pour Entra ID et Okta](../../../../assets/screenshots/fr/light/admin-provisioning.png)

## Ce que l'annuaire peut faire

| Action dans l'annuaire | Dans Kanop |
| --- | --- |
| Créer un utilisateur | un compte actif sans mot de passe ; l'utilisateur se connecte après une [réinitialisation du mot de passe](/fr/user-guide/account/) |
| Modifier un utilisateur | l'identifiant, le prénom, le nom et l'e-mail suivent l'annuaire |
| Désactiver un utilisateur | le compte est désactivé : ses sessions sont fermées et ses jetons d'accès révoqués |
| Réactiver un utilisateur | le compte est réactivé ; les jetons révoqués avant le restent |
| Supprimer un utilisateur | le compte est désactivé, jamais supprimé : ses stories, tâches et commentaires gardent leur auteur |
| Créer un groupe | une équipe du même nom |
| Ajouter ou retirer des membres du groupe | des membres de l'équipe avec le rôle Membre de l'équipe sont ajoutés ou retirés |
| Renommer un groupe | l'équipe est renommée |
| Supprimer un groupe | l'équipe est supprimée, sauf si elle a des projets : Kanop refuse alors |

Kanop ne définit jamais de mot de passe depuis l'annuaire.

## Jeton

L'annuaire appelle Kanop avec un jeton d'accès personnel qui a la portée `kanop.scim` :

1. Connectez-vous en administrateur et ouvrez **Paramètres → Mon compte → Jetons d'accès**.
2. Créez un jeton, décochez `kanop.mcp` et cochez `kanop.scim`. Seuls les administrateurs voient cette portée.
3. Choisissez son expiration, 365 jours au plus, puis copiez le jeton pour la configuration de l'annuaire
   ci-dessous.

:::caution
Les requêtes s'exécutent au nom du propriétaire du jeton : ce compte doit rester un administrateur actif. S'il
est désactivé ou perd le droit, le jeton cesse de fonctionner et l'annuaire signale des erreurs. Renouvelez le
jeton avant son expiration et collez le nouveau dans l'annuaire.
:::

Un jeton `kanop.scim` n'atteint que le serveur SCIM, qui refuse tout autre jeton. Voir
[Jetons](/fr/administration/tokens/).

## Noms d'utilisateur

Les identifiants Kanop contiennent des lettres, des chiffres, `.`, `_` et `-`, et pas de `@`. Les annuaires
envoient par défaut une adresse e-mail comme nom d'utilisateur, et Kanop la refuse avec un message qui demande
d'associer `userName` à l'alias de l'utilisateur dans l'annuaire. Configurez la correspondance de `userName`
comme indiqué ci-dessous pour chaque annuaire.

Un identifiant déjà pris, ou un e-mail ou un identifiant d'annuaire qui appartient à un autre compte, est
refusé aussi.

## Comptes existants

L'annuaire gère les comptes qu'il a créés. Il ne reprend un compte créé dans Kanop, trouvé par son
identifiant, que si ce compte est actif et a la même adresse e-mail des deux côtés. Il ne modifie jamais un
compte administrateur, et ne réactive jamais un compte désactivé qu'il n'a pas créé. Quand une reprise est
refusée, l'annuaire signale l'erreur : alignez les adresses e-mail dans Kanop ou dans l'annuaire.

## Groupes et équipes

Un groupe devient une équipe du même nom. L'administrateur propriétaire du jeton est propriétaire de l'équipe
et en est le Scrum Master, et les membres du groupe sont membres de l'équipe avec le rôle Membre de l'équipe.
Donnez-leur d'autres rôles dans les projets de l'équipe comme d'habitude : les rôles Product Owner et Partie
prenante restent propres à chaque projet.

Seules les équipes créées par l'annuaire sont des groupes. L'annuaire ne voit, ne renomme et ne supprime jamais
une équipe créée dans Kanop, et un groupe qui porte le nom d'une équipe existante est refusé.

Sur la page de l'équipe, les membres ajoutés par l'annuaire portent la mention **Géré par scim** : les
gestionnaires de l'équipe ne peuvent ni les retirer ni changer leur rôle, c'est l'annuaire qui le fait. Les
membres ajoutés à la main restent tels quels ; si l'annuaire ajoute l'un d'eux, il le reprend avec son rôle.
Quand plus aucun jeton actif ne porte la portée `kanop.scim`, par exemple après la révocation du jeton de
l'annuaire, ces membres redeviennent des membres ordinaires que les gestionnaires de l'équipe peuvent modifier.
Un jeton compte jusqu'à sa révocation ou son expiration, même si son propriétaire n'est plus administrateur.

L'annuaire ajoute un utilisateur à un groupe par l'identifiant du compte Kanop : l'utilisateur doit donc être
provisionné d'abord. Affectez les personnes à Kanop, pas seulement les groupes. Un compte désactivé n'est pas
ajouté à un groupe.

## Microsoft Entra ID

1. Dans le centre d'administration Microsoft Entra, ouvrez
   **Enterprise applications → New application → Create your own application**, et choisissez l'application
   que vous ne trouvez pas dans la galerie. Nommez-la Kanop.
2. Ouvrez **Provisioning**, réglez **Provisioning Mode** sur **Automatic** et, sous **Admin Credentials**,
   renseignez :
   - **Tenant URL** : l'adresse SCIM de la page Provisionnement, par exemple `https://kanop.example.com/scim/v2` ;
   - **Secret Token** : le jeton `kanop.scim`.

   **Test Connection** doit réussir. Enregistrez.
3. Ouvrez **Mappings → Provision Microsoft Entra ID Users**. Modifiez la ligne `userName` et réglez son
   attribut source sur `mailNickname`. Gardez `active`, `emails[type eq "work"].value`, `name.givenName`,
   `name.familyName` et `externalId` ; Kanop ignore les autres lignes, qui peuvent rester. Pour provisionner
   les équipes, laissez **Provision Microsoft Entra ID Groups** activé avec ses correspondances par défaut
   (`displayName`, `members`, `externalId`) ; sinon réglez-le sur **No**.
4. Dans **Users and groups**, affectez les personnes qui utilisent Kanop et les groupes à transformer en
   équipes. Laissez **Scope** sur **Sync only assigned users and groups**. Entra ID provisionne aussi comme
   utilisateurs les membres d'un groupe affecté.
5. Réglez **Provisioning Status** sur **On** et enregistrez. Entra ID fait un cycle environ toutes les
   40 minutes ; **Provision on demand** crée tout de suite un utilisateur pour vérifier la configuration.

Quand une personne est désaffectée ou désactivée dans Entra ID, le cycle suivant désactive le compte Kanop.
Quand l'utilisateur est supprimé, Entra ID envoie la suppression après sa période de suppression réversible,
et Kanop désactive le compte aussi.

## Okta

1. Dans l'Okta Admin Console, ouvrez l'intégration d'application Kanop, ou créez-en une, par exemple pour la
   [connexion OIDC ou SAML2](/fr/administration/sso/). Dans **General → App Settings → Edit**, réglez
   **Provisioning** sur **SCIM** et enregistrez.
2. Ouvrez **Provisioning → Integration → Edit**, et renseignez :
   - **SCIM connector base URL** : l'adresse SCIM de la page Provisionnement ;
   - **Unique identifier field for users** : `userName` ;
   - **Supported provisioning actions** : **Import New Users and Profile Updates**, **Push New Users**,
     **Push Profile Updates**, et **Push Groups** pour provisionner les équipes ;
   - **Authentication Mode** : **HTTP Header**, avec le jeton `kanop.scim` comme Bearer.

   **Test Connector Configuration** doit réussir. Enregistrez.
3. Dans **Provisioning → To App → Edit**, activez **Create Users**, **Update User Attributes** et
   **Deactivate Users**. Laissez **Sync Password** désactivé : Kanop ignore les mots de passe.
4. Dans **Sign On → Credentials Details**, réglez **Application username format** sur
   **Okta username prefix** : `jane.doe` pour `jane.doe@example.com`.
5. Dans **Assignments**, affectez les personnes ou les groupes qui utilisent Kanop.
6. Pour provisionner les équipes, ouvrez **Push Groups**, choisissez les groupes par nom ou par règle, et
   poussez-les. Okta crée l'équipe, puis tient à jour son nom et ses membres. Délier un groupe poussé avec
   **Delete the group in the target app** supprime l'équipe si elle n'a pas de projets.

Désactiver ou désaffecter un utilisateur dans Okta désactive le compte Kanop ; le réactiver réactive le
compte.

## Connexion

Un compte provisionné n'a ni mot de passe ni identité liée. L'utilisateur définit un mot de passe avec
**Mot de passe oublié ?** sur la page de connexion. Pour utiliser l'authentification unique, il lie ensuite son identité
sous [Comptes liés](/fr/user-guide/account/#comptes-liés). L'authentification unique seule n'ouvre jamais un
compte provisionné : Kanop ne lie une identité à un compte qu'à la demande de l'utilisateur, jamais par
l'e-mail.

## Référence SCIM

Kanop garde `userName`, `externalId`, `name.givenName`, `name.familyName`, `active` et un e-mail : le principal,
sinon celui de type work, sinon le premier. Il accepte et ignore les autres attributs, l'extension entreprise
et les mots de passe.

Les ressources sont `/Users`, `/Groups`, `/ServiceProviderConfig`, `/ResourceTypes` et `/Schemas`, sous
`/scim/v2` :

- `/Users` filtre sur `userName eq "…"` (sans tenir compte de la casse) et `externalId eq "…"` (exact) ;
- `/Groups` filtre sur `displayName eq "…"` (sans tenir compte de la casse) et `externalId eq "…"` (exact), et
  accepte `excludedAttributes=members` ;
- les deux acceptent `startIndex` et `count`, 200 au plus ;
- les modifications partielles (PATCH) utilisent les opérations `add`, `replace` et `remove`, avec ou sans
  chemin.

Les opérations groupées, le tri, les ETags et les changements de mot de passe ne sont pas pris en charge. Un
identifiant, un e-mail, un identifiant d'annuaire ou un nom de groupe déjà pris répond 409 avec le type SCIM
`uniqueness`, et supprimer un groupe qui a encore des projets répond 409. Une reprise refusée répond 403, un
identifiant avec `@` répond 400.
