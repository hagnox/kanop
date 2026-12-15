Feature: OIDC single sign-on resolution

  Scenario: An OIDC login for a linked identity resolves to the linked user
    Given the user "alice" exists
    And the user "alice" has the SSO identity "sub-alice" from the provider "oidc-test"
    When an OIDC login completes for subject "sub-alice" with username "someone-else" and email "other@example.org"
    Then the login resolves to the user "alice"
    And the principal is a regular Kanop principal without password
    And the user "alice" has 1 linked identities

  Scenario: An unknown identity is provisioned as an external-only account
    When an OIDC login completes for subject "sub-new" with username "New.Person" and email "New@Example.org"
    Then the login resolves to the user "new.person"
    And the user "new.person" has the email "new@example.org"
    And the user "new.person" has no password and is not an administrator
    And the user "new.person" has 1 linked identities

  Scenario: An unverified OIDC email is not stored
    When an OIDC login completes for subject "sub-unverified" with username "unverified" and the unverified email "boss@example.org"
    Then the login resolves to the user "unverified"
    And the user "unverified" has the email "unverified@sso.invalid"

  Scenario: A provisioned username gets a numeric suffix when it is taken
    Given the user "taken" exists
    When an OIDC login completes for subject "sub-taken" with username "taken" and email "taken-sso@example.org"
    Then the login resolves to the user "taken2"
    When an OIDC login completes for subject "sub-taken-again" with username "taken" and email "taken-sso2@example.org"
    Then the login resolves to the user "taken3"

  Scenario: Two first logins of one identity at the same moment both sign in the same new account
    When two OIDC logins complete at the same moment for the subjects "sub-race,sub-race" with username "Race.Person" and email "race@example.org"
    Then the simultaneous logins resolve to the users "race.person,race.person"
    And the user "race.person" has 1 linked identities
    And 1 account has a username starting with "race.person"

  Scenario: Two new identities with the same username at the same moment get two accounts
    When two OIDC logins complete at the same moment for the subjects "sub-twin-a,sub-twin-b" with username "twin" and email "twin@example.org"
    Then the simultaneous logins resolve to the users "twin,twin2"
    And the user "twin" has 1 linked identities
    And the user "twin2" has 1 linked identities

  Scenario: Two links of one identity at the same moment both succeed
    Given the user "alice" exists
    When the user "alice" links the OIDC subject "sub-twice" twice at the same moment
    Then the simultaneous logins resolve to the users "alice,alice"
    And the user "alice" has 1 linked identities

  Scenario: An identity is never linked by email
    Given the user "alice" exists
    When an OIDC login completes for subject "sub-impostor" with username "impostor" and email "alice@example.org"
    Then the login resolves to the user "impostor"
    And the user "alice" has 0 linked identities
    And the user "impostor" has the email "impostor@sso.invalid"

  Scenario: A disabled user is refused
    Given the user "alice" exists
    And the user "alice" has the SSO identity "sub-alice" from the provider "oidc-test"
    And the user "alice" is disabled
    When an OIDC login completes for subject "sub-alice" with username "alice" and email "alice@example.org"
    Then the login is refused with the reason "ACCOUNT_DISABLED"

  Scenario: An unknown identity is refused when auto-provisioning is off
    Given auto-provisioning of SSO accounts is disabled
    When an OIDC login completes for subject "sub-new" with username "newbie" and email "newbie@example.org"
    Then the login is refused with the reason "NOT_LINKED"

  Scenario: A linked identity still works when auto-provisioning is off
    Given auto-provisioning of SSO accounts is disabled
    And the user "alice" exists
    And the user "alice" has the SSO identity "sub-alice" from the provider "oidc-test"
    When an OIDC login completes for subject "sub-alice" with username "alice" and email "alice@example.org"
    Then the login resolves to the user "alice"

  Scenario: The authorization request redirects to the identity provider
    When the client calls GET "/oauth2/authorization/oidc-test"
    Then the response status is 302
