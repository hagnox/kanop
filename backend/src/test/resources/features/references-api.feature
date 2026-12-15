@references
Feature: References in place of ids in REST paths and MCP tool parameters

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And the project "OTH" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And the release "First" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the release "Second" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the sprint "Closed" exists in the release "First" from "2030-01-01" to "2030-01-14" with state DONE
    And the sprint "Running" exists in the release "First" from "2030-01-15" to "2030-01-28" with state IN_PROGRESS
    And the sprint "Waiting" exists in the release "First" from "2030-01-29" to "2030-02-11" with state WAIT
    And the sprint "Later" exists in the release "Second" from "2030-04-01" to "2030-04-14" with state WAIT
    And the story "Login" exists in project "KAN" created by "po"
    And the story "Logout" exists in project "KAN" created by "po"
    And the task "Write" exists in the story "Logout" with state TODO and estimation 2

  Scenario: A sprint read by references is the sprint read by ids
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/KAN/sprints/S2"
    Then the response status is 200
    And the response field "$.id" is the id "{sprint:Running}"
    And the response field "$.goal" is "Running"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:Running}"
    Then the response field "$.ref" is "S2"
    When the client calls GET "/api/v1/projects/KAN/sprints/S2/tasks"
    Then the response status is 200

  Scenario Outline: current, next and last name the sprint in progress, the next one to come and the last closed
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/KAN/sprints/<reference>"
    Then the response status is 200
    And the response field "$.goal" is "<goal>"

    Examples:
      | reference | goal    |
      | current   | Running |
      | next      | Waiting |
      | last      | Closed  |
      | S4        | Later   |

  Scenario: Releases, stories and tasks are read by reference
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/KAN/releases/R2"
    Then the response status is 200
    And the response field "$.name" is "Second"
    When the client calls GET "/api/v1/projects/KAN/stories/KAN-2"
    Then the response status is 200
    And the response field "$.name" is "Logout"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Logout}/tasks"
    Then the response status is 200
    When the client calls GET "/api/v1/projects/KAN/stories/KAN-2/tasks"
    Then the response status is 200
    And the response field "$[0].name" is "Write"
    When the client calls GET "/api/v1/projects/KAN/tasks/KAN-T1"
    Then the response status is 200
    And the response field "$.name" is "Write"
    When the client calls GET "/api/v1/projects/KAN/stories/KAN-2/comments"
    Then the response status is 200
    When the client calls GET "/api/v1/projects/KAN/tasks/KAN-T1/activities"
    Then the response status is 200

  Scenario Outline: An unknown reference is not found and the error names it
    Given the client is logged in as "po"
    When the client calls GET "<path>"
    Then the response status is 404
    And the response field "$.code" is "<code>"
    And the response field "$.message" is "<message>"

    Examples:
      | path                                    | code              | message          |
      | /api/v1/projects/NOPE/sprints           | PROJECT_NOT_FOUND | No project NOPE  |
      | /api/v1/projects/KAN/sprints/S9         | SPRINT_NOT_FOUND  | No sprint S9     |
      | /api/v1/projects/KAN/releases/R7        | RELEASE_NOT_FOUND | No release R7    |
      | /api/v1/projects/KAN/stories/KAN-99     | STORY_NOT_FOUND   | No story KAN-99  |
      | /api/v1/projects/KAN/tasks/KAN-T99      | TASK_NOT_FOUND    | No task KAN-T99  |
      | /api/v1/projects/KAN/sprints/yesterday  | SPRINT_NOT_FOUND  | No sprint yesterday |

  Scenario: No sprint in progress makes current not found
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/OTH/sprints/current"
    Then the response status is 404
    And the response field "$.code" is "SPRINT_NOT_FOUND"
    And the response field "$.message" is "No sprint current"

  Scenario: A user without rights on the project is refused by reference as by id
    Given the client is logged in as "out"
    When the client calls GET "/api/v1/projects/KAN/sprints/S2"
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"
    And the response field "$.message" is "No project KAN"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:Running}"
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/S2"
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/KAN-1"
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"

  Scenario: A story of another project is not found in this project
    Given the story "Elsewhere" exists in project "OTH" created by "alice"
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/KAN/stories/OTH-1"
    Then the response status is 404
    And the response field "$.code" is "STORY_NOT_FOUND"

  @mcp
  Scenario: MCP tools take references in place of ids
    Given the client has an MCP token for the user "po"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool "get_sprint" parameter "projectId" accepts an integer or a string
    And the MCP tool "get_sprint" parameter "sprintId" accepts an integer or a string
    And the assistant offers the tool "get_sprint" with the parameter "sprintId" of type "integer"
    When the client calls the MCP tool "get_sprint" with arguments
      """
      {"projectId": "KAN", "sprintId": "S2"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.goal" is "Running"
    When the client calls the MCP tool "get_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": "last"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.goal" is "Closed"
    When the client calls the MCP tool "get_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:Waiting}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.goal" is "Waiting"
    When the client calls the MCP tool "get_task" with arguments
      """
      {"projectId": "KAN", "taskId": "KAN-T1"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "Write"
    When the client calls the MCP tool "get_story" with arguments
      """
      {"projectId": "KAN", "storyId": "KAN-42"}
      """
    Then the MCP tool call fails with "STORY_NOT_FOUND"
    And the MCP tool result text contains "KAN-42"

  @mcp
  Scenario: An MCP user without rights on the project is refused by reference as by id
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "get_sprint" with arguments
      """
      {"projectId": "KAN", "sprintId": "S2"}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"
    When the client calls the MCP tool "get_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:Running}}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"
