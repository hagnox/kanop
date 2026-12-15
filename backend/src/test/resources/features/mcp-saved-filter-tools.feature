@mcp
Feature: MCP saved filter tools

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "tm" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And the feature "Search" exists in project "KAN"

  Scenario: The saved filter tools are listed with stable names
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_saved_filters  |
      | get_saved_filter    |
      | create_saved_filter |
      | update_saved_filter |
      | delete_saved_filter |
    And the MCP tool "delete_saved_filter" is marked destructive

  Scenario: A member saves, renames and deletes a private filter; a partial update keeps the other criteria
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "create_saved_filter" with arguments
      """
      {"projectId": {project:KAN}, "name": "Mine", "search": "login", "featureId": {feature:Search}, "creatorIds": [{user:tm}]}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.shared" is "false"
    When the client calls the MCP tool "update_saved_filter" with arguments
      """
      {"projectId": {project:KAN}, "filterId": {filter:Mine}, "name": "Logins", "featureId": 0}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "Logins"
    And the MCP tool result field "$.search" is "login"
    And the MCP tool result field "$.featureId" is "null"
    When the client calls the MCP tool "list_saved_filters" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool result has 1 items
    When the client calls the MCP tool "delete_saved_filter" with arguments
      """
      {"projectId": {project:KAN}, "filterId": {filter:Logins}}
      """
    Then the MCP tool call succeeds

  Scenario: Only a Product Owner or a Scrum Master shares a filter
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "create_saved_filter" with arguments
      """
      {"projectId": {project:KAN}, "name": "Team", "shared": true}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "create_saved_filter" with arguments
      """
      {"projectId": {project:KAN}, "name": "Team", "shared": true}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.shared" is "true"

  Scenario: A team member cannot change a shared filter nor see another member's private one
    Given the client has an MCP token for the user "po"
    And the client calls the MCP tool "create_saved_filter" with arguments
      """
      {"projectId": {project:KAN}, "name": "Team", "shared": true}
      """
    And the client calls the MCP tool "create_saved_filter" with arguments
      """
      {"projectId": {project:KAN}, "name": "Private"}
      """
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "update_saved_filter" with arguments
      """
      {"projectId": {project:KAN}, "filterId": {filter:Team}, "name": "Renamed"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "delete_saved_filter" with arguments
      """
      {"projectId": {project:KAN}, "filterId": {filter:Team}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "get_saved_filter" with arguments
      """
      {"projectId": {project:KAN}, "filterId": {filter:Private}}
      """
    Then the MCP tool call fails with "SAVED_FILTER_NOT_FOUND"

  Scenario: A non-member does not see the saved filters
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_saved_filters" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"
