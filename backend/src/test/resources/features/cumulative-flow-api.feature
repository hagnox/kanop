Feature: Cumulative flow

  Background:
    Given the user "alice" exists
    And the user "sm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the sprint "S3" exists in the release "R2" from "2030-04-01" to "2030-04-14" with state WAIT
    And the story "A" exists in project "KAN" created by "sm" with state ESTIMATED
    And the story "A" has the effort 5
    And the story "A" is planned in the sprint "S1"
    And the story "B" exists in project "KAN" created by "sm" with state ESTIMATED
    And the story "B" has the effort 3
    And the story "B" is planned in the sprint "S1"
    And the story "C" exists in project "KAN" created by "sm" with state ESTIMATED
    And the story "D" exists in project "KAN" created by "sm" with state ESTIMATED
    And the story "D" is planned in the sprint "S3"
    And the story "E" exists in project "KAN" created by "sm" with state SUGGESTED
    And the story "F" exists in project "KAN" created by "sm" with state ACCEPTED
    And today is "2030-01-01"

  Scenario: No sprint started yet, no point
    Given the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/cumulative-flow"
    Then the response status is 200
    And the response field "$.releaseId" is null
    And the response field "$.points" has 0 items

  Scenario: The start of the release, then the sprint in progress counted now
    Given the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/done"
    Then the response status is 200
    Given the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/cumulative-flow"
    Then the response status is 200
    And the response field "$.points" has 2 items
    And the response field "$.points[0].kind" is "START"
    And the response field "$.points[0].sprintId" is the id "{sprint:S1}"
    And the response field "$.points[0].releaseName" is "R1"
    And the response field "$.points[0].suggested" is the number 1
    And the response field "$.points[0].accepted" is the number 1
    And the response field "$.points[0].estimated" is the number 1
    And the response field "$.points[0].planned" is the number 1
    And the response field "$.points[0].inProgress" is the number 2
    And the response field "$.points[0].done" is the number 0
    And the response field "$.points[1].kind" is "LIVE"
    And the response field "$.points[1].sprintNumber" is the number 1
    And the response field "$.points[1].inProgress" is the number 1
    And the response field "$.points[1].done" is the number 1

  Scenario: A closed sprint adds a point taken after its unfinished stories moved on
    Given the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/done"
    And today is "2030-01-14"
    And the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/close"
    Then the response status is 200
    Given the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/cumulative-flow"
    Then the response status is 200
    And the response field "$.points" has 2 items
    And the response field "$.points[1].kind" is "CLOSE"
    And the response field "$.points[1].sprintId" is the id "{sprint:S1}"
    And the response field "$.points[1].planned" is the number 2
    And the response field "$.points[1].inProgress" is the number 0
    And the response field "$.points[1].done" is the number 1
    Given the client is logged in as "sm"
    And today is "2030-01-15"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S2}/activate"
    Then the response status is 200
    Given the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/cumulative-flow"
    Then the response field "$.points" has 3 items
    And the response field "$.points[0].kind" is "START"
    And the response field "$.points[0].sprintId" is the id "{sprint:S1}"
    And the response field "$.points[2].kind" is "LIVE"
    And the response field "$.points[2].sprintId" is the id "{sprint:S2}"
    And the response field "$.points[2].inProgress" is the number 1
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R1}/cumulative-flow"
    Then the response status is 200
    And the response field "$.releaseId" is the id "{release:R1}"
    And the response field "$.points" has 3 items
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R2}/cumulative-flow"
    Then the response status is 200
    And the response field "$.points" has 0 items

  Scenario: Reopening a sprint removes its closing point
    Given the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    And the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/close"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/reopen"
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:KAN}/cumulative-flow"
    Then the response field "$.points" has 2 items
    And the response field "$.points[0].kind" is "START"
    And the response field "$.points[1].kind" is "LIVE"
    And the response field "$.points[1].sprintId" is the id "{sprint:S1}"

  Scenario Outline: Reading the cumulative flow
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/cumulative-flow"
    Then the response status is <status>
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R1}/cumulative-flow"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | sh    | 200    |
      | out   | 404    |

  Scenario: An anonymous client cannot read the cumulative flow
    When the client calls GET "/api/v1/projects/{project:KAN}/cumulative-flow"
    Then the response status is 401

  Scenario: The release cumulative flow of another project is not found
    Given the project "OTH" exists with owner "alice"
    And the release "RO" exists in project "OTH" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:RO}/cumulative-flow"
    Then the response status is 404
    And the response field "$.code" is "RELEASE_NOT_FOUND"

  Scenario: A Kanban project has no cumulative flow
    Given the project "KB" exists with owner "alice"
    And the project "KB" is of type KANBAN
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KB}/cumulative-flow"
    Then the response status is 409
    And the response field "$.code" is "PROJECT_TYPE_MISMATCH"
