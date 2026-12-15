Feature: Bearer tokens and authorization server

  Scenario: A bearer token for an existing user reaches the API
    Given the user "alice" exists
    And the client has a bearer token for the user "alice"
    And the client does not send the CSRF token
    When the client calls GET "/api/v1/me"
    Then the response status is 200
    And the response field "$.username" is "alice"

  Scenario: A bearer request without session skips the CSRF check
    Given the user "alice" exists
    And the client has a bearer token for the user "alice"
    And the client does not send the CSRF token
    When the client calls PUT "/api/v1/me" with body
      """
      {"email": "alice@example.org", "firstName": "Alice", "lastName": "Wonder"}
      """
    Then the response status is 200

  Scenario: A bearer call opens no session
    Given the user "alice" exists
    And the client has a bearer token for the user "alice"
    And the client does not send the CSRF token
    When the client calls GET "/api/v1/me"
    Then the response status is 200
    And no session was opened for the client

  Scenario: A bearer token for a disabled user is rejected
    Given the user "alice" exists
    And the client has a bearer token for the user "alice"
    And the user "alice" is disabled
    When the client calls GET "/api/v1/me"
    Then the response status is 401

  Scenario: A malformed bearer token is rejected
    Given the client sends the header "Authorization" with value "Bearer not-a-token"
    When the client calls GET "/api/v1/me"
    Then the response status is 401

  Scenario: The JWK set is public
    When the client calls GET "/oauth2/jwks"
    Then the response status is 200
    And the response field "$.keys" has 1 items

  Scenario: The OpenID configuration is public and names the public URL whatever the request host
    When the client calls GET "/.well-known/openid-configuration"
    Then the response status is 200
    And the response field "$.issuer" is "http://localhost:8080"
    And the response field "$.jwks_uri" is "http://localhost:8080/oauth2/jwks"

  Scenario: An anonymous authorization request is redirected to the login page
    Given the client sends the header "Accept" with value "text/html"
    When the client calls GET "/oauth2/authorize?response_type=code&client_id=kanop-mcp&scope=openid&redirect_uri=http://127.0.0.1:6274/oauth/callback&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&code_challenge_method=S256"
    Then the response redirects to a URL ending with "/login"

  Scenario: The token endpoint rejects an unauthenticated client
    Given the client sends the header "Accept" with value "application/json"
    When the client calls POST "/oauth2/token"
    Then the response status is 401

  Scenario: The authorization server signs its tokens as the public URL
    Given the user "alice" exists
    When the client "kanop-mcp" obtains tokens for the user "alice" with scope "openid kanop.mcp"
    Then the claim "iss" of the OAuth access token is "http://localhost:8080"
    And the claim "aud" of the OAuth access token is "http://localhost:8080/mcp"
    And the claim "iss" of the OAuth ID token is "http://localhost:8080"
    And the claim "aud" of the OAuth ID token is "kanop-mcp"

  Scenario: An access token granted for openid only does not reach the REST API
    Given the user "alice" exists
    And the client "kanop-mcp" obtains tokens for the user "alice" with scope "openid"
    And the claim "aud" of the OAuth access token is "kanop-mcp"
    And the claim "scope" of the OAuth access token is "openid"
    When the client uses the OAuth access token as bearer
    And the client calls GET "/api/v1/me"
    Then the response status is 401

  Scenario: An administrator's access token granted for openid only does not reach the administration API
    Given the administrator "root" exists
    And the client "kanop-mcp" obtains tokens for the user "root" with scope "openid"
    And the client uses the OAuth access token as bearer
    When the client calls GET "/api/v1/admin/users"
    Then the response status is 401

  Scenario: An ID token is not accepted as a bearer token
    Given the administrator "root" exists
    And the client "kanop-mcp" obtains tokens for the user "root" with scope "openid kanop.mcp"
    And the client uses the OAuth ID token as bearer
    When the client calls GET "/api/v1/admin/users"
    Then the response status is 401
    When the client calls the MCP method "tools/list"
    Then the response status is 401

  Scenario: An access token granted for the MCP server reaches the MCP server and not the REST API
    Given the user "alice" exists
    And the client "kanop-mcp" obtains tokens for the user "alice" with scope "openid kanop.mcp"
    And the client uses the OAuth access token as bearer
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    When the client calls GET "/api/v1/me"
    Then the response status is 401

  Scenario: An access token granted for the API reaches the REST API and not the MCP server
    Given the administrator "root" exists
    And the client "kanop-api-test" obtains tokens for the user "root" with scope "openid kanop.api"
    And the claim "aud" of the OAuth access token is "http://localhost:8080/api"
    When the client uses the OAuth access token as bearer
    And the client calls GET "/api/v1/admin/users"
    Then the response status is 200
    When the client calls the MCP method "tools/list"
    Then the response status is 401

  Scenario: A token with the API scope but another audience is refused
    Given the user "alice" exists
    And the client has a bearer token for the user "alice" with audience "kanop-mcp" and scope "kanop.api"
    When the client calls GET "/api/v1/me"
    Then the response status is 401

  Scenario: A token signed with the Kanop key under another issuer is refused by the REST API
    Given the user "alice" exists
    And the client has a bearer token for the user "alice" issued by "https://other.example" with audience "http://localhost:8080/api" and scope "kanop.api"
    When the client calls GET "/api/v1/me"
    Then the response status is 401

  Scenario: A token signed with the Kanop key under another issuer is refused by the MCP server
    Given the user "alice" exists
    And the client has a bearer token for the user "alice" issued by "https://other.example" with audience "http://localhost:8080/mcp" and scope "kanop.mcp"
    When the client calls the MCP method "tools/list"
    Then the response status is 401
