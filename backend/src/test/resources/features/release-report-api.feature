Feature: Release report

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

  Scenario: The release burnup and velocity cover done, in-progress and waiting sprints
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the sprint "S3" exists in the release "R1" from "2030-01-29" to "2030-02-11" with state WAIT
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" has the effort 5
    And the story "A" is planned in the sprint "S1"
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" has the effort 3
    And the story "B" is planned in the sprint "S1"
    And the story "C" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "C" has the effort 2
    And the story "C" is planned in the sprint "S2"
    And the feature "F" exists in project "KAN"
    And the feature "F" belongs to the release "R1"
    And the story "D" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "D" has the effort 8
    And the story "D" belongs to the feature "F"
    And the story "E" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "E" has the effort 13
    And the story "G" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "G" has the effort 1
    And the client is logged in as "sm"
    And today is "2030-01-01"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/done"
    Then the response status is 200
    Given today is "2030-01-14"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/close"
    Then the response status is 200
    And the story "B" is in the sprint "S2"
    Given today is "2030-01-15"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S2}/activate"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:C}/done"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:G}/plan" with body
      """
      {"sprintId": {sprint:S3}}
      """
    Then the response status is 200
    Given the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R1}/report"
    Then the response status is 200
    And the response field "$.releaseId" is the id "{release:R1}"
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.sprints" has 3 items
    And the response field "$.sprints[0].sprintId" is the id "{sprint:S1}"
    And the response field "$.sprints[0].orderNumber" is the number 1
    And the response field "$.sprints[0].number" is the number 1
    And the response field "$.sprints[0].goal" is "S1"
    And the response field "$.sprints[0].state" is "DONE"
    And the response field "$.sprints[0].startDate" is "2030-01-01"
    And the response field "$.sprints[0].endDate" is "2030-01-14"
    And the response field "$.sprints[0].capacity" is the number 8
    And the response field "$.sprints[0].velocity" is the number 5
    And the response field "$.sprints[0].scopePoints" is the number 18
    And the response field "$.sprints[0].donePointsCumulative" is the number 5
    And the response field "$.sprints[1].state" is "IN_PROGRESS"
    And the response field "$.sprints[1].capacity" is the number 5
    And the response field "$.sprints[1].velocity" is the number 2
    And the response field "$.sprints[1].scopePoints" is the number 19
    And the response field "$.sprints[1].donePointsCumulative" is the number 7
    And the response field "$.sprints[2].state" is "WAIT"
    And the response field "$.sprints[2].capacity" is null
    And the response field "$.sprints[2].velocity" is null
    And the response field "$.sprints[2].scopePoints" is null
    And the response field "$.sprints[2].donePointsCumulative" is null

  Scenario: A done sprint without snapshots has no scope
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state DONE
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R1}/report"
    Then the response status is 200
    And the response field "$.sprints[0].velocity" is the number 0
    And the response field "$.sprints[0].scopePoints" is null
    And the response field "$.sprints[0].donePointsCumulative" is the number 0

  Scenario: A release without sprints has an empty report
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R1}/report"
    Then the response status is 200
    And the response field "$.sprints" has 0 items

  Scenario Outline: Reading a release report
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R1}/report"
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

  Scenario: An anonymous client cannot read a release report
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R1}/report"
    Then the response status is 401

  Scenario: An unknown release is not found
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/999999/report"
    Then the response status is 404
    And the response field "$.code" is "RELEASE_NOT_FOUND"

  Scenario: A release of another project is not found
    Given the project "OTH" exists with owner "alice"
    And the release "RO" exists in project "OTH" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:RO}/report"
    Then the response status is 404
    And the response field "$.code" is "RELEASE_NOT_FOUND"
