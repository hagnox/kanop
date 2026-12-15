---
title: Single sign-on
description: Configure OIDC and SAML2 identity providers next to local accounts.
---

Local accounts, OIDC and SAML2 work together and lead to the same Kanop users. Kanop links an outside identity
to an account by its issuer and subject, never by email alone. Users link or unlink their identities
themselves in **Settings → Security**, in the browser, see
[Your account](/en/user-guide/account/#linked-accounts). A link cannot be started with an API token, and the
identity is linked only to the user who started the link in that browser session.

By default, only an identity already linked to an account can sign in. With `KANOP_SSO_AUTO_PROVISION=true`,
the first sign-in of an unknown identity creates its Kanop account. Turn it on when the provider only knows
people who should get an account, such as your organisation's directory.

:::caution
Leave `KANOP_SSO_AUTO_PROVISION` off for a provider anyone can sign up with: everyone who creates an account
there would get a Kanop account at their first sign-in, as with open registration.
:::

## Declare a provider

The Kanop archive and image declare no identity provider. You add yours without rebuilding anything, with the
standard Spring Security properties: `spring.security.oauth2.client.registration.<id>` and
`spring.security.oauth2.client.provider.<id>` for OIDC, `spring.security.saml2.relyingparty.registration.<id>`
for SAML2. `<id>` is a registration id you choose, such as `entra` or `keycloak`, and it appears in the
addresses below. Write it in lower case, with letters and digits only if you use environment variables.

Each registration gets its own button on the sign-in page, so several providers work side by side.
`kanop.auth.sso.names.<id>` sets the label of the button; without it the button shows the id.

### In a configuration file

Write the registrations in a YAML file outside the image, for example `/etc/kanop/sso.yml`, and point Kanop
to it:

```bash
SPRING_CONFIG_IMPORT=file:/etc/kanop/sso.yml
```

Keep the secrets out of the file with `${VARIABLE}` placeholders, and set the variables in the environment
file of the service. If a client id or secret still holds a placeholder at startup because its variable is
missing, Kanop refuses to start and names the variable. With Docker, mount the file read-only:

```bash
docker run -d --name kanop --restart unless-stopped --memory 2g -p 127.0.0.1:8080:8080 \
  --env-file /etc/kanop/kanop.env \
  -e SPRING_CONFIG_IMPORT=file:/etc/kanop/sso.yml \
  -v /etc/kanop/sso.yml:/etc/kanop/sso.yml:ro \
  -v /etc/kanop/kanop.p12:/run/kanop/kanop.p12:ro ghcr.io/hagnox/kanop:0.17.0
```

With the [compose file](/en/administration/existing-postgresql/#docker-compose), add
`SPRING_CONFIG_IMPORT=file:/etc/kanop/sso.yml` to the environment file and
`- /etc/kanop/sso.yml:/etc/kanop/sso.yml:ro` under the `volumes` of the `kanop` service, then run
`docker compose --env-file /etc/kanop/kanop.env up -d`. With the archive, the path is the one on the host.

The file is read at startup: restart Kanop after a change. Each registration then shows its button on the
sign-in page.

### With environment variables only

Each property is also an environment variable: upper case, dots turned into `_`, dashes removed. An OIDC
provider with discovery needs four of them, plus one for the button label:

```properties
SPRING_SECURITY_OAUTH2_CLIENT_REGISTRATION_ENTRA_CLIENTID=11111111-2222-3333-4444-555555555555
SPRING_SECURITY_OAUTH2_CLIENT_REGISTRATION_ENTRA_CLIENTSECRET=...
SPRING_SECURITY_OAUTH2_CLIENT_REGISTRATION_ENTRA_SCOPE=openid,profile,email
SPRING_SECURITY_OAUTH2_CLIENT_PROVIDER_ENTRA_ISSUERURI=https://login.microsoftonline.com/<tenant-id>/v2.0
KANOP_AUTH_SSO_NAMES_ENTRA=Microsoft
```

With an `issuer-uri`, the authorization code flow and the redirect address below are the defaults. A SAML2
registration holds lists, such as its signing keys: write it in a file instead.

### Addresses to register at the provider

For users who open Kanop at `https://kanop.example.org` and the registration id `<id>`:

| Protocol | Setting at the identity provider | Value |
| --- | --- | --- |
| OIDC | Redirect URI | `https://kanop.example.org/login/oauth2/code/<id>` |
| SAML2 | Service provider entity id (client id) and metadata | `https://kanop.example.org/saml2/service-provider-metadata/<id>` |
| SAML2 | Assertion consumer service (POST binding) | `https://kanop.example.org/login/saml2/sso/<id>` |

Kanop builds these addresses from the request. Behind a reverse proxy, the proxy must send the
`X-Forwarded-Proto` and `X-Forwarded-Host` headers, see
[Deployment](/en/administration/deployment/#behind-a-reverse-proxy). Otherwise the redirect address starts
with `http://` and the provider refuses it.

## Microsoft Entra ID

Entra ID (formerly Azure AD, v2.0 endpoints) signs users in over OIDC. In the Microsoft Entra admin center:

1. **App registrations → New registration**. Name `Kanop`, supported account types **Accounts in this
   organizational directory only**. Redirect URI: platform **Web**,
   `https://kanop.example.org/login/oauth2/code/entra`.
2. On the **Overview** page, copy the **Application (client) ID** and the **Directory (tenant) ID**.
3. **Certificates & secrets → New client secret**. Copy its value at once and note its expiry date: replace it
   before then, or sign-ins stop.
4. **Token configuration → Add optional claim**, token type **ID**: `email` and `preferred_username`.

In `/etc/kanop/sso.yml`:

```yaml
spring:
  security:
    oauth2:
      client:
        registration:
          entra:
            client-id: ${KANOP_ENTRA_CLIENT_ID}
            client-secret: ${KANOP_ENTRA_CLIENT_SECRET}
            scope: openid,profile,email
        provider:
          entra:
            issuer-uri: https://login.microsoftonline.com/${KANOP_ENTRA_TENANT_ID}/v2.0

kanop:
  auth:
    sso:
      names:
        entra: Microsoft
```

What to expect with Entra ID:

- Use the tenant id, a GUID, not a domain name or `common`. Kanop checks that the discovery document gives the
  `issuer-uri` as its issuer, and Entra ID answers with the GUID. One registration serves one tenant.
- The Kanop username is the part of `preferred_username` before `@`: `alice@contoso.com` becomes `alice`, or
  `alice2` if `alice` is taken.
- Entra ID does not send `email_verified: true`, and Kanop keeps the `email` claim only with it. The account
  gets the address `<username>@sso.invalid`: the user changes it on their account page, or an administrator on
  the [Users](/en/administration/users/) page.
- Entra ID sends no picture, so accounts show their initials until a photo is uploaded.

## Keycloak

Any Keycloak realm works, over OIDC and SAML2. With the realm `acme` at `https://sso.example.org`, create the
clients in **Clients → Create client**.

OIDC client:

1. Client type OpenID Connect, client ID `kanop`.
2. Client authentication on, Standard flow only.
3. Valid redirect URIs: `https://kanop.example.org/login/oauth2/code/keycloak`.
4. Copy the secret from the Credentials tab.

SAML2 client:

1. Client type SAML, client ID `https://kanop.example.org/saml2/service-provider-metadata/keycloak-saml`.
2. Valid redirect URIs and, under Advanced, Assertion Consumer Service POST Binding URL:
   `https://kanop.example.org/login/saml2/sso/keycloak-saml`.
3. Name ID format `persistent`, Force name ID format on, Sign assertions on.
4. In Client scopes, open the dedicated scope of the client and add four mappers By configuration, User
   Property: the properties `username`, `email`, `firstName` and `lastName`, each with the same SAML
   attribute name and the name format Basic. Kanop also reads `uid`, `mail`, `givenName`, `sn` and `surname`.

Keycloak asks for signed authentication requests, so the SAML2 registration needs a
[service provider key](#saml-service-provider-key). To have Keycloak check that signature, turn Client
signature required on in the Keys tab of the client and import the certificate there.

```yaml
spring:
  security:
    oauth2:
      client:
        registration:
          keycloak:
            client-id: kanop
            client-secret: ${KANOP_KEYCLOAK_CLIENT_SECRET}
            scope: openid,profile,email
        provider:
          keycloak:
            issuer-uri: https://sso.example.org/realms/acme
    saml2:
      relyingparty:
        registration:
          keycloak-saml:
            entity-id: "{baseUrl}/saml2/service-provider-metadata/{registrationId}"
            signing:
              credentials:
                - private-key-location: file:/run/kanop/saml/sp.key
                  certificate-location: file:/run/kanop/saml/sp.crt
            assertingparty:
              metadata-uri: https://sso.example.org/realms/acme/protocol/saml/descriptor

kanop:
  auth:
    sso:
      names:
        keycloak: Acme (OIDC)
        keycloak-saml: Acme (SAML)
```

Write `{baseUrl}` and `{registrationId}` as they are: Kanop fills them in for each request.

The SAML2 answer comes back as a form that the browser posts to Kanop. When Keycloak runs on another site than
Kanop, that is another registrable domain such as `example.net` for Kanop at `example.org`, the browser
leaves the session cookie out of that post and the sign-in fails. Set
`SERVER_SERVLET_SESSION_COOKIE_SAMESITE=none` then. OIDC is not affected.

## Make an administrator

Single sign-on gives no administrator right: every account it creates is a plain user. Your administrator is
the bootstrap account, which then signs in through your provider:

1. Start Kanop with `KANOP_ADMIN_USERNAME`, `KANOP_ADMIN_PASSWORD` and `KANOP_ADMIN_EMAIL`, see
   [Configuration](/en/administration/configuration/). Kanop creates the account only while it has no
   administrator, and only if no account has that username yet: pick a name your provider does not produce,
   such as `kanop-admin`.
2. Sign in with that username and password, and link your identity at the provider under
   [Linked accounts](/en/user-guide/account/#linked-accounts) in **Settings → Security**.
3. From then on, the provider's button signs you in as the administrator. Keep the password safe: it still
   works when the provider is down.

Once a colleague has signed in through the provider, give their account the right from
[Users](/en/administration/users/#administrators). Keep the bootstrap account as a second administrator for
the days the provider is down.

## Profile picture

A user without a photo gets the picture named by the OIDC claim `KANOP_SSO_OIDC_PICTURE_CLAIM` (default
`picture`) or the SAML attribute `KANOP_SSO_SAML_PICTURE_ATTRIBUTE`. Kanop downloads it in the background
after the sign-in, and again only when the address changes. A photo the user uploaded always wins.

The address comes from the identity provider, so Kanop downloads it only over https on port 443, from a host
on the public internet, with at most 3 redirects and 5 seconds for the whole download. The picture must be a
PNG or JPEG of 2 MB at most. A picture on your own network is never downloaded.

A picture refused for good, because of its address, a 4xx answer or a file that is not an image, is not tried
again until the claim changes. A timeout or a server error is tried again at the next sign-in.

## SAML service provider key

Kanop signs its SAML requests with a service provider key pair when the identity provider asks for it, as
Keycloak does. Generate the pair outside the repository:

```bash
openssl req -x509 -newkey rsa:2048 -nodes -days 365 -subj "/CN=kanop-sp" \
  -keyout ~/kanop-sp.key -out ~/kanop-sp.crt
```

Name the two files in `signing.credentials` of the registration, as `file:` addresses (see the
[Keycloak example](#keycloak)). Make them readable by the Kanop user only, uid 10001 in the image, and mount
them read-only next to the configuration file. If a provider asks for signed requests and the registration has
no key, Kanop does not start.

## Try it with the Keycloak test setup

For development, a clone of the [repository](https://github.com/hagnox/kanop) has a Keycloak setup: the realm
`kanop`, the OIDC client `kanop`, a SAML client for `keycloak-saml` and the users `sso.alice` and `sso.bob`.
Its registrations are in `docker/keycloak/sso-test.yml`, outside the application:

```bash
export KC_BOOTSTRAP_ADMIN_USERNAME=admin
export KC_BOOTSTRAP_ADMIN_PASSWORD=change-me
export KANOP_OIDC_CLIENT_SECRET=change-me
export KANOP_KC_USER_PASSWORD=change-me
docker compose -f docker/compose.sso.yml up -d
```

Keycloak then answers on http://localhost:8090. From the repository root, after a build of the repository
(`mvn clean install -DskipTests`), start Kanop with that file and let
the test users get an account at their first sign-in. It uses the development database of `docker/compose.yml`
(started with the same `KANOP_DB_PASSWORD`) and a signing key generated at startup, which is fine for a test:

```bash
export KANOP_DB_PASSWORD=change-me
export KANOP_JWT_ALLOW_GENERATED_KEY=true
export SPRING_CONFIG_IMPORT=file:$PWD/docker/keycloak/sso-test.yml
export KANOP_SAML_SP_KEY=file:$HOME/kanop-sp.key
export KANOP_SAML_SP_CERT=file:$HOME/kanop-sp.crt
export KANOP_SSO_AUTO_PROVISION=true
backend/mvnw -f backend/pom.xml spring-boot:run
```

The Keycloak clients send users back to `http://localhost:8080`, so open Kanop at that address. Keep this realm
and its file for tests: its users and secrets are not meant for production.
