---
title: Authentification unique d'entreprise
description: Connecter les salariés avec le fournisseur d'identité OIDC ou SAML2 de l'entreprise, à côté des comptes locaux.
---

L'entreprise connecte ses salariés avec son fournisseur d'identité, tandis que les prestataires gardent des
comptes Kanop locaux. Tous deviennent des utilisateurs Kanop ordinaires, avec des rôles projet.

## Côté fournisseur d'identité

Créez un client pour Kanop. Ci-dessous, `{baseUrl}` est l'adresse à laquelle les utilisateurs ouvrent Kanop,
et `{registrationId}` l'identifiant que vous donnerez au fournisseur dans Kanop, par exemple `corp`.

- OIDC : un client confidentiel avec le flux authorization code, les scopes `openid profile email` et l'URI
  de redirection `{baseUrl}/login/oauth2/code/{registrationId}`.
- SAML2 : l'entity id et les métadonnées du fournisseur de service sont sur
  `{baseUrl}/saml2/service-provider-metadata/{registrationId}`, l'assertion consumer service sur
  `{baseUrl}/login/saml2/sso/{registrationId}`.

## Côté Kanop

1. Écrivez l'enregistrement dans un fichier de configuration hors de l'image, comme `/etc/kanop/sso.yml`,
   avec les propriétés Spring Security standard (`spring.security.oauth2.client.registration.*` ou
   `spring.security.saml2.relyingparty.registration.*`). Démarrez Kanop avec
   `SPRING_CONFIG_IMPORT=file:/etc/kanop/sso.yml`. Les secrets restent dans des variables d'environnement,
   comme `${KANOP_CORP_CLIENT_SECRET}`. Un fournisseur OIDC peut aussi se déclarer uniquement par variables
   d'environnement.
2. Nommez le bouton de connexion avec `kanop.auth.sso.names.<registrationId>`.
3. Pour SAML2, générez la paire de clés du fournisseur de service hors du dépôt et indiquez-la dans
   `signing.credentials` de l'enregistrement.
4. Choisissez `KANOP_SSO_AUTO_PROVISION`. Avec `true`, la première connexion crée le compte Kanop. Avec
   `false`, la valeur par défaut, seules les identités que les utilisateurs ont liées à leur compte peuvent se
   connecter.
5. Liez votre propre identité au compte administrateur d'amorçage, pour pouvoir vous connecter en
   administrateur par le fournisseur.

La page [Authentification unique](/fr/administration/sso/) donne des exemples Microsoft Entra ID et Keycloak,
les étapes de l'administrateur et un environnement Keycloak pour essayer les deux protocoles.

## Ce que voient les utilisateurs

La page de connexion affiche un bouton par fournisseur à côté du formulaire local. Un utilisateur lie et
délie ses identités externes dans **Paramètres → Mon compte → Sécurité**, sous **Comptes liés** ; il peut en lier plusieurs à
un même compte.

Kanop rattache une identité à un utilisateur par son émetteur et son sujet, jamais par l'e-mail seul. Un
fournisseur qui laisse ses utilisateurs choisir leur adresse e-mail ne peut donc pas s'emparer d'un
compte existant.

Les rôles projet restent dans Kanop : le Scrum Master de chaque projet ajoute les personnes dans l'onglet
**Membres**. Les utilisateurs qui se connectent par le fournisseur créent des jetons d'accès personnels comme les
autres : l'API REST et le serveur MCP fonctionnent aussi pour eux. Pour donner les rôles projet à partir des
groupes du fournisseur à chaque connexion, voir
[Rôles projet depuis un IDM ou un PAM](/fr/use-cases/entitlement-reconciliation/).
