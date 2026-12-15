---
title: Authentification unique
description: Configurer des fournisseurs d'identité OIDC et SAML2 à côté des comptes locaux.
---

Les comptes locaux, OIDC et SAML2 fonctionnent ensemble et mènent aux mêmes utilisateurs Kanop. Kanop lie une
identité externe à un compte par son émetteur et son sujet, jamais par l'e-mail seul. Chaque utilisateur lie
ou délie lui-même ses identités dans **Paramètres → Sécurité**, depuis le navigateur, voir
[Votre compte](/fr/user-guide/account/#comptes-liés). Une liaison ne peut pas démarrer avec un jeton d'API, et
l'identité n'est liée qu'à l'utilisateur qui a lancé la liaison dans cette session de navigateur.

Par défaut, seule une identité déjà liée à un compte peut se connecter. Avec `KANOP_SSO_AUTO_PROVISION=true`,
la première connexion d'une identité inconnue crée son compte Kanop. Activez ce réglage quand le fournisseur ne
connaît que des personnes qui doivent avoir un compte, comme l'annuaire de votre organisation.

:::caution
Laissez `KANOP_SSO_AUTO_PROVISION` désactivé pour un fournisseur où chacun peut s'inscrire : toute personne qui y
crée un compte obtiendrait un compte Kanop à sa première connexion, comme avec l'inscription libre.
:::

## Déclarer un fournisseur

L'archive et l'image de Kanop ne déclarent aucun fournisseur d'identité. Vous ajoutez le vôtre sans rien
reconstruire, avec les propriétés standard de Spring Security :
`spring.security.oauth2.client.registration.<id>` et `spring.security.oauth2.client.provider.<id>` pour OIDC,
`spring.security.saml2.relyingparty.registration.<id>` pour SAML2. `<id>` est un identifiant
d'enregistrement de votre choix, comme `entra` ou `keycloak`, qui apparaît dans les adresses plus bas.
Écrivez-le en minuscules, avec seulement des lettres et des chiffres si vous passez par des variables
d'environnement.

Chaque enregistrement a son propre bouton sur la page de connexion : plusieurs fournisseurs fonctionnent donc
côte à côte. `kanop.auth.sso.names.<id>` donne le libellé du bouton ; sans lui, le bouton affiche
l'identifiant.

### Dans un fichier de configuration

Écrivez les enregistrements dans un fichier YAML hors de l'image, par exemple `/etc/kanop/sso.yml`, et
indiquez-le à Kanop :

```bash
SPRING_CONFIG_IMPORT=file:/etc/kanop/sso.yml
```

Gardez les secrets hors du fichier avec des marqueurs `${VARIABLE}`, et donnez les variables dans le fichier
d'environnement du service. Si un identifiant ou un secret client contient encore un marqueur au démarrage
parce que sa variable manque, Kanop refuse de démarrer et nomme la variable. Avec Docker, montez le fichier en
lecture seule :

```bash
docker run -d --name kanop --restart unless-stopped --memory 2g -p 127.0.0.1:8080:8080 \
  --env-file /etc/kanop/kanop.env \
  -e SPRING_CONFIG_IMPORT=file:/etc/kanop/sso.yml \
  -v /etc/kanop/sso.yml:/etc/kanop/sso.yml:ro \
  -v /etc/kanop/kanop.p12:/run/kanop/kanop.p12:ro ghcr.io/hagnox/kanop:0.17.0
```

Avec le [fichier compose](/fr/administration/existing-postgresql/#docker-compose), ajoutez
`SPRING_CONFIG_IMPORT=file:/etc/kanop/sso.yml` au fichier d'environnement et
`- /etc/kanop/sso.yml:/etc/kanop/sso.yml:ro` sous les `volumes` du service `kanop`, puis lancez
`docker compose --env-file /etc/kanop/kanop.env up -d`. Avec l'archive, le chemin est celui de la machine.

Le fichier est lu au démarrage : redémarrez Kanop après une modification. Chaque déclaration affiche alors son
bouton sur la page de connexion.

### Avec des variables d'environnement seulement

Chaque propriété est aussi une variable d'environnement : en majuscules, les points remplacés par `_`, les
tirets supprimés. Un fournisseur OIDC avec découverte en demande quatre, plus une pour le libellé du bouton :

```properties
SPRING_SECURITY_OAUTH2_CLIENT_REGISTRATION_ENTRA_CLIENTID=11111111-2222-3333-4444-555555555555
SPRING_SECURITY_OAUTH2_CLIENT_REGISTRATION_ENTRA_CLIENTSECRET=...
SPRING_SECURITY_OAUTH2_CLIENT_REGISTRATION_ENTRA_SCOPE=openid,profile,email
SPRING_SECURITY_OAUTH2_CLIENT_PROVIDER_ENTRA_ISSUERURI=https://login.microsoftonline.com/<tenant-id>/v2.0
KANOP_AUTH_SSO_NAMES_ENTRA=Microsoft
```

Avec un `issuer-uri`, le flux du code d'autorisation et l'adresse de redirection ci-dessous sont les valeurs
par défaut. Un enregistrement SAML2 contient des listes, comme ses clés de signature : écrivez-le plutôt dans
un fichier.

### Adresses à déclarer chez le fournisseur

Pour des utilisateurs qui ouvrent Kanop à `https://kanop.example.org` et l'identifiant d'enregistrement
`<id>` :

| Protocole | Réglage chez le fournisseur d'identité | Valeur |
| --- | --- | --- |
| OIDC | URI de redirection | `https://kanop.example.org/login/oauth2/code/<id>` |
| SAML2 | Identifiant d'entité du fournisseur de service (client id) et métadonnées | `https://kanop.example.org/saml2/service-provider-metadata/<id>` |
| SAML2 | Service consommateur d'assertions (liaison POST) | `https://kanop.example.org/login/saml2/sso/<id>` |

Kanop construit ces adresses à partir de la requête. Derrière un reverse proxy, celui-ci doit envoyer les
en-têtes `X-Forwarded-Proto` et `X-Forwarded-Host`, voir
[Déploiement](/fr/administration/deployment/#derrière-un-reverse-proxy). Sinon l'adresse de redirection
commence par `http://` et le fournisseur la refuse.

## Microsoft Entra ID

Entra ID (anciennement Azure AD, points d'accès v2.0) connecte les utilisateurs par OIDC. Dans le centre
d'administration Microsoft Entra :

1. **App registrations → New registration**. Nom `Kanop`, types de comptes **Accounts in this organizational
   directory only**. Redirect URI : plateforme **Web**, `https://kanop.example.org/login/oauth2/code/entra`.
2. Sur la page **Overview**, copiez l'**Application (client) ID** et le **Directory (tenant) ID**.
3. **Certificates & secrets → New client secret**. Copiez sa valeur tout de suite et notez sa date d'expiration :
   remplacez-le avant, sinon les connexions s'arrêtent.
4. **Token configuration → Add optional claim**, type de jeton **ID** : `email` et `preferred_username`.

Dans `/etc/kanop/sso.yml` :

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

Ce qu'il faut savoir avec Entra ID :

- Utilisez l'identifiant du locataire, un GUID, et non un nom de domaine ni `common`. Kanop vérifie que le
  document de découverte donne l'`issuer-uri` comme émetteur, et Entra ID répond avec le GUID. Un
  enregistrement sert un seul locataire.
- L'identifiant Kanop est la partie de `preferred_username` avant `@` : `alice@contoso.com` devient `alice`,
  ou `alice2` si `alice` est pris.
- Entra ID n'envoie pas `email_verified: true`, et Kanop ne garde la claim `email` qu'avec lui. Le compte reçoit
  donc l'adresse `<identifiant>@sso.invalid` : l'utilisateur la change sur la page de son compte, ou un
  administrateur sur la page [Utilisateurs](/fr/administration/users/).
- Entra ID n'envoie pas de photo : les comptes affichent leurs initiales jusqu'à ce qu'une photo soit
  déposée.

## Keycloak

N'importe quel realm Keycloak convient, en OIDC comme en SAML2. Avec le realm `acme` sur
`https://sso.example.org`, créez les clients dans **Clients → Create client**.

Client OIDC :

1. Client type OpenID Connect, client ID `kanop`.
2. Client authentication activé, Standard flow seulement.
3. Valid redirect URIs : `https://kanop.example.org/login/oauth2/code/keycloak`.
4. Copiez le secret depuis l'onglet Credentials.

Client SAML2 :

1. Client type SAML, client ID `https://kanop.example.org/saml2/service-provider-metadata/keycloak-saml`.
2. Valid redirect URIs et, sous Advanced, Assertion Consumer Service POST Binding URL :
   `https://kanop.example.org/login/saml2/sso/keycloak-saml`.
3. Name ID format `persistent`, Force name ID format activé, Sign assertions activé.
4. Dans Client scopes, ouvrez le scope dédié du client et ajoutez quatre mappers By configuration, User
   Property : les propriétés `username`, `email`, `firstName` et `lastName`, chacune avec le même nom
   d'attribut SAML et le format de nom Basic. Kanop lit aussi `uid`, `mail`, `givenName`, `sn` et `surname`.

Keycloak demande des requêtes d'authentification signées : l'enregistrement SAML2 a donc besoin d'une
[clé de fournisseur de service](#clé-du-fournisseur-de-service-saml). Pour que Keycloak vérifie cette
signature, activez Client signature required dans l'onglet Keys du client et importez-y le certificat.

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

Écrivez `{baseUrl}` et `{registrationId}` tels quels : Kanop les remplit à chaque requête.

La réponse SAML2 revient sous forme d'un formulaire que le navigateur envoie à Kanop. Quand Keycloak tourne sur
un autre site que Kanop, c'est-à-dire un autre domaine enregistrable comme `example.net` pour Kanop sur
`example.org`, le navigateur n'envoie pas le cookie de session avec ce formulaire et la connexion échoue.
Réglez alors `SERVER_SERVLET_SESSION_COOKIE_SAMESITE=none`. OIDC n'est pas concerné.

## Désigner un administrateur

L'authentification unique ne donne aucun droit d'administration : chaque compte qu'elle crée est un simple
utilisateur. Votre administrateur est le compte d'amorçage, qui se connecte ensuite par votre fournisseur :

1. Démarrez Kanop avec `KANOP_ADMIN_USERNAME`, `KANOP_ADMIN_PASSWORD` et `KANOP_ADMIN_EMAIL`, voir
   [Configuration](/fr/administration/configuration/). Kanop ne crée ce compte que tant qu'il n'a aucun
   administrateur, et seulement si aucun compte ne porte déjà cet identifiant : choisissez un nom que votre
   fournisseur ne produit pas, comme `kanop-admin`.
2. Connectez-vous avec cet identifiant et ce mot de passe, et liez votre identité chez le fournisseur sous
   [Comptes liés](/fr/user-guide/account/#comptes-liés) dans **Paramètres → Sécurité**.
3. Désormais, le bouton du fournisseur vous connecte en administrateur. Gardez le mot de passe en lieu sûr : il
   fonctionne encore quand le fournisseur est indisponible.

Dès qu'un collègue s'est connecté par le fournisseur, donnez le droit à son compte depuis
[Utilisateurs](/fr/administration/users/#administrateurs). Gardez le compte d'amorçage comme second
administrateur pour les jours où le fournisseur est indisponible.

## Photo de profil

Un utilisateur sans photo reçoit l'image désignée par la claim OIDC `KANOP_SSO_OIDC_PICTURE_CLAIM` (par défaut
`picture`) ou par l'attribut SAML `KANOP_SSO_SAML_PICTURE_ATTRIBUTE`. Kanop la télécharge en arrière-plan après
la connexion, puis seulement quand l'adresse change. Une photo déposée par l'utilisateur l'emporte toujours.

L'adresse vient du fournisseur d'identité : Kanop ne télécharge donc l'image qu'en https sur le port 443, depuis
un hôte d'internet, avec 3 redirections au plus et 5 secondes pour tout le téléchargement. L'image doit être un
PNG ou un JPEG de 2 Mo au plus. Une image hébergée sur votre propre réseau n'est jamais téléchargée.

Une image refusée pour de bon, à cause de son adresse, d'une réponse 4xx ou d'un fichier qui n'est pas une
image, n'est pas retentée avant que la claim change. Un délai dépassé ou une erreur du serveur est retenté à la
connexion suivante.

## Clé du fournisseur de service SAML

Kanop signe ses requêtes SAML avec une paire de clés de fournisseur de service quand le fournisseur d'identité
le demande, comme Keycloak. Générez la paire hors du dépôt :

```bash
openssl req -x509 -newkey rsa:2048 -nodes -days 365 -subj "/CN=kanop-sp" \
  -keyout ~/kanop-sp.key -out ~/kanop-sp.crt
```

Indiquez les deux fichiers dans `signing.credentials` de l'enregistrement, sous forme d'adresses `file:` (voir
l'[exemple Keycloak](#keycloak)). Rendez-les lisibles par le seul utilisateur de Kanop, uid 10001 dans
l'image, et montez-les en lecture seule à côté du fichier de configuration. Si un fournisseur demande des
requêtes signées et que l'enregistrement n'a pas de clé, Kanop ne démarre pas.

## Essayer avec le Keycloak de test

Pour le développement, un clone du [dépôt](https://github.com/hagnox/kanop) contient un Keycloak configuré : le realm `kanop`, le client OIDC `kanop`, un client SAML pour `keycloak-saml` et les utilisateurs
`sso.alice` et `sso.bob`. Ses enregistrements sont dans `docker/keycloak/sso-test.yml`, hors de l'application :

```bash
export KC_BOOTSTRAP_ADMIN_USERNAME=admin
export KC_BOOTSTRAP_ADMIN_PASSWORD=change-me
export KANOP_OIDC_CLIENT_SECRET=change-me
export KANOP_KC_USER_PASSWORD=change-me
docker compose -f docker/compose.sso.yml up -d
```

Keycloak répond alors sur http://localhost:8090. Depuis la racine du dépôt, après une construction du dépôt
(`mvn clean install -DskipTests`), démarrez Kanop avec ce fichier et
laissez les utilisateurs de test obtenir un compte à leur première connexion. Kanop utilise alors la base de
développement de `docker/compose.yml` (démarrée avec le même `KANOP_DB_PASSWORD`) et une clé de signature
générée au démarrage, ce qui suffit pour un test :

```bash
export KANOP_DB_PASSWORD=change-me
export KANOP_JWT_ALLOW_GENERATED_KEY=true
export SPRING_CONFIG_IMPORT=file:$PWD/docker/keycloak/sso-test.yml
export KANOP_SAML_SP_KEY=file:$HOME/kanop-sp.key
export KANOP_SAML_SP_CERT=file:$HOME/kanop-sp.crt
export KANOP_SSO_AUTO_PROVISION=true
backend/mvnw -f backend/pom.xml spring-boot:run
```

Les clients Keycloak renvoient les utilisateurs vers `http://localhost:8080` : ouvrez Kanop à cette adresse.
Réservez ce realm et son fichier aux tests : ses utilisateurs et ses secrets ne sont pas faits pour la
production.
