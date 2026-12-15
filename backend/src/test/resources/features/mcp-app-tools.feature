@mcp @apps
Feature: MCP project app tools

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "tm" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"

  Scenario: The app tools are listed, none of them destructive
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_apps   |
      | enable_app  |
      | disable_app |
    And the MCP tool "list_apps" has the parameters "projectId"
    And the MCP tool "enable_app" has the parameters "projectId,appId"
    And the MCP tool "disable_app" is not marked destructive

  Scenario: The Product Owner enables and disables an app
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "enable_app" with arguments
      """
      {"projectId": {project:KAN}, "appId": "test-app"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.active" is "true"
    And the MCP tool result field "$.updatedBy.username" is "po"
    And the app "test-app" is active in the project "KAN"
    When the client calls the MCP tool "disable_app" with arguments
      """
      {"projectId": {project:KAN}, "appId": "test-app"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.enabled" is "false"
    And the app "test-app" is not active in the project "KAN"

  Scenario: A team member lists the apps but cannot switch them
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "list_apps" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "enable_app" with arguments
      """
      {"projectId": {project:KAN}, "appId": "test-app"}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: An outsider does not see the project
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_apps" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"

  Scenario: An unauthenticated call is rejected
    When the client calls the MCP tool "list_apps" with arguments
      """
      {"projectId": 1}
      """
    Then the response status is 401
