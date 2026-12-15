@mcp
Feature: MCP report tools

  Background:
    Given the user "alice" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "sh" is STAKEHOLDER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-05" with state WAIT
    And the urgent task "Fire" exists in the sprint "S1" with state TODO and estimation 4

  Scenario: The report tools are listed as read-only tools
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | get_sprint_report    |
      | get_release_report   |
      | get_kanban_metrics   |
      | get_parking_lot      |
      | get_project_velocity |
      | get_cumulative_flow  |

  Scenario: A stakeholder reads the sprint and release reports
    Given today is "2030-01-02"
    And the client is logged in as "alice"
    And the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    And the client has an MCP token for the user "sh"
    When the client calls the MCP tool "get_sprint_report" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.state" is "IN_PROGRESS"
    And the MCP tool result field "$.days.length()" is "5"
    And the MCP tool result field "$.days[1].remaining" is "4.0"
    When the client calls the MCP tool "get_release_report" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.sprints[0].state" is "IN_PROGRESS"

  Scenario: A stakeholder reads the parking lot and the project velocity
    Given the feature "Search" exists in project "KAN"
    And the story "A" exists in project "KAN" created by "alice" with state ESTIMATED
    And the story "A" belongs to the feature "Search"
    And the story "A" is planned in the sprint "S1"
    And the client has an MCP token for the user "sh"
    When the client calls the MCP tool "get_parking_lot" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.features[0].name" is "Search"
    And the MCP tool result field "$.features[0].stories" is "1"
    When the client calls the MCP tool "get_project_velocity" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.sprints.length()" is "0"

  Scenario: A stakeholder reads the cumulative flow
    Given today is "2030-01-02"
    And the story "A" exists in project "KAN" created by "alice" with state SUGGESTED
    And the client is logged in as "alice"
    And the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    And the client has an MCP token for the user "sh"
    When the client calls the MCP tool "get_cumulative_flow" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.points.length()" is "2"
    And the MCP tool result field "$.points[0].kind" is "START"
    And the MCP tool result field "$.points[0].suggested" is "1"
    And the MCP tool result field "$.points[1].kind" is "LIVE"

  Scenario: An unknown sprint is reported with the domain code
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "get_sprint_report" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": 999999}
      """
    Then the MCP tool call fails with "SPRINT_NOT_FOUND"

  Scenario: A non-member does not see the reports
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "get_release_report" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"

  Scenario: An unauthenticated call is rejected
    When the client calls the MCP tool "get_sprint_report" with arguments
      """
      {"projectId": 1, "sprintId": 1}
      """
    Then the response status is 401
    And the response header "WWW-Authenticate" contains "resource_metadata"

  Scenario: A stakeholder reads the Kanban metrics of a Kanban project, not of a Scrum one
    Given the project "KB" exists with owner "alice"
    And the project "KB" is of type KANBAN
    And "sh" is STAKEHOLDER of project "KB"
    And the story "A" exists in project "KB" created by "alice" with state ACCEPTED
    And the client is logged in as "alice"
    And the client calls GET "/api/v1/projects/{project:KB}/board-columns?board=KANBAN"
    And the story "A" moved to the Kanban column "In progress" at "2030-01-07T09:00"
    And the story "A" moved to the Kanban column "Done" at "2030-01-10T21:00"
    And the client has an MCP token for the user "sh"
    When the client calls the MCP tool "get_kanban_metrics" with arguments
      """
      {"projectId": {project:KB}, "from": "2030-01-07", "to": "2030-01-13"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.throughput" is "1"
    And the MCP tool result field "$.weeks.length()" is "1"
    And the MCP tool result field "$.weeks[0].cycleTimeMedian" is "3.5"
    And the MCP tool result field "$.stories[0].name" is "A"
    When the client calls the MCP tool "get_kanban_metrics" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with "PROJECT_TYPE_MISMATCH"
