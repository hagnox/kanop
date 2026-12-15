---
title: Enterprise single sign-on
description: Sign employees in with the corporate OIDC or SAML2 identity provider, next to local accounts.
---

The company signs its employees in with a corporate identity provider, while contractors keep local Kanop
accounts. Both end up as ordinary Kanop users with project roles.

## On the identity provider

Create a client for Kanop. Below, `{baseUrl}` is the address users open Kanop at, and `{registrationId}` the id
you will give the provider in Kanop, for example `corp`.

- OIDC: a confidential client with the authorization code flow, the scopes `openid profile email`, and the
  redirect URI `{baseUrl}/login/oauth2/code/{registrationId}`.
- SAML2: the service provider entity id and metadata are at
  `{baseUrl}/saml2/service-provider-metadata/{registrationId}`, the assertion consumer service at
  `{baseUrl}/login/saml2/sso/{registrationId}`.

## In Kanop

1. Write the registration in a configuration file outside the image, such as `/etc/kanop/sso.yml`, with the
   standard Spring Security properties (`spring.security.oauth2.client.registration.*` or
   `spring.security.saml2.relyingparty.registration.*`). Start Kanop with
   `SPRING_CONFIG_IMPORT=file:/etc/kanop/sso.yml`. Secrets stay in environment variables, such as
   `${KANOP_CORP_CLIENT_SECRET}`. An OIDC provider can also be set with environment variables only.
2. Name the login button with `kanop.auth.sso.names.<registrationId>`.
3. For SAML2, generate the service provider key pair outside the repository and point the registration's
   `signing.credentials` to it.
4. Choose `KANOP_SSO_AUTO_PROVISION`. With `true`, the first login creates the Kanop account. With `false`, the
   default, only identities that users have linked to their account can sign in.
5. Link your own identity to the bootstrap administrator account, so that you can also sign in as
   administrator through the provider.

The [Single sign-on](/en/administration/sso/) page has Microsoft Entra ID and Keycloak examples, the
administrator steps, and a Keycloak setup to try both protocols.

## What users see

The login page shows one button per provider next to the local login form. A user links and unlinks external
identities in **Settings → My account → Security**, under **Linked accounts**, and can link several to one account.

Kanop matches an identity to a user by issuer and subject, never by email alone. A provider that lets its
users choose their email address therefore cannot take over an existing account.

Project roles stay in Kanop: the Scrum Master of each project adds people on the **Members** tab. Users who sign
in through the provider create personal access tokens like anyone else, so the REST API and the MCP server
work for them too. To give project roles from the provider's groups at each login, see
[Project roles from an IDM or PAM](/en/use-cases/entitlement-reconciliation/).
