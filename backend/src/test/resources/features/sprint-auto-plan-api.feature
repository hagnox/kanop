Feature: Sprint auto planning and unplanning all stories

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the administrator "root" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT

  Scenario Outline: Auto planning a sprint
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/auto-plan" with body
      """
      {"plannedVelocity": 10}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | sm    | 200    |
      | root  | 200    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario Outline: Unplanning all the stories of a sprint
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "S1"
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/unplan-all"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | sm    | 200    |
      | root  | 200    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: An anonymous client can neither auto plan nor unplan a sprint
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/auto-plan" with body
      """
      {"plannedVelocity": 10}
      """
    Then the response status is 401
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/unplan-all"
    Then the response status is 401

  Scenario: Auto planning and unplanning all are refused in an archived project
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/auto-plan" with body
      """
      {"plannedVelocity": 10}
      """
    Then the response status is 403
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/unplan-all"
    Then the response status is 403

  Scenario: Auto planning and unplanning all are rejected in a Kanban project
    Given the project "KAN" is of type KANBAN
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/auto-plan" with body
      """
      {"plannedVelocity": 10}
      """
    Then the response status is 409
    And the response field "$.code" is "PROJECT_TYPE_MISMATCH"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/unplan-all"
    Then the response status is 409
    And the response field "$.code" is "PROJECT_TYPE_MISMATCH"

  Scenario: Auto planning takes the top-ranked estimated stories up to the planned velocity
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "C" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "D" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Idea" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/auto-plan" with body
      """
      {"plannedVelocity": 8}
      """
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[0].name" is "A"
    And the response field "$[0].state" is "PLANNED"
    And the response field "$[0].sprintId" is the id "{sprint:S1}"
    And the response field "$[0].rank" is the number 1
    And the response field "$[0].plannedAt" is not null
    And the response field "$[1].name" is "B"
    And the response field "$[1].rank" is the number 2
    And the story "C" is in no sprint
    And the story "Idea" is in no sprint
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}"
    Then the response field "$.capacity" is the number 6
    And the response field "$.storyCount" is the number 2

  Scenario: The effort already planned counts toward the planned velocity
    Given the story "X" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "X" is planned in the sprint "S1"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/auto-plan" with body
      """
      {"plannedVelocity": 7}
      """
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].name" is "A"
    And the story "A" has the rank 2
    And the story "B" is in no sprint
    And the sprint "S1" has the capacity 6

  Scenario: An empty sprint always takes the first story, then planning stops at the first story that does not fit
    Given the story "Big" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Small" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Big" has the effort 5
    And the story "Small" has the effort 1
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/auto-plan" with body
      """
      {"plannedVelocity": 4}
      """
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].name" is "Big"
    And the story "Small" is in no sprint

  Scenario: A sprint already holding effort takes nothing when the next story does not fit
    Given the story "X" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Big" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Small" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Big" has the effort 5
    And the story "Small" has the effort 1
    And the story "X" is planned in the sprint "S1"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/auto-plan" with body
      """
      {"plannedVelocity": 4}
      """
    Then the response status is 200
    And the response field "$" has 0 items
    And the story "Big" is in no sprint
    And the story "Small" is in no sprint

  Scenario: A story whose dependency is not planned is skipped
    Given the story "Base" exists in project "KAN" created by "tm" with state SUGGESTED
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "C" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" depends on the story "Base"
    And the story "C" depends on the story "B"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/auto-plan" with body
      """
      {"plannedVelocity": 20}
      """
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[0].name" is "B"
    And the response field "$[1].name" is "C"
    And the story "A" is in no sprint

  Scenario: The open tasks of an auto planned story follow it into the sprint
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the task "Code" exists in the story "A" with state TODO and estimation 4
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/auto-plan" with body
      """
      {"plannedVelocity": 10}
      """
    Then the response status is 200
    And the task "Code" is in the sprint "S1"

  Scenario Outline: Only a waiting sprint can be auto planned
    Given the sprint "Other" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state <state>
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:Other}/auto-plan" with body
      """
      {"plannedVelocity": 10}
      """
    Then the response status is 409
    And the response field "$.code" is "INVALID_SPRINT_STATE"
    And the story "A" is in no sprint

    Examples:
      | state       |
      | IN_PROGRESS |
      | DONE        |

  Scenario: Without a planned velocity the team velocity is used
    Given the sprint "S0" exists in the release "R1" from "2029-12-01" to "2029-12-14" with state WAIT
    And the sprint "S0" was closed with the velocity 3
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" has the effort 2
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" has the effort 2
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/auto-plan" with body
      """
      {}
      """
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].name" is "A"

  Scenario Outline: The planned velocity is required before the first closed sprint and not negative
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/auto-plan" with body
      """
      <body>
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

    Examples:
      | body                     |
      | {}                       |
      | {"plannedVelocity": -1}  |

  Scenario: An unknown sprint cannot be auto planned
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/999999/auto-plan" with body
      """
      {"plannedVelocity": 10}
      """
    Then the response status is 404
    And the response field "$.code" is "SPRINT_NOT_FOUND"

  Scenario: Unplanning all puts the stories of a waiting sprint back at the top of the backlog
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "C" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "S1"
    And the story "B" is planned in the sprint "S1"
    And the task "Code" exists in the story "A" with state TODO and estimation 4
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/unplan-all"
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[0].state" is "ESTIMATED"
    And the story "A" is in no sprint
    And the story "B" is in no sprint
    And the story "A" has the rank 1
    And the story "B" has the rank 2
    And the story "C" has the rank 3
    And the task "Code" has no sprint
    And the sprint "S1" has the capacity 0

  Scenario: Unplanning all in a sprint in progress keeps the done stories
    Given the sprint "Live" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state IN_PROGRESS
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is started in the sprint "Live"
    And the story "B" is done in the sprint "Live"
    And the task "Code" exists in the story "A" with state IN_PROGRESS and estimation 4
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:Live}/unplan-all"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].name" is "A"
    And the story "A" has the state ESTIMATED
    And the story "A" is in no sprint
    And the story "B" is in the sprint "Live"
    And the story "B" has the rank 1
    And the task "Code" has the state TODO
    And the task "Code" has no sprint

  Scenario: Unplanning all in an empty sprint changes nothing
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/unplan-all"
    Then the response status is 200
    And the response field "$" has 0 items

  Scenario: A done sprint cannot be unplanned
    Given the sprint "Old" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state DONE
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:Old}/unplan-all"
    Then the response status is 409
    And the response field "$.code" is "SPRINT_DONE"

  Scenario: A dependent planned in a later sprint blocks unplanning all
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" depends on the story "A"
    And the story "A" is planned in the sprint "S1"
    And the story "B" is planned in the sprint "S2"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/unplan-all"
    Then the response status is 409
    And the response field "$.code" is "DEPENDENT_STORY_PLANNED"
    And the story "A" is in the sprint "S1"

  Scenario: Stories of the same sprint that depend on each other are unplanned together
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" depends on the story "A"
    And the story "A" is planned in the sprint "S1"
    And the story "B" is planned in the sprint "S1"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/unplan-all"
    Then the response status is 200
    And the response field "$" has 2 items
    And the story "A" is in no sprint
    And the story "B" is in no sprint
