@mcp @admin-users
Feature: MCP user administration tools

  Background:
    Given the user "alice" exists with first name "Alice" and last name "Martin"
    And the user "bob" exists
    And the administrator "root" exists

  Scenario: The user tools are listed, disabling is destructive and no tool takes a password
    Given the client has an MCP token for the user "root"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_users       |
      | create_user      |
      | update_user      |
      | set_user_enabled |
      | get_user           |
      | revoke_user_tokens |
      | activate_user      |
      | set_user_admin     |
    And the MCP tool "set_user_enabled" is marked destructive
    And the MCP tool "set_user_admin" is marked destructive
    And the MCP tool "revoke_user_tokens" is marked destructive
    And no MCP tool has a parameter whose name contains "password"

  Scenario: An administrator lists, creates, updates and disables accounts
    Given the client has an MCP token for the user "root"
    When the client calls the MCP tool "list_users" with arguments
      """
      {"query": "mart", "state": "ENABLED"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.total" is "1"
    And the MCP tool result field "$.items[0].username" is "alice"
    When the client calls the MCP tool "create_user" with arguments
      """
      {"username": "Tester", "email": "tester@example.org", "firstName": "Tess", "lastName": "Ter"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.username" is "tester"
    And the MCP tool result field "$.passwordSet" is "false"
    And the MCP tool result field "$.admin" is "false"
    When the client calls the MCP tool "update_user" with arguments
      """
      {"userId": {user:tester}, "firstName": "Tessa"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.firstName" is "Tessa"
    And the MCP tool result field "$.lastName" is "Ter"
    And the MCP tool result field "$.email" is "tester@example.org"
    When the client calls the MCP tool "set_user_enabled" with arguments
      """
      {"userId": {user:tester}, "enabled": false}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.enabled" is "false"
    When the client calls the MCP tool "list_users" with arguments
      """
      {"state": "DISABLED", "size": 1}
      """
    Then the MCP tool result field "$.total" is "1"
    And the MCP tool result field "$.items[0].username" is "tester"

  Scenario: Domain rules are reported with their codes
    Given the client has an MCP token for the user "root"
    When the client calls the MCP tool "create_user" with arguments
      """
      {"username": "alice", "email": "new@example.org", "firstName": "A", "lastName": "B"}
      """
    Then the MCP tool call fails with "USERNAME_TAKEN"
    When the client calls the MCP tool "update_user" with arguments
      """
      {"userId": {user:bob}, "email": "alice@example.org"}
      """
    Then the MCP tool call fails with "EMAIL_TAKEN"
    When the client calls the MCP tool "create_user" with arguments
      """
      {"username": "bad name!", "email": "new@example.org", "firstName": "A", "lastName": "B"}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"
    When the client calls the MCP tool "set_user_enabled" with arguments
      """
      {"userId": {user:root}, "enabled": false}
      """
    Then the MCP tool call fails with "CANNOT_DISABLE_SELF"
    When the client calls the MCP tool "update_user" with arguments
      """
      {"userId": 999999, "firstName": "Ghost"}
      """
    Then the MCP tool call fails with "USER_NOT_FOUND"

  Scenario Outline: A regular user cannot use the user tools
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "<tool>" with arguments
      """
      <arguments>
      """
    Then the MCP tool call fails with exactly "FORBIDDEN: Access denied"

    Examples:
      | tool             | arguments                                                                              |
      | list_users       | {}                                                                                     |
      | create_user      | {"username": "eve", "email": "eve@example.org", "firstName": "Eve", "lastName": "Evil"} |
      | update_user      | {"userId": {user:bob}, "firstName": "Hacked"}                                          |
      | set_user_enabled | {"userId": {user:bob}, "enabled": false}                                               |
      | get_user         | {"userId": {user:bob}}                                                                 |
      | revoke_user_tokens | {"userId": {user:bob}}                                                               |
      | activate_user      | {"userId": {user:bob}}                                                               |
      | set_user_admin     | {"userId": {user:alice}, "admin": true}                                              |

  Scenario: An unauthenticated call is rejected
    When the client calls the MCP tool "list_users" with arguments
      """
      {}
      """
    Then the response status is 401
    And the response header "WWW-Authenticate" contains "resource_metadata"

  Scenario: An administrator reads an account and revokes its personal access tokens
    Given the user "alice" has 1 active personal access tokens
    And the client has an MCP token for the user "root"
    When the client calls the MCP tool "get_user" with arguments
      """
      {"userId": {user:alice}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.username" is "alice"
    And the MCP tool result field "$.enabled" is "true"
    When the client calls the MCP tool "revoke_user_tokens" with arguments
      """
      {"userId": {user:alice}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result body does not contain "filler"
    Given the client no longer sends a bearer token
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/me/tokens"
    Then the response field "$[0].revoked" is true

  Scenario: The account tools report unknown users
    Given the client has an MCP token for the user "root"
    When the client calls the MCP tool "get_user" with arguments
      """
      {"userId": 999999}
      """
    Then the MCP tool call fails with "USER_NOT_FOUND"
    When the client calls the MCP tool "revoke_user_tokens" with arguments
      """
      {"userId": 999999}
      """
    Then the MCP tool call fails with "USER_NOT_FOUND"

  Scenario: An administrator grants and revokes the administrator right, never the last one
    Given the client has an MCP token for the user "root"
    When the client calls the MCP tool "set_user_admin" with arguments
      """
      {"userId": {user:alice}, "admin": true}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.admin" is "true"
    When the client calls the MCP tool "set_user_admin" with arguments
      """
      {"userId": {user:alice}, "admin": false}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.admin" is "false"
    When the client calls the MCP tool "set_user_admin" with arguments
      """
      {"userId": {user:root}, "admin": false}
      """
    Then the MCP tool call fails with "LAST_ADMINISTRATOR"
    Given the user "bob" is disabled
    When the client calls the MCP tool "set_user_admin" with arguments
      """
      {"userId": {user:bob}, "admin": true}
      """
    Then the MCP tool call fails with "ACCOUNT_NOT_ACTIVE"
    When the client calls the MCP tool "set_user_admin" with arguments
      """
      {"userId": 999999, "admin": true}
      """
    Then the MCP tool call fails with "USER_NOT_FOUND"
