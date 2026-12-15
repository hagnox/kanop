@mcp
Feature: MCP project export tool

  Background:
    Given the user "alice" exists
    And the user "tm" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KAN"
    And the story "Login" exists in project "KAN" created by "tm"
    And the file "spec.pdf" is attached to the story "Login"

  Scenario: The export tool is listed and does not change anything
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP method "tools/list"
    Then the MCP tool list contains
      | export_project |
    And the MCP tool "export_project" is not marked destructive
    And the MCP tool "export_project" has the parameters "projectId"

  Scenario: The owner gets the zip as base64
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "export_project" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result is a project export
    And the export holds 2 entries
    And the export field "$.stories[0].name" is "Login"
    And the export holds the file of the export field "$.attachments[0].file" with the fixture "a PDF"

  Scenario: Files above 32 MiB are refused, the download stays the way
    Given the story "Login" already holds 33 MB of attachments
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "export_project" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with "EXPORT_TOO_LARGE"

  Scenario Outline: A team member and an outsider are refused
    Given the client has an MCP token for the user "<user>"
    When the client calls the MCP tool "export_project" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with "<code>"

    Examples:
      | user | code              |
      | tm   | FORBIDDEN         |
      | out  | PROJECT_NOT_FOUND |

  Scenario: An unauthenticated call is refused
    When the client calls the MCP tool "export_project" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the response status is 401
