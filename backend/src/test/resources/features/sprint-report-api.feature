Feature: Sprint report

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

  Scenario: The burndown carries days without activity forward and draws the ideal line
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-05" with state WAIT
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" has the effort 3
    And the story "A" is planned in the sprint "S1"
    And the task "TA" exists in the story "A" with state TODO and estimation 8
    And the urgent task "Fire" exists in the sprint "S1" with state TODO and estimation 2
    And today is "2030-01-01"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    Then the response status is 200
    Given today is "2030-01-03"
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:TA}/estimation" with body
      """
      {"estimation": 4}
      """
    Then the response status is 200
    And the sprint "S1" has 2 snapshots
    Given today is "2030-01-04"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/report"
    Then the response status is 200
    And the response field "$.sprintId" is the id "{sprint:S1}"
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.startDate" is "2030-01-01"
    And the response field "$.endDate" is "2030-01-05"
    And the response field "$.baseline" is the number 10
    And the response field "$.days" has 5 items
    And the response field "$.days[0].date" is "2030-01-01"
    And the response field "$.days[0].remaining" is the number 10
    And the response field "$.days[0].ideal" is the number 10
    And the response field "$.days[0].spent" is the number 0
    And the response field "$.days[0].tasks" is the number 2
    And the response field "$.days[0].doneTasks" is the number 0
    And the response field "$.days[0].stories" is the number 1
    And the response field "$.days[0].doneStories" is the number 0
    And the response field "$.days[0].points" is the number 3
    And the response field "$.days[0].donePoints" is the number 0
    And the response field "$.days[1].remaining" is the number 10
    And the response field "$.days[1].ideal" is the number 7.5
    And the response field "$.days[2].remaining" is the number 6
    And the response field "$.days[2].ideal" is the number 5
    And the response field "$.days[3].remaining" is the number 6
    And the response field "$.days[3].ideal" is the number 2.5
    And the response field "$.days[4].date" is "2030-01-05"
    And the response field "$.days[4].remaining" is null
    And the response field "$.days[4].tasks" is null
    And the response field "$.days[4].ideal" is the number 0

  Scenario: Several changes on the same day update one snapshot
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "S1"
    And the task "TA" exists in the story "A" with state TODO and estimation 8
    And today is "2030-01-02"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    And the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:TA}/state" with body
      """
      {"state": "DONE"}
      """
    Then the response status is 200
    And the sprint "S1" has 1 snapshots
    And the sprint "S1" has the snapshot
      | date       | remaining_hours | task_count | done_task_count | story_count | done_story_count |
      | 2030-01-02 | 0               | 1          | 1               | 1           | 1                |

  Scenario: A sprint activated without tasks takes its baseline from the first estimated task
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "S1"
    And today is "2030-01-01"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    Then the response status is 200
    And the response field "$.initialRemainingTime" is the number 0
    Given today is "2030-01-02"
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/tasks" with body
      """
      {"name": "T1", "estimation": 5}
      """
    Then the response status is 201
    And the sprint "S1" has the initial remaining time 5
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/tasks" with body
      """
      {"name": "T2", "estimation": 3}
      """
    Then the response status is 201
    And the sprint "S1" has the initial remaining time 5
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/report"
    Then the response field "$.baseline" is the number 5
    And the response field "$.days[0].remaining" is the number 0
    And the response field "$.days[1].remaining" is the number 8
    And the response field "$.days[1].tasks" is the number 2
    And the response field "$.days[13].ideal" is the number 0

  Scenario: Tasks added after activation raise the remaining line without moving the baseline
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the urgent task "Fire" exists in the sprint "S1" with state TODO and estimation 4
    And today is "2030-01-01"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    Given today is "2030-01-03"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks" with body
      """
      {"name": "Fire 2", "estimation": 6, "type": "URGENT"}
      """
    Then the response status is 201
    And the sprint "S1" has the initial remaining time 4
    And the sprint "S1" has the snapshot
      | date       | remaining_hours | task_count |
      | 2030-01-01 | 4               | 1          |
      | 2030-01-03 | 10              | 2          |

  Scenario: Deleting a task and spending time are recorded
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the urgent task "Fire" exists in the sprint "S1" with state TODO and estimation 4
    And the urgent task "Smoke" exists in the sprint "S1" with state TODO and estimation 2
    And the task "Fire" has spent 1.5 hours
    And today is "2030-01-05"
    And the client is logged in as "alice"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/tasks/{task:Smoke}"
    Then the response status is 204
    And the sprint "S1" has the snapshot
      | date       | remaining_hours | spent_hours | task_count |
      | 2030-01-05 | 4               | 1.5         | 1          |

  Scenario: Closing a sprint records what was left undone before moving it to the next sprint
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" has the effort 5
    And the story "A" is started in the sprint "S1"
    And the task "TA" exists in the story "A" with state TODO and estimation 4
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" has the effort 3
    And the story "B" is done in the sprint "S1"
    And today is "2030-01-14"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/close"
    Then the response status is 200
    And the story "A" is in the sprint "S2"
    And the sprint "S1" has the snapshot
      | date       | remaining_hours | task_count | story_count | done_story_count | total_points | done_points | release_scope_points |
      | 2030-01-14 | 4               | 1          | 2           | 1                | 8            | 3           | 8                    |
    And the sprint "S2" has 0 snapshots
    Given today is "2030-01-20"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/report"
    Then the response status is 200
    And the response field "$.state" is "DONE"
    And the response field "$.days" has 14 items
    And the response field "$.days[0].remaining" is null
    And the response field "$.days[13].remaining" is the number 4
    And the response field "$.days[13].stories" is the number 2

  Scenario: A sprint closed after its end date reports up to the closing day
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-05" with state WAIT
    And the urgent task "Fire" exists in the sprint "S1" with state TODO and estimation 4
    And today is "2030-01-01"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    Given today is "2030-01-07"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/close"
    Then the response status is 200
    Given today is "2030-01-20"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/report"
    Then the response field "$.days" has 7 items
    And the response field "$.days[3].remaining" is the number 4
    And the response field "$.days[4].ideal" is the number 0
    And the response field "$.days[5].ideal" is null
    And the response field "$.days[6].date" is "2030-01-07"
    And the response field "$.days[6].remaining" is the number 4

  Scenario: Reopening a sprint keeps its snapshots and records the next change
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the urgent task "Fire" exists in the sprint "S1" with state TODO and estimation 4
    And today is "2030-01-10"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/close"
    Given today is "2030-01-11"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/reopen"
    Then the response status is 200
    And the sprint "S1" has 2 snapshots

  Scenario: A waiting sprint reports its days without data
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-03" with state WAIT
    And the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/report"
    Then the response status is 200
    And the response field "$.state" is "WAIT"
    And the response field "$.baseline" is null
    And the response field "$.days" has 3 items
    And the response field "$.days[0].remaining" is null
    And the response field "$.days[0].ideal" is null
    And the response field "$.days[2].date" is "2030-01-03"

  Scenario: A one-day sprint has an ideal of zero
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-01" with state WAIT
    And the urgent task "Fire" exists in the sprint "S1" with state TODO and estimation 4
    And today is "2030-01-01"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    And the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/report"
    Then the response field "$.days" has 1 items
    And the response field "$.days[0].remaining" is the number 4
    And the response field "$.days[0].ideal" is the number 0

  Scenario Outline: Reading a sprint report
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/report"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | sm    | 200    |
      | tm    | 200    |
      | sh    | 200    |
      | root  | 200    |
      | out   | 404    |

  Scenario: A non-member reads the sprint report of a public project
    Given the project "KAN" is public
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/report"
    Then the response status is 200

  Scenario: An anonymous client cannot read a sprint report
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/report"
    Then the response status is 401

  Scenario: An unknown sprint is not found
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/999999/report"
    Then the response status is 404
    And the response field "$.code" is "SPRINT_NOT_FOUND"

  Scenario: A sprint of another project is not found
    Given the project "OTH" exists with owner "alice"
    And the release "RO" exists in project "OTH" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "SO" exists in the release "RO" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:SO}/report"
    Then the response status is 404
    And the response field "$.code" is "SPRINT_NOT_FOUND"
