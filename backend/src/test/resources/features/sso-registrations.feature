Feature: Single sign-on providers configured outside the jar

  An administrator declares the OIDC and SAML2 providers in an external file imported with
  SPRING_CONFIG_IMPORT, or in environment variables. The jar itself declares none, in any profile.
  Each scenario starts Kanop's shipped configuration with these settings only.

  Scenario: The jar declares no identity provider, also with the former sso profile
    Given the environment variables
      | SPRING_PROFILES_INCLUDE | prod                      |
      | SPRING_PROFILES_ACTIVE  | sso                       |
      | KANOP_PUBLIC_URL        | https://kanop.example.org |
    When Kanop starts with this configuration
    Then the login page offers no single sign-on provider

  Scenario: An administrator adds a Keycloak OIDC provider in an external file
    Given the identity provider publishes the OpenID configuration of the issuer "{idp}/realms/acme" with the authorization endpoint "{idp}/realms/acme/protocol/openid-connect/auth"
    And the external configuration file "sso.yml" holds
      """
      spring:
        security:
          oauth2:
            client:
              registration:
                keycloak:
                  client-id: kanop
                  client-secret: ${KANOP_KEYCLOAK_CLIENT_SECRET}
                  authorization-grant-type: authorization_code
                  redirect-uri: "{baseUrl}/login/oauth2/code/{registrationId}"
                  scope: openid,profile,email
              provider:
                keycloak:
                  issuer-uri: {idp}/realms/acme
      kanop:
        auth:
          sso:
            names:
              keycloak: Acme Keycloak
      """
    And the environment variables
      | SPRING_PROFILES_INCLUDE      | prod                      |
      | KANOP_PUBLIC_URL             | https://kanop.example.org |
      | SPRING_CONFIG_IMPORT         | file:{config}/sso.yml     |
      | KANOP_KEYCLOAK_CLIENT_SECRET | test-only-not-a-secret    |
    When Kanop starts with this configuration
    Then the login page offers the providers
      | protocol | id       | name          | loginUrl                       |
      | OIDC     | keycloak | Acme Keycloak | /oauth2/authorization/keycloak |
    And the OIDC provider "keycloak" uses the client id "kanop" and the client secret "test-only-not-a-secret"
    And signing in with "keycloak" on "https://kanop.example.org" goes to "{idp}/realms/acme/protocol/openid-connect/auth" with the redirect URI "https://kanop.example.org/login/oauth2/code/keycloak"

  Scenario: An administrator adds a Microsoft Entra ID provider with environment variables only
    Given the identity provider publishes the OpenID configuration of the issuer "{idp}/7f3c1d2e-0000-4000-8000-00000000c0de/v2.0" with the authorization endpoint "{idp}/7f3c1d2e-0000-4000-8000-00000000c0de/oauth2/v2.0/authorize"
    And the environment variables
      | SPRING_PROFILES_INCLUDE                                       | prod                                                 |
      | KANOP_PUBLIC_URL                                              | https://kanop.example.org                            |
      | SPRING_SECURITY_OAUTH2_CLIENT_REGISTRATION_ENTRA_CLIENTID     | 11111111-2222-3333-4444-555555555555                 |
      | SPRING_SECURITY_OAUTH2_CLIENT_REGISTRATION_ENTRA_CLIENTSECRET | test-only-not-a-secret                               |
      | SPRING_SECURITY_OAUTH2_CLIENT_REGISTRATION_ENTRA_SCOPE        | openid,profile,email                                 |
      | SPRING_SECURITY_OAUTH2_CLIENT_PROVIDER_ENTRA_ISSUERURI        | {idp}/7f3c1d2e-0000-4000-8000-00000000c0de/v2.0      |
      | KANOP_AUTH_SSO_NAMES_ENTRA                                    | Microsoft                                            |
    When Kanop starts with this configuration
    Then the login page offers the providers
      | protocol | id    | name      | loginUrl                    |
      | OIDC     | entra | Microsoft | /oauth2/authorization/entra |
    And the OIDC provider "entra" uses the client id "11111111-2222-3333-4444-555555555555" and the client secret "test-only-not-a-secret"
    And signing in with "entra" on "https://kanop.example.org" goes to "{idp}/7f3c1d2e-0000-4000-8000-00000000c0de/oauth2/v2.0/authorize" with the redirect URI "https://kanop.example.org/login/oauth2/code/entra"

  Scenario: An administrator adds a SAML2 provider in an external file, from the metadata of the identity provider
    Given the external configuration file "idp-metadata.xml" holds the SAML2 metadata of the identity provider "https://idp.example.test/saml"
    And the external configuration file "sso.yml" holds
      """
      spring:
        security:
          saml2:
            relyingparty:
              registration:
                corp:
                  entity-id: "{baseUrl}/saml2/service-provider-metadata/{registrationId}"
                  assertingparty:
                    metadata-uri: file:{config}/idp-metadata.xml
      kanop:
        auth:
          sso:
            names:
              corp: Corporate sign-in
      """
    And the environment variables
      | SPRING_PROFILES_INCLUDE | prod                      |
      | KANOP_PUBLIC_URL        | https://kanop.example.org |
      | SPRING_CONFIG_IMPORT    | file:{config}/sso.yml     |
    When Kanop starts with this configuration
    Then the login page offers the providers
      | protocol | id   | name              | loginUrl                 |
      | SAML2    | corp | Corporate sign-in | /saml2/authenticate/corp |
    And the SAML2 provider "corp" seen on "https://kanop.example.org" has the entity id "https://kanop.example.org/saml2/service-provider-metadata/corp" and the assertion consumer service "https://kanop.example.org/login/saml2/sso/corp"
    And the SAML2 provider "corp" trusts the identity provider "https://idp.example.test/saml" signing with the test certificate

  Scenario: A secret left unset in the external file stops the start and names the variable
    Given the identity provider publishes the OpenID configuration of the issuer "{idp}/realms/acme" with the authorization endpoint "{idp}/realms/acme/protocol/openid-connect/auth"
    And the external configuration file "sso.yml" holds
      """
      spring:
        security:
          oauth2:
            client:
              registration:
                keycloak:
                  client-id: kanop
                  client-secret: ${KANOP_KEYCLOAK_CLIENT_SECRET}
              provider:
                keycloak:
                  issuer-uri: {idp}/realms/acme
      """
    And the environment variables
      | SPRING_PROFILES_INCLUDE | prod                      |
      | KANOP_PUBLIC_URL        | https://kanop.example.org |
      | SPRING_CONFIG_IMPORT    | file:{config}/sso.yml     |
    When Kanop starts with this configuration
    Then Kanop refuses to start, naming "KANOP_KEYCLOAK_CLIENT_SECRET"
