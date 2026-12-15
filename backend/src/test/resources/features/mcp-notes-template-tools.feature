@mcp
Feature: MCP release and sprint notes tools

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "tm" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" is done in the sprint "S1"

  Scenario: The notes tools are listed with stable names
    Given the client has an MCP token for the user "po"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_notes_templates   |
      | get_notes_template     |
      | create_notes_template  |
      | update_notes_template  |
      | delete_notes_template  |
      | generate_sprint_notes  |
      | generate_release_notes |
    And the MCP tool "delete_notes_template" is marked destructive
    And the MCP tool "generate_release_notes" is not marked destructive

  Scenario: A Product Owner manages a template and a team member generates the notes
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "create_notes_template" with arguments
      """
      {"projectId": {project:KAN}, "name": "Notes", "format": "MARKDOWN", "header": "# {release.name}",
       "sections": [{"storyType": "USER_STORY", "tags": [], "lineTemplate": "- {story.ref} {story.name}"}]}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.sections[0].lineTemplate" is "- {story.ref} {story.name}"
    When the client calls the MCP tool "update_notes_template" with arguments
      """
      {"projectId": {project:KAN}, "templateId": {notes:Notes}, "header": "# {release.name} ({sprint.number})"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.format" is "MARKDOWN"
    And the MCP tool result field "$.sections[0].storyType" is "USER_STORY"
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "generate_sprint_notes" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}, "templateId": {notes:Notes}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.fileName" is "KAN-sprint-1-notes.md"
    And the MCP notes text is
      """
      # R1 (1)
      - KAN-1 Login
      """
    When the client calls the MCP tool "generate_release_notes" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}, "templateId": {notes:Notes}}
      """
    Then the MCP notes text is
      """
      # R1 ()
      - KAN-1 Login
      """
    When the client calls the MCP tool "delete_notes_template" with arguments
      """
      {"projectId": {project:KAN}, "templateId": {notes:Notes}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "delete_notes_template" with arguments
      """
      {"projectId": {project:KAN}, "templateId": {notes:Notes}}
      """
    Then the MCP tool call succeeds

  Scenario: An unknown story type in a section is a validation error
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "create_notes_template" with arguments
      """
      {"projectId": {project:KAN}, "name": "Notes", "format": "MARKDOWN", "sections": [{"storyType": "EPIC", "lineTemplate": "- {story.name}"}]}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario: An outsider cannot see the templates
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_notes_templates" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"

  Scenario: An unauthenticated MCP call is refused
    When the client calls the MCP tool "list_notes_templates" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the response status is 401
