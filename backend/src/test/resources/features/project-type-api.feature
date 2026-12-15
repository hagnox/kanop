Feature: Project type Scrum and Kanban

  Background:
    Given the user "alice" exists
    And the user "tm" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" has the effort 3
    And the story "Idea" exists in project "KAN" created by "tm" with state ACCEPTED

  Scenario: A project is created with a type
    Given the client is logged in as "out"
    When the client calls POST "/api/v1/projects" with body
      """
      {"pkey": "FLOW", "name": "Flow", "startDate": "2026-01-05", "privateProject": false, "type": "KANBAN"}
      """
    Then the response status is 201
    And the response field "$.type" is "KANBAN"

  Scenario: The project type defaults to Scrum
    Given the client is logged in as "out"
    When the client calls POST "/api/v1/projects" with body
      """
      {"pkey": "SCR", "name": "Scrum", "startDate": "2026-01-05", "privateProject": false}
      """
    Then the response status is 201
    And the response field "$.type" is "SCRUM"
    When the client calls GET "/api/v1/projects"
    Then the response field "$[0].type" is "SCRUM"

  Scenario: An unknown project type is refused
    Given the client is logged in as "out"
    When the client calls POST "/api/v1/projects" with body
      """
      {"pkey": "BAD", "name": "Bad", "startDate": "2026-01-05", "privateProject": false, "type": "WATERFALL"}
      """
    Then the response status is 400

  Scenario: Updating a project changes its type and keeps it when absent
    Given the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:KAN}" with body
      """
      {"name": "Project", "startDate": "2026-01-05", "privateProject": true, "planningPoker": "FIBONACCI", "type": "KANBAN"}
      """
    Then the response status is 200
    And the response field "$.type" is "KANBAN"
    When the client calls PUT "/api/v1/projects/{project:KAN}" with body
      """
      {"name": "Project", "startDate": "2026-01-05", "privateProject": true, "planningPoker": "FIBONACCI"}
      """
    Then the response status is 200
    And the response field "$.type" is "KANBAN"

  Scenario: Only a Scrum Master can change the project type
    Given the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}" with body
      """
      {"name": "Project", "startDate": "2026-01-05", "privateProject": true, "planningPoker": "FIBONACCI", "type": "KANBAN"}
      """
    Then the response status is 403

  Scenario: The data is kept when the type changes
    Given the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:KAN}" with body
      """
      {"name": "Project", "startDate": "2026-01-05", "privateProject": true, "planningPoker": "FIBONACCI", "type": "KANBAN"}
      """
    Then the response status is 200
    When the client calls PUT "/api/v1/projects/{project:KAN}" with body
      """
      {"name": "Project", "startDate": "2026-01-05", "privateProject": true, "planningPoker": "FIBONACCI", "type": "SCRUM"}
      """
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:KAN}/releases"
    Then the response status is 200
    And the response field "$" has 1 items
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints"
    Then the response status is 200
    And the response field "$" has 1 items

  Scenario Outline: A Scrum feature is rejected in a Kanban project
    Given the project "KAN" is of type KANBAN
    And the client is logged in as "alice"
    When the client calls <method> "<path>"
    Then the response status is 409
    And the response field "$.code" is "PROJECT_TYPE_MISMATCH"

    Examples:
      | method | path                                                                    |
      | GET    | /api/v1/projects/{project:KAN}/releases                                 |
      | POST   | /api/v1/projects/{project:KAN}/releases/{release:R1}/close              |
      | GET    | /api/v1/projects/{project:KAN}/sprints                                  |
      | POST   | /api/v1/projects/{project:KAN}/sprints/{sprint:S1}/close                |
      | GET    | /api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks                |
      | POST   | /api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks/copy-recurrent |
      | GET    | /api/v1/projects/{project:KAN}/sprints/{sprint:S1}/report               |
      | GET    | /api/v1/projects/{project:KAN}/releases/{release:R1}/report             |
      | POST   | /api/v1/projects/{project:KAN}/stories/{story:Login}/unplan             |

  Scenario: Planning a story and creating a sprint task are rejected in a Kanban project
    Given the project "KAN" is of type KANBAN
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/plan" with body
      """
      {"sprintId": {sprint:S1}}
      """
    Then the response status is 409
    And the response field "$.code" is "PROJECT_TYPE_MISMATCH"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks" with body
      """
      {"name": "Deploy", "type": "URGENT"}
      """
    Then the response status is 409
    And the response field "$.code" is "PROJECT_TYPE_MISMATCH"

  Scenario: The Kanban board is rejected in a Scrum project
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}/kanban/stories"
    Then the response status is 409
    And the response field "$.code" is "PROJECT_TYPE_MISMATCH"
    When the client calls GET "/api/v1/projects/{project:KAN}/board-columns?board=KANBAN"
    Then the response status is 200
    When the client calls PUT "/api/v1/projects/{project:KAN}/kanban/stories/{story:Idea}" with body
      """
      {"columnId": {kanban:In progress}}
      """
    Then the response status is 409
    And the response field "$.code" is "PROJECT_TYPE_MISMATCH"

  Scenario: The board columns and the backlog stay available in a Kanban project
    Given the project "KAN" is of type KANBAN
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}/board-columns?board=SCRUM"
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:KAN}/stories"
    Then the response status is 200

  Scenario: Story tasks work in a Kanban project without a sprint
    Given the project "KAN" is of type KANBAN
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Idea}/tasks" with body
      """
      {"name": "Write form", "estimation": 4}
      """
    Then the response status is 201
    And the response field "$.name" is "Write form"
    And the response field "$.sprintId" is null
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Idea}/tasks"
    Then the response status is 200
    And the response field "$" has 1 items

  Scenario: Story tasks change state in a Kanban project without a sprint
    Given the project "KAN" is of type KANBAN
    And the client is logged in as "tm"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Idea}/tasks" with body
      """
      {"name": "Write form", "estimation": 4}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 200
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.inProgressAt" is not null
    And the response field "$.responsible.username" is "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "DONE"}
      """
    Then the response status is 200
    And the response field "$.state" is "DONE"
    And the response field "$.doneAt" is not null
    When the client calls GET "/api/v1/projects/{project:KAN}/board-columns?board=SCRUM"
    And the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "TODO", "columnId": {scrum:To do}}
      """
    Then the response status is 409
    And the response field "$.code" is "PROJECT_TYPE_MISMATCH"
