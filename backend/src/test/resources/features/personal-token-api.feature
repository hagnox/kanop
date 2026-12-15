@mcp
Feature: Personal access token API

  Background:
    Given the user "alice" exists
    And the user "bob" exists
    And the administrator "root" exists

  Scenario: Creating a token shows the secret once
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop", "expiresInDays": 7, "scopes": ["kanop.mcp", "kanop.api"]}
      """
    Then the response status is 201
    And the response field "$.name" is "laptop"
    And the response field "$.token" is not null
    And the response field "$.revoked" is false
    And the response field "$.scopes" has 2 items

  Scenario: Listing tokens never exposes the secret
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop"}
      """
    And the client calls GET "/api/v1/me/tokens"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].name" is "laptop"
    And the response field "$[0].scopes[0]" is "kanop.mcp"
    And the response field "$[0].token" is absent
    And the response field "$[0].lastUsedAt" is null

  Scenario: Tokens are private to their owner
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop"}
      """
    And the client is logged in as "bob"
    And the client calls GET "/api/v1/me/tokens"
    Then the response field "$" has 0 items

  Scenario: Revoking a token
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop"}
      """
    And the client calls DELETE "/api/v1/me/tokens/1"
    Then the response status is 204
    When the client calls GET "/api/v1/me/tokens"
    Then the response field "$[0].revoked" is true

  Scenario: Revoking the token of another user is not found
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop"}
      """
    And the client is logged in as "bob"
    And the client calls DELETE "/api/v1/me/tokens/1"
    Then the response status is 404

  Scenario Outline: Invalid creation requests are rejected
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      <body>
      """
    Then the response status is 400

    Examples:
      | body                                                |
      | {"name": ""}                                        |
      | {"name": "x", "expiresInDays": 366}                 |
      | {"name": "x", "expiresInDays": 0}                   |
      | {"name": "x", "scopes": ["admin"]}                  |

  Scenario: The number of active tokens is limited
    Given the user "alice" has 20 active personal access tokens
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "one too many"}
      """
    Then the response status is 409
    And the response field "$.code" is "TOKEN_LIMIT_REACHED"

  Scenario: Anonymous callers are rejected
    When the client calls GET "/api/v1/me/tokens"
    Then the response status is 401

  Scenario: Creating a token requires the CSRF token
    Given the client is logged in as "alice"
    And the client does not send the CSRF token
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop"}
      """
    Then the response status is 403

  Scenario: A token cannot manage tokens
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop", "scopes": ["kanop.api"]}
      """
    And the client uses the token of the last response as bearer
    And the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "child"}
      """
    Then the response status is 403
    When the client calls GET "/api/v1/me/tokens"
    Then the response status is 403

  Scenario: A token with the API scope reaches the REST API
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop", "scopes": ["kanop.api"]}
      """
    And the client uses the token of the last response as bearer
    And the client calls GET "/api/v1/me"
    Then the response status is 200
    And the response field "$.username" is "alice"

  Scenario: A token with both scopes reaches the MCP server and the REST API
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop", "scopes": ["kanop.mcp", "kanop.api"]}
      """
    And the client uses the token of the last response as bearer
    And the client calls the MCP method "tools/list"
    Then the response status is 200
    When the client calls GET "/api/v1/me"
    Then the response status is 200
    And the response field "$.username" is "alice"

  Scenario: A token without the API scope does not reach the REST API
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop"}
      """
    And the client uses the token of the last response as bearer
    And the client calls GET "/api/v1/me"
    Then the response status is 401

  Scenario: An administrator revokes all the tokens of a user
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop"}
      """
    And the client is logged in as "root"
    And the client calls DELETE "/api/v1/users/{user:alice}/tokens"
    Then the response status is 204
    When the client is logged in as "alice"
    And the client calls GET "/api/v1/me/tokens"
    Then the response field "$[0].revoked" is true

  Scenario: A regular user cannot revoke the tokens of another user
    Given the client is logged in as "bob"
    When the client calls DELETE "/api/v1/users/{user:alice}/tokens"
    Then the response status is 403

  Scenario: Revoking the tokens of an unknown user is not found
    Given the client is logged in as "root"
    When the client calls DELETE "/api/v1/users/999999/tokens"
    Then the response status is 404

  Scenario: Changing the password revokes the tokens
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop"}
      """
    And the client calls PUT "/api/v1/me/password" with body
      """
      {"currentPassword": "correct-horse-battery", "newPassword": "another-long-password"}
      """
    Then the response status is 204
    When the client calls GET "/api/v1/me/tokens"
    Then the response field "$[0].revoked" is true
