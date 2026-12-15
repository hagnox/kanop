---
title: Fournisseurs d'identité
description: Connecter les utilisateurs avec un fournisseur d'identité OIDC ou SAML2 d'entreprise.
---

Kanop est un client OIDC (relying party) et un fournisseur de services SAML2 standard, construit sur Spring
Security. Tout fournisseur d'identité qui parle l'un de ces protocoles peut connecter vos utilisateurs. Le dépôt
fournit un realm Keycloak pour essayer les deux.

## Ce qui se passe à la connexion

1. L'utilisateur choisit le fournisseur sur la page de connexion.
2. Kanop reçoit l'identité et cherche un compte lié à cet émetteur et à ce sujet.
3. S'il n'y en a pas et que `KANOP_SSO_AUTO_PROVISION=true`, Kanop crée le compte. Avec `false`, la valeur par
   défaut, la connexion est refusée tant que l'utilisateur n'a pas lié cette identité depuis son compte.

Kanop ne rapproche jamais une identité externe d'un compte par la seule adresse e-mail. Un fournisseur qui
laisse ses utilisateurs choisir leur adresse ne peut donc pas s'emparer d'un compte existant.

## Plusieurs fournisseurs à la fois

Chaque enregistrement de votre fichier de configuration SSO a son propre bouton sur la page de connexion,
nommé par `kanop.auth.sso.names`. Une entreprise peut proposer à la fois son fournisseur interne en
OIDC, une fédération de partenaires en SAML2 et des comptes locaux pour les utilisateurs de service. Un
utilisateur peut lier plusieurs identités à un même compte.

## Le SSO avec l'API et MCP

Les utilisateurs qui se connectent par SSO créent des jetons d'accès personnels comme les utilisateurs
locaux. Les jetons sont signés par Kanop et agissent avec les rôles Kanop de l'utilisateur. Les rôles dans
les projets se gèrent dans Kanop, à la main ou par un mapping des membres qui transforme les groupes du
fournisseur d'identité en rôles de projet à chaque connexion : voir
[Rôles projet depuis un IDM ou un PAM](/fr/use-cases/entitlement-reconciliation/).

La configuration est décrite sur la page [Authentification unique](/fr/administration/sso/).
