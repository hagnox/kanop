@mcp
Feature: MCP tag catalogue tools

  Background:
    Given the user "alice" exists
    And the administrator "root" exists
    And the user "po" exists
    And the user "tm" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And the story "Draft" exists in project "KAN" created by "po"
    And the project "KAN" has the tags "Java"
    And the global tag "Security" exists

  Scenario: The Product Owner manages a project tag through the tools
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "create_tag" with arguments
      """
      {"projectId": {project:KAN}, "name": "Backend", "color": "#297afc", "description": "Server side"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.scope" is "PROJECT"
    When the client calls the MCP tool "update_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Draft}, "tags": ["backend", "security"]}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "update_tag" with arguments
      """
      {"projectId": {project:KAN}, "tagId": {tag:Backend}, "name": "API", "archived": true}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "API"
    And the MCP tool result field "$.color" is "#297afc"
    And the MCP tool result field "$.description" is "Server side"
    When the client calls the MCP tool "list_tags" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool result has 2 items
    When the client calls the MCP tool "get_tag_usage" with arguments
      """
      {"projectId": {project:KAN}, "tagId": {tag:API}}
      """
    Then the MCP tool result field "$.stories" is "1"
    When the client calls the MCP tool "delete_tag" with arguments
      """
      {"projectId": {project:KAN}, "tagId": {tag:API}}
      """
    Then the MCP tool call succeeds
    And the story "Draft" carries the tags "Security"

  Scenario: Tagging with a name outside the catalogue fails with the close names
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "update_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Draft}, "tags": ["Javaa"]}
      """
    Then the MCP tool call fails with "TAG_UNKNOWN"
    And the MCP tool result text contains "Close names: Java"

  Scenario: A team member cannot manage project tags and only an administrator manages global ones
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "create_tag" with arguments
      """
      {"projectId": {project:KAN}, "name": "Ops", "color": "#ffcc01"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "create_tag" with arguments
      """
      {"name": "Legal", "color": "#ffcc01"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "list_tags" with arguments
      """
      {}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "root"
    When the client calls the MCP tool "create_tag" with arguments
      """
      {"name": "Legal", "color": "#ffcc01"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.scope" is "GLOBAL"
    When the client calls the MCP tool "update_tag" with arguments
      """
      {"tagId": {tag:Legal}, "color": "#e6007e"}
      """
    Then the MCP tool result field "$.color" is "#e6007e"
    When the client calls the MCP tool "list_tags" with arguments
      """
      {"term": "le"}
      """
    Then the MCP tool result has 1 items
    When the client calls the MCP tool "get_tag_usage" with arguments
      """
      {"tagId": {tag:Legal}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.stories" is "0"
    When the client calls the MCP tool "delete_tag" with arguments
      """
      {"tagId": {tag:Legal}}
      """
    Then the MCP tool call succeeds

  Scenario: A user outside the project cannot list its tags
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_tags" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"

  Scenario: An unauthenticated tag call is rejected
    When the client calls the MCP tool "create_tag" with arguments
      """
      {"name": "Legal", "color": "#ffcc01"}
      """
    Then the response status is 401
