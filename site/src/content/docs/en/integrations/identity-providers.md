---
title: Identity providers
description: Sign people in with a corporate OIDC or SAML2 identity provider.
---

Kanop is a standard OIDC relying party and SAML2 service provider, built on Spring Security. Any identity
provider that speaks one of these protocols can sign users in. The repository ships a Keycloak realm to try
both.

## What happens at sign-in

1. The user picks the provider on the sign-in page.
2. Kanop receives the identity and looks for an account linked to that issuer and subject.
3. If there is none and `KANOP_SSO_AUTO_PROVISION=true`, Kanop creates the account. With `false`, the
   default, the sign-in is refused until the user links that identity from their account.

Kanop never matches an external identity to an account by email alone. A provider that lets its users choose
their email address therefore cannot take over an existing account.

## Several providers at once

Each registration in your SSO configuration file gets its own button on the sign-in page, named by
`kanop.auth.sso.names`. A company can run its workforce provider over OIDC, a partner federation over SAML2,
and local accounts for service users, side by side. A user can link several identities to one account.

## SSO with the API and MCP

Users who sign in through SSO create personal access tokens like local users. The tokens are signed by Kanop
and act with the user's Kanop roles. Project roles are managed in Kanop, by hand or by a membership mapping that
turns identity provider groups into project roles at each sign-in: see
[Project roles from an IDM or PAM](/en/use-cases/entitlement-reconciliation/).

The configuration is described on the [Single sign-on](/en/administration/sso/) page.
