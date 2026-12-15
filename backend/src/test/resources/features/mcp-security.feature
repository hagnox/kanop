@mcp
Feature: MCP server security

  Background:
    Given the user "alice" exists

  Scenario: A call without token is rejected with the resource metadata location
    When the client calls the MCP method "tools/list"
    Then the response status is 401
    And the response header "WWW-Authenticate" contains "Bearer"
    And the response header "WWW-Authenticate" contains "resource_metadata=\"http://localhost:8080/.well-known/oauth-protected-resource/mcp\""

  Scenario: A token issued for another audience is rejected
    Given the client has a bearer token for the user "alice"
    When the client calls the MCP method "tools/list"
    Then the response status is 401

  Scenario: A token with the right audience but without the MCP scope is forbidden
    Given the client has a bearer token for the user "alice" with audience "http://localhost:8080/mcp" and scope "openid"
    When the client calls the MCP method "tools/list"
    Then the response status is 403
    And the response header "WWW-Authenticate" contains "insufficient_scope"

  @mcp-catalogue
  Scenario: A token with the MCP audience and scope lists the tools
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP server exposes the tools of the catalogue

  Scenario: An OAuth token issued for the MCP server cannot call the REST API
    Given the client has an MCP token for the user "alice"
    When the client calls GET "/api/v1/me"
    Then the response status is 401

  Scenario: An OAuth token without the API scope cannot call the REST API
    Given the client has a bearer token for the user "alice" with audience "kanop-mcp" and scope "openid"
    When the client calls GET "/api/v1/me"
    Then the response status is 401
    And the response header "WWW-Authenticate" contains "invalid_token"

  Scenario: A valid personal access token reaches the MCP server
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop", "expiresInDays": 7}
      """
    And the client uses the token of the last response as bearer
    And the client calls the MCP method "tools/list"
    Then the response status is 200

  Scenario: Using a personal access token records its last use
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop"}
      """
    And the client uses the token of the last response as bearer
    And the client calls the MCP method "tools/list"
    And the client no longer sends a bearer token
    And the client is logged in as "alice"
    And the client calls GET "/api/v1/me/tokens"
    Then the response field "$[0].lastUsedAt" is not null

  Scenario: A revoked personal access token is rejected
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop"}
      """
    And the client uses the token of the last response as bearer
    And the personal access token "laptop" is revoked in the database
    And the client calls the MCP method "tools/list"
    Then the response status is 401

  Scenario: An expired personal access token is rejected
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop"}
      """
    And the client uses the token of the last response as bearer
    And the personal access token "laptop" is expired in the database
    And the client calls the MCP method "tools/list"
    Then the response status is 401

  Scenario: A personal access token of a disabled user is rejected
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop"}
      """
    And the client uses the token of the last response as bearer
    And the user "alice" is disabled
    And the client calls the MCP method "tools/list"
    Then the response status is 401

  Scenario: The protected resource metadata is public
    When the client calls GET "/.well-known/oauth-protected-resource/mcp"
    Then the response status is 200
    And the response field "$.resource" is "http://localhost:8080/mcp"
    And the response field "$.authorization_servers[0]" is "http://localhost:8080"
    And the response field "$.scopes_supported[0]" is "kanop.mcp"

  Scenario: The legacy SSE endpoint is gone
    Given the client has an MCP token for the user "alice"
    When the client calls GET "/sse"
    Then the response status is 404
