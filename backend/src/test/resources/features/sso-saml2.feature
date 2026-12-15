Feature: SAML2 single sign-on resolution

  Scenario: A SAML login for a linked name id resolves to the linked user
    Given the user "alice" exists
    And the user "alice" has the SSO identity "nameid-alice" from the provider "saml-test"
    When a SAML login completes for name id "nameid-alice" with username "other" and email "other@example.org"
    Then the login resolves to the user "alice"
    And the principal is a regular Kanop principal without password

  Scenario: An unknown name id is provisioned from the attributes
    When a SAML login completes for name id "nameid-new" with username "Sam.Lee" and email "sam@example.org"
    Then the login resolves to the user "sam.lee"
    And the user "sam.lee" has the email "sam@example.org"
    And the user "sam.lee" has no password and is not an administrator

  Scenario: A provisioned username gets a numeric suffix when it is taken
    Given the user "sam" exists
    When a SAML login completes for name id "nameid-sam" with username "sam" and email "sam-sso@example.org"
    Then the login resolves to the user "sam2"

  Scenario: A SAML identity is never linked by email
    Given the user "alice" exists
    When a SAML login completes for name id "nameid-impostor" with username "impostor" and email "alice@example.org"
    Then the login resolves to the user "impostor"
    And the user "alice" has 0 linked identities

  Scenario: A disabled user is refused
    Given the user "alice" exists
    And the user "alice" has the SSO identity "nameid-alice" from the provider "saml-test"
    And the user "alice" is disabled
    When a SAML login completes for name id "nameid-alice" with username "alice" and email "alice@example.org"
    Then the login is refused with the reason "ACCOUNT_DISABLED"

  Scenario: An unknown name id is refused when auto-provisioning is off
    Given auto-provisioning of SSO accounts is disabled
    When a SAML login completes for name id "nameid-new" with username "newbie" and email "newbie@example.org"
    Then the login is refused with the reason "NOT_LINKED"

  Scenario: The authentication request redirects to the identity provider
    When the client calls GET "/saml2/authenticate/saml-test"
    Then the response status is 302

  Scenario: The service provider metadata is published
    When the client calls GET "/saml2/metadata/saml-test"
    Then the response status is 200
