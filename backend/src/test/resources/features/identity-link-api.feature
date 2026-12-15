Feature: Identity link API

  Scenario: The configured providers are listed publicly
    When the client calls GET "/api/v1/auth/config"
    Then the response status is 200
    And the response field "$.oidcProviders[0].id" is "oidc-test"
    And the response field "$.oidcProviders[0].name" is "Test OIDC"
    And the response field "$.oidcProviders[0].loginUrl" is "/oauth2/authorization/oidc-test"
    And the response field "$.saml2Providers[0].id" is "saml-test"
    And the response field "$.saml2Providers[0].name" is "saml-test"
    And the response field "$.saml2Providers[0].loginUrl" is "/saml2/authenticate/saml-test"

  Scenario: Anonymous callers cannot manage identities
    When the client calls GET "/api/v1/me/identities"
    Then the response status is 401

  Scenario: Starting a link returns the provider login URL
    Given the user "alice" exists
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/me/identities/link/oidc-test"
    Then the response status is 200
    And the response field "$.loginUrl" is "/oauth2/authorization/oidc-test"

  Scenario: Starting a link for an unknown provider fails
    Given the user "alice" exists
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/me/identities/link/nope"
    Then the response status is 404
    And the response field "$.code" is "PROVIDER_NOT_FOUND"

  Scenario: A completed SSO login with a link intent attaches the identity to the current user
    Given the user "alice" exists
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/me/identities/link/oidc-test"
    And an OIDC login completes in the client session for subject "sub-alice" with username "alice-sso" and email "alice-sso@example.org"
    Then the login resolves to the user "alice"
    And an SSO login event was published for the user "alice"
    When the client calls GET "/api/v1/me/identities"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].provider" is "oidc-test"
    And the response field "$[0].subjectHint" is "sub-...lice"
    And the response field "$[0].linkedAt" is not null

  Scenario: A personal access token cannot start an identity link
    Given the user "alice" exists
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop", "scopes": ["kanop.api"]}
      """
    And the client uses the token of the last response as bearer
    And the client does not send the CSRF token
    And the client calls POST "/api/v1/me/identities/link/oidc-test"
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"
    And no session was opened for the client
    When an OIDC login completes in the client session for subject "sub-mallory" with username "mallory" and email "mallory@example.org"
    Then the user "alice" has 0 linked identities

  Scenario: An OAuth access token granted for the API cannot start an identity link
    Given the user "alice" exists
    And the client "kanop-api-test" obtains tokens for the user "alice" with scope "openid kanop.api"
    And the client uses the OAuth access token as bearer
    And the client does not send the CSRF token
    When the client calls POST "/api/v1/me/identities/link/oidc-test"
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"
    And no session was opened for the client

  Scenario: A bearer token cannot unlink an identity
    Given the user "alice" exists
    And the user "alice" has the SSO identity "sub-alice" from the provider "oidc-test"
    And the client has a bearer token for the user "alice"
    When the client calls DELETE "/api/v1/me/identities/1"
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"
    And the user "alice" has 1 linked identities

  Scenario: A link started by a user is not completed after another user signed in to the same session
    Given the user "alice" exists
    And the user "bob" exists
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/me/identities/link/oidc-test"
    And the client logs in as "bob" with password "correct-horse-battery"
    And an OIDC login completes in the client session for subject "sub-bob" with username "bob-sso" and email "bob-sso@example.org"
    Then the login is refused with the reason "INVALID"
    And the user "alice" has 0 linked identities
    And the user "bob" has 0 linked identities

  Scenario: A link intent in a session without a signed-in user links nothing
    Given the user "alice" exists
    And the client session holds a link intent of the user "alice" for the provider "oidc-test" and no signed-in user
    When an OIDC login completes in the client session for subject "sub-mallory" with username "mallory" and email "mallory@example.org"
    Then the login is refused with the reason "INVALID"
    And the user "alice" has 0 linked identities

  Scenario: Linking an identity that belongs to another user is refused
    Given the user "alice" exists
    And the user "bob" exists
    And the user "bob" has the SSO identity "sub-bob" from the provider "oidc-test"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/me/identities/link/oidc-test"
    And an OIDC login completes in the client session for subject "sub-bob" with username "bob" and email "bob@example.org"
    Then the login is refused with the reason "ALREADY_LINKED"
    And the user "alice" has 0 linked identities

  Scenario: Linking directly an identity that belongs to another user conflicts
    Given the user "alice" exists
    And the user "bob" exists
    And the user "bob" has the SSO identity "sub-bob" from the provider "oidc-test"
    When the user "alice" links the OIDC subject "sub-bob" directly
    Then the link fails with status 409 and code "IDENTITY_ALREADY_LINKED"

  Scenario: A link intent is only valid for the provider it was started for
    Given the user "alice" exists
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/me/identities/link/saml-test"
    And an OIDC login completes in the client session for subject "sub-alice" with username "alice" and email "a@example.org"
    Then the login is refused with the reason "INVALID"
    And the user "alice" has 0 linked identities

  Scenario: An identity can be unlinked when the user has a password
    Given the user "alice" exists
    And the user "alice" has the SSO identity "sub-alice" from the provider "oidc-test"
    And the client is logged in as "alice"
    When the client calls DELETE "/api/v1/me/identities/1"
    Then the response status is 204
    And the user "alice" has 0 linked identities

  Scenario: The last login method cannot be removed
    Given the user "carol" exists
    And the user "carol" has no password
    And the user "carol" has the SSO identity "sub-carol" from the provider "oidc-test"
    And the client is logged in as "carol"
    When the client calls DELETE "/api/v1/me/identities/1"
    Then the response status is 409
    And the response field "$.code" is "LAST_LOGIN_METHOD"
    And the user "carol" has 1 linked identities

  Scenario: Another identity keeps the account reachable
    Given the user "carol" exists
    And the user "carol" has no password
    And the user "carol" has the SSO identity "sub-carol" from the provider "oidc-test"
    And the user "carol" has the SSO identity "nameid-carol" from the provider "saml-test"
    And the client is logged in as "carol"
    When the client calls DELETE "/api/v1/me/identities/1"
    Then the response status is 204

  Scenario: An identity of another user cannot be unlinked
    Given the user "alice" exists
    And the user "bob" exists
    And the user "bob" has the SSO identity "sub-bob" from the provider "oidc-test"
    And the client is logged in as "alice"
    When the client calls DELETE "/api/v1/me/identities/1"
    Then the response status is 404
    And the response field "$.code" is "IDENTITY_NOT_FOUND"
