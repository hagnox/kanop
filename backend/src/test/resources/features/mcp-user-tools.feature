@mcp
Feature: MCP current user tools

  Background:
    Given the user "alice" exists with first name "Alice" and last name "Martin"
    And the user "bob" exists with first name "Bob" and last name "Durand"
    And the user "po" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"

  Scenario: The current user tools are listed and none takes a password or a secret
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | get_current_user             |
      | update_profile               |
      | get_preferences              |
      | update_preferences           |
      | list_my_activities           |
      | get_my_activity_unread_count |
      | mark_my_activities_read      |
      | search_users                 |
      | revoke_current_token         |
    And no MCP tool has a parameter whose name contains "password"
    And no MCP tool has a parameter whose name contains "secret"
    And no MCP tool has a parameter whose name contains "token"
    And no MCP tool has a parameter whose name contains "credential"

  Scenario: A user reads the account and changes the profile, keeping omitted fields
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "get_current_user" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.username" is "alice"
    And the MCP tool result field "$.firstName" is "Alice"
    And the MCP tool result field "$.admin" is "false"
    When the client calls the MCP tool "update_profile" with arguments
      """
      {"firstName": "Alicia"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.firstName" is "Alicia"
    And the MCP tool result field "$.lastName" is "Martin"
    And the MCP tool result field "$.email" is "alice@example.org"

  Scenario: A user changes the preferences, keeping omitted fields
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "get_preferences" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.emailNotifications" is "true"
    And the MCP tool result field "$.language" is "en"
    When the client calls the MCP tool "update_preferences" with arguments
      """
      {"language": "fr"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.language" is "fr"
    And the MCP tool result field "$.emailNotifications" is "true"
    When the client calls the MCP tool "update_preferences" with arguments
      """
      {"emailNotifications": false}
      """
    Then the MCP tool result field "$.emailNotifications" is "false"
    And the MCP tool result field "$.language" is "fr"

  Scenario Outline: The profile tool cannot change the e-mail
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "update_profile" with arguments
      """
      {"email": "<email>", "lastName": "Wonder"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    And the user "alice" has the email "alice@example.org"
    When the client calls the MCP tool "get_current_user" with arguments
      """
      {}
      """
    Then the MCP tool result field "$.lastName" is "Martin"
    When the client calls the MCP tool "update_profile" with arguments
      """
      {"email": "alice@example.org", "lastName": "Wonder"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.lastName" is "Wonder"

    Examples:
      | email               |
      | mallory@example.org |
      | bob@example.org     |

  Scenario: An OAuth access token granted for the MCP server cannot change the e-mail
    Given the client "kanop-mcp" obtains tokens for the user "alice" with scope "openid kanop.mcp"
    And the client uses the OAuth access token as bearer
    When the client calls the MCP tool "update_profile" with arguments
      """
      {"email": "mallory@example.org"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    And the user "alice" has the email "alice@example.org"

  Scenario: The profile and preference tools report the validation errors
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "update_profile" with arguments
      """
      {"email": "not an email"}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"
    When the client calls the MCP tool "update_preferences" with arguments
      """
      {"language": "de"}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario: A user reads the activity feed and marks it read
    Given the client has an MCP token for the user "po"
    And the client calls the MCP tool "create_story" with arguments
      """
      {"projectId": {project:KAN}, "name": "Login", "type": "USER_STORY"}
      """
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "get_my_activity_unread_count" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.count" is "1"
    When the client calls the MCP tool "list_my_activities" with arguments
      """
      {}
      """
    Then the MCP tool result has 1 items
    And the MCP tool result item 0 field "$.storyName" is "Login"
    And the MCP tool result item 0 field "$.unread" is "true"
    When the client calls the MCP tool "mark_my_activities_read" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "get_my_activity_unread_count" with arguments
      """
      {}
      """
    Then the MCP tool result field "$.count" is "0"
    Given the client has an MCP token for the user "bob"
    When the client calls the MCP tool "list_my_activities" with arguments
      """
      {}
      """
    Then the MCP tool result has 0 items

  Scenario: A user searches the other users without seeing their email
    Given "bob" is TEAM_MEMBER of project "KAN"
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "search_users" with arguments
      """
      {"query": "dur"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items
    And the MCP tool result item 0 field "$.username" is "bob"
    And the MCP tool result body does not contain "bob@example.org"
    When the client calls the MCP tool "search_users" with arguments
      """
      {"query": "a"}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario: A user who shares nothing with the searcher is found by the exact username only
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "search_users" with arguments
      """
      {"query": "dur"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 0 items
    When the client calls the MCP tool "search_users" with arguments
      """
      {"query": "bob"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items
    And the MCP tool result item 0 field "$.username" is "bob"

  Scenario: The user search matches names only and never lists every user
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "search_users" with arguments
      """
      {"query": "example.org"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 0 items
    When the client calls the MCP tool "search_users" with arguments
      """
      {"query": "  "}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"
    When the client calls the MCP tool "search_users" with arguments
      """
      {"query": ""}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario: An unauthenticated current user call is rejected
    When the client calls the MCP tool "get_current_user" with arguments
      """
      {}
      """
    Then the response status is 401
    And the response header "WWW-Authenticate" contains "resource_metadata"

  Scenario: The token revoking tool takes no parameter and is marked destructive
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP method "tools/list"
    Then the MCP tool "revoke_current_token" is marked destructive
    And the MCP tool "revoke_current_token" has no parameter

  Scenario: A personal access token revokes itself and only itself
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "desktop"}
      """
    And the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop"}
      """
    And the client uses the token of the last response as bearer
    And the client calls the MCP tool "revoke_current_token" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP method "tools/list"
    Then the response status is 401
    When the client no longer sends a bearer token
    And the client is logged in as "alice"
    And the client calls GET "/api/v1/me/tokens"
    Then the response field "$[0].name" is "laptop"
    And the response field "$[0].revoked" is true
    And the response field "$[1].name" is "desktop"
    And the response field "$[1].revoked" is false

  Scenario: An OAuth access token revokes itself, other users keep theirs
    Given the client has an MCP token for the user "bob"
    And the client remembers its bearer token as "bob"
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "revoke_current_token" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP method "tools/list"
    Then the response status is 401
    When the client uses the remembered bearer token "bob"
    And the client calls the MCP method "tools/list"
    Then the response status is 200
