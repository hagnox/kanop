Feature: OAuth consent page of the application

  The authorization endpoint sends the user to the application's consent page (/consent) with the client, the
  requested scopes and the state. The page reads what to show from the API and posts the answer to the
  authorization endpoint with XMLHttpRequest, which answers with the client's redirect URI as JSON. Consents
  are kept in memory across scenarios: each scenario uses users of its own.

  Scenario: The consent page lists the client and the scopes to approve, without openid or scopes the client may not ask for
    Given the user "consent.reader" exists
    And the client is logged in as "consent.reader"
    When the client calls GET "/api/v1/oauth/consent?client_id=kanop-mcp&scope=openid profile kanop.mcp kanop.api"
    Then the response status is 200
    And the response field "$" has exactly the keys "clientId,clientName,scopes,approvedScopes"
    And the response field "$.clientId" is "kanop-mcp"
    And the response field "$.clientName" is "kanop-mcp"
    And the response field "$.scopes" has 2 items
    And the response field "$.scopes[0]" is "profile"
    And the response field "$.scopes[1]" is "kanop.mcp"
    And the response field "$.approvedScopes" has 0 items

  Scenario: Scopes approved before are listed apart
    Given the user "consent.again" exists
    And the client "kanop-mcp" obtains tokens for the user "consent.again" with scope "openid kanop.mcp"
    And the client is logged in as "consent.again"
    When the client calls GET "/api/v1/oauth/consent?client_id=kanop-mcp&scope=openid profile kanop.mcp"
    Then the response status is 200
    And the response field "$.scopes" has 1 items
    And the response field "$.scopes[0]" is "profile"
    And the response field "$.approvedScopes" has 1 items
    And the response field "$.approvedScopes[0]" is "kanop.mcp"

  Scenario: Only a signed-in user reads the consent details, and an unknown client is not found
    Given the user "consent.unknown" exists
    When the client calls GET "/api/v1/oauth/consent?client_id=kanop-mcp&scope=kanop.mcp"
    Then the response status is 401
    Given the client is logged in as "consent.unknown"
    When the client calls GET "/api/v1/oauth/consent?client_id=evil-client&scope=kanop.mcp"
    Then the response status is 404
    And the response field "$.code" is "NOT_FOUND"
    When the client calls GET "/api/v1/oauth/consent?scope=kanop.mcp"
    Then the response status is 404

  Scenario: Approving in JSON sends the browser to the client with a code
    Given the user "consent.approver" exists
    When the user "consent.approver" approves in JSON the consent asked by the client "kanop-mcp" for the scope "openid kanop.mcp"
    Then the JSON answer sends the browser to the client with a code and the state "client-state"

  Scenario: Cancelling in JSON sends the browser to the client with access_denied
    Given the user "consent.canceller" exists
    When the user "consent.canceller" cancels in JSON the consent asked by the client "kanop-mcp" for the scope "openid kanop.mcp"
    Then the JSON answer sends the browser to the client with the error "access_denied" and the state "client-state"

  Scenario: A consent posted as a form is still answered with a redirect
    Given the user "consent.form" exists
    And the client "kanop-mcp" obtains tokens for the user "consent.form" with scope "openid kanop.mcp"
    Then the claim "username" of the OAuth access token is "consent.form"
