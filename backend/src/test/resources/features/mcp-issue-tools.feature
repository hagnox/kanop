@mcp
Feature: MCP forge issue import tools

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "tm" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-github-secret-0001"
    And the repository "octo-org/backend" is linked to the connection "GitHub"
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend/issues" with
      """
      [{"id": 9012, "number": 12, "title": "Crash on login", "state": "open", "labels": [{"name": "bug"}],
        "user": {"login": "octocat"}, "html_url": "https://github.com/octo-org/backend/issues/12"}]
      """
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend/issues/12" with
      """
      {"id": 9012, "number": 12, "title": "Crash on login", "body": "Steps", "state": "open",
       "labels": [{"name": "bug"}], "user": {"login": "octocat"},
       "html_url": "https://github.com/octo-org/backend/issues/12"}
      """

  Scenario: The issue tools are listed, neither destructive
    Given the client has an MCP token for the user "po"
    When the client calls the MCP method "tools/list"
    Then the MCP tool list contains
      | list_forge_issues   |
      | import_forge_issues |
    And the MCP tool "list_forge_issues" is not marked destructive
    And the MCP tool "import_forge_issues" is not marked destructive

  Scenario: The Product Owner lists and imports issues as REST does
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "list_forge_issues" with arguments
      """
      {"projectId": {project:KAN}, "repositoryId": {repository:octo-org/backend}, "state": "OPEN"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.items[0].number" is "12"
    And the MCP tool result field "$.hasMore" is "false"
    When the client calls the MCP tool "import_forge_issues" with arguments
      """
      {"projectId": {project:KAN}, "repositoryId": {repository:octo-org/backend}, "numbers": [12]}
      """
    Then the MCP tool call succeeds
    And the MCP tool result item 0 field "$.status" is "IMPORTED"
    And the MCP tool result item 0 field "$.story.name" is "Crash on login"
    When the client calls the MCP tool "import_forge_issues" with arguments
      """
      {"projectId": {project:KAN}, "repositoryId": {repository:octo-org/backend}, "numbers": [12]}
      """
    Then the MCP tool result item 0 field "$.status" is "SKIPPED"
    When the client calls the MCP tool "list_forge_issues" with arguments
      """
      {"projectId": {project:KAN}, "repositoryId": {repository:octo-org/backend}}
      """
    Then the MCP tool result field "$.items[0].story.name" is "Crash on login"

  Scenario: A team member and a non-member are refused
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "import_forge_issues" with arguments
      """
      {"projectId": {project:KAN}, "repositoryId": {repository:octo-org/backend}, "numbers": [12]}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "list_forge_issues" with arguments
      """
      {"projectId": {project:KAN}, "repositoryId": {repository:octo-org/backend}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_forge_issues" with arguments
      """
      {"projectId": {project:KAN}, "repositoryId": {repository:octo-org/backend}}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"
    And the forge received 0 GET "/api/v3/repos/octo-org/backend/issues"

  Scenario: An empty list of issues is refused
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "import_forge_issues" with arguments
      """
      {"projectId": {project:KAN}, "repositoryId": {repository:octo-org/backend}, "numbers": []}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario: An unauthenticated call is rejected
    When the client calls the MCP tool "list_forge_issues" with arguments
      """
      {"projectId": 1, "repositoryId": 1}
      """
    Then the response status is 401
