Feature: Kanban metrics

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And the project "KAN" is of type KANBAN
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the story "A" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client is logged in as "alice"
    And the client calls GET "/api/v1/projects/{project:KAN}/board-columns?board=KANBAN"

  Scenario: Weekly throughput and cycle time come from the state history
    Given the story "B" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "C" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "D" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "E" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "F" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "G" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "H" exists in project "KAN" created by "tm" with state ACCEPTED
    # E went in progress before the range, back to do, then in progress again: its cycle starts the first time.
    And the story "E" moved to the Kanban column "In progress" at "2030-01-03T09:00"
    And the story "E" moved to the Kanban column "To do" at "2030-01-04T09:00"
    And the story "H" moved to the Kanban column "Done" at "2030-01-06T09:00"
    And the story "A" moved to the Kanban column "In progress" at "2030-01-07T09:00"
    And the story "B" moved to the Kanban column "In progress" at "2030-01-07T09:00"
    And the story "C" moved to the Kanban column "In progress" at "2030-01-08T09:00"
    And the story "A" moved to the Kanban column "Done" at "2030-01-09T09:00"
    And the story "G" moved to the Kanban column "Done" at "2030-01-09T10:00"
    And the story "E" moved to the Kanban column "In progress" at "2030-01-10T09:00"
    And the story "G" moved to the Kanban column "To do" at "2030-01-10T10:00"
    And the story "B" moved to the Kanban column "Done" at "2030-01-11T21:00"
    And the story "F" moved to the Kanban column "In progress" at "2030-01-14T09:00"
    And the story "C" moved to the Kanban column "Done" at "2030-01-15T09:00"
    And the story "F" moved to the Kanban column "Done" at "2030-01-15T10:00"
    And the story "D" moved to the Kanban column "Done" at "2030-01-16T09:00"
    And the story "F" moved to the Kanban column "In progress" at "2030-01-16T10:00"
    And the story "E" moved to the Kanban column "Done" at "2030-01-17T09:00"
    And the story "G" moved to the Kanban column "Done" at "2030-01-22T10:00"
    And the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/kanban/metrics?from=2030-01-07&to=2030-01-20"
    Then the response status is 200
    And the response field "$.from" is "2030-01-07"
    And the response field "$.to" is "2030-01-20"
    And the response field "$.throughput" is the number 5
    And the response field "$.cycleTimeMedian" is the number 4.5
    And the response field "$.cycleTimeP85" is the number 14
    And the response field "$.weeks" has 2 items
    And the response field "$.weeks[0].weekStart" is "2030-01-07"
    And the response field "$.weeks[0].throughput" is the number 2
    And the response field "$.weeks[0].cycleTimeMedian" is the number 2
    And the response field "$.weeks[0].cycleTimeP85" is the number 4.5
    And the response field "$.weeks[1].weekStart" is "2030-01-14"
    And the response field "$.weeks[1].throughput" is the number 3
    And the response field "$.weeks[1].cycleTimeMedian" is the number 7
    And the response field "$.weeks[1].cycleTimeP85" is the number 14
    And the response field "$.stories" has 5 items
    And the response field "$.stories[0].name" is "A"
    And the response field "$.stories[0].storyId" is the id "{story:A}"
    And the response field "$.stories[0].cycleTime" is the number 2
    And the response field "$.stories[1].name" is "B"
    And the response field "$.stories[1].cycleTime" is the number 4.5
    And the response field "$.stories[2].name" is "C"
    And the response field "$.stories[2].cycleTime" is the number 7
    And the response field "$.stories[3].name" is "D"
    And the response field "$.stories[3].inProgressAt" is null
    And the response field "$.stories[3].cycleTime" is null
    And the response field "$.stories[4].name" is "E"
    And the response field "$.stories[4].cycleTime" is the number 14

  Scenario: Without dates the range is the last twelve weeks up to today
    Given today is "2030-01-20"
    And the story "A" moved to the Kanban column "In progress" at "2030-01-14T09:00"
    And the story "A" moved to the Kanban column "Done" at "2030-01-15T09:00"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/kanban/metrics"
    Then the response status is 200
    And the response field "$.from" is "2029-10-29"
    And the response field "$.to" is "2030-01-20"
    And the response field "$.weeks" has 12 items
    And the response field "$.weeks[0].weekStart" is "2029-10-29"
    And the response field "$.weeks[0].throughput" is the number 0
    And the response field "$.weeks[0].cycleTimeMedian" is null
    And the response field "$.weeks[0].cycleTimeP85" is null
    And the response field "$.weeks[11].weekStart" is "2030-01-14"
    And the response field "$.weeks[11].throughput" is the number 1
    And the response field "$.weeks[11].cycleTimeMedian" is the number 1
    And the response field "$.throughput" is the number 1

  Scenario: A range that starts or ends inside a week keeps that week and counts only its days in range
    Given the story "B" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "A" moved to the Kanban column "Done" at "2030-01-08T09:00"
    And the story "B" moved to the Kanban column "Done" at "2030-01-10T09:00"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/kanban/metrics?from=2030-01-09&to=2030-01-09"
    Then the response status is 200
    And the response field "$.weeks" has 1 items
    And the response field "$.weeks[0].weekStart" is "2030-01-07"
    And the response field "$.throughput" is the number 0
    When the client calls GET "/api/v1/projects/{project:KAN}/kanban/metrics?from=2030-01-09&to=2030-01-16"
    Then the response field "$.weeks" has 2 items
    And the response field "$.weeks[0].throughput" is the number 1
    And the response field "$.stories[0].name" is "B"

  Scenario Outline: Invalid ranges are refused
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/kanban/metrics?<query>"
    Then the response status is 400
    And the response field "$.code" is "<code>"

    Examples:
      | query                         | code            |
      | from=2030-01-20&to=2030-01-07 | INVALID_DATES   |
      | from=2029-01-01&to=2030-01-07 | INVALID_DATES   |
      | from=not-a-date               | INVALID_REQUEST |

  Scenario Outline: Reading the metrics
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/kanban/metrics"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | tm   | 200    |
      | sh   | 200    |
      | out  | 404    |

  Scenario: A Scrum project has no Kanban metrics
    Given the project "KAN" is of type SCRUM
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}/kanban/metrics"
    Then the response status is 409
    And the response field "$.code" is "PROJECT_TYPE_MISMATCH"
