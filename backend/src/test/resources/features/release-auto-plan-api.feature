Feature: Release auto planning and unplanning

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
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the sprint "S3" exists in the release "R1" from "2030-01-29" to "2030-02-11" with state WAIT
    And the sprint "S4" exists in the release "R1" from "2030-02-12" to "2030-02-25" with state WAIT

  Scenario Outline: Auto planning and unplanning a release
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:KAN/R1}/auto-plan" with body
      """
      {"plannedVelocity": 10}
      """
    Then the response status is <status>
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:KAN/R1}/unplan-all"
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

  Scenario: An anonymous client can neither auto plan nor unplan a release
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:KAN/R1}/auto-plan" with body
      """
      {"plannedVelocity": 10}
      """
    Then the response status is 401
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:KAN/R1}/unplan-all"
    Then the response status is 401

  Scenario: Auto planning and unplanning a release are refused in an archived project
    Given the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:KAN/R1}/auto-plan" with body
      """
      {"plannedVelocity": 10}
      """
    Then the response status is 403
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:KAN/R1}/unplan-all"
    Then the response status is 403

  Scenario: Auto planning and unplanning a release are rejected in a Kanban project
    Given the project "KAN" is of type KANBAN
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:KAN/R1}/auto-plan" with body
      """
      {"plannedVelocity": 10}
      """
    Then the response status is 409
    And the response field "$.code" is "PROJECT_TYPE_MISMATCH"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:KAN/R1}/unplan-all"
    Then the response status is 409
    And the response field "$.code" is "PROJECT_TYPE_MISMATCH"

  Scenario: The waiting sprints are filled in order up to the planned velocity, the sprint in progress is left alone
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "C" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "D" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "E" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "F" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "G" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" has the effort 5
    And the story "B" has the effort 5
    And the story "C" has the effort 3
    And the story "D" has the effort 5
    And the story "E" has the effort 3
    And the story "F" has the effort 8
    And the story "G" has the effort 1
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:KAN/R1}/auto-plan" with body
      """
      {"plannedVelocity": 10}
      """
    Then the response status is 200
    And the response field "$" has 5 items
    And the response field "$[0].name" is "A"
    And the response field "$[0].state" is "PLANNED"
    And the response field "$[4].name" is "E"
    And the story "A" is in the sprint "S2"
    And the story "B" is in the sprint "S2"
    And the story "C" is in the sprint "S3"
    And the story "D" is in the sprint "S3"
    And the story "E" is in the sprint "S4"
    And the story "F" is in no sprint
    And the story "G" is in no sprint
    And the story "C" has the rank 1
    And the story "D" has the rank 2
    And the story "F" has the rank 1
    And the sprint "S1" has the capacity 0
    And the sprint "S2" has the capacity 10
    And the sprint "S3" has the capacity 8
    And the sprint "S4" has the capacity 3

  Scenario: The effort already planned in a waiting sprint counts toward the planned velocity
    Given the story "X" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "X" has the effort 8
    And the story "A" has the effort 3
    And the story "B" has the effort 2
    And the story "X" is planned in the sprint "S2"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:KAN/R1}/auto-plan" with body
      """
      {"plannedVelocity": 10}
      """
    Then the response status is 200
    And the story "A" is in the sprint "S3"
    And the story "B" is in the sprint "S3"
    And the story "X" is in the sprint "S2"

  Scenario: A story planned earlier in the run satisfies the dependency of a later one
    Given the story "Base" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Next" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Base" has the effort 3
    And the story "Next" has the effort 3
    And the story "Next" depends on the story "Base"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:KAN/R1}/auto-plan" with body
      """
      {"plannedVelocity": 3}
      """
    Then the response status is 200
    And the story "Base" is in the sprint "S2"
    And the story "Next" is in the sprint "S3"

  Scenario: A story whose dependency is not planned is skipped
    Given the story "Idea" exists in project "KAN" created by "tm" with state SUGGESTED
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" depends on the story "Idea"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:KAN/R1}/auto-plan" with body
      """
      {"plannedVelocity": 10}
      """
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].name" is "B"
    And the story "A" is in no sprint

  Scenario: A release without a waiting sprint plans nothing
    Given the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:KAN/R2}/auto-plan" with body
      """
      {"plannedVelocity": 10}
      """
    Then the response status is 200
    And the response field "$" has 0 items
    And the story "A" is in no sprint

  Scenario: A done release is neither auto planned nor unplanned
    Given the release "R0" exists in project "KAN" from "2029-01-01" to "2029-12-31" with state DONE
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:KAN/R0}/auto-plan" with body
      """
      {"plannedVelocity": 10}
      """
    Then the response status is 409
    And the response field "$.code" is "INVALID_RELEASE_STATE"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:KAN/R0}/unplan-all"
    Then the response status is 409
    And the response field "$.code" is "INVALID_RELEASE_STATE"

  Scenario: A release of another project is not found
    Given the user "bob" exists
    And the project "OTHER" exists with owner "bob"
    And the release "R9" exists in project "OTHER" from "2030-01-01" to "2030-03-31" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:OTHER/R9}/auto-plan" with body
      """
      {"plannedVelocity": 10}
      """
    Then the response status is 404
    And the response field "$.code" is "RELEASE_NOT_FOUND"

  Scenario: Unplanning a release empties its waiting sprints into the top of the backlog, in release order
    Given the story "X" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "C" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Left" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "X" is planned in the sprint "S1"
    And the story "A" is planned in the sprint "S2"
    And the story "B" is planned in the sprint "S2"
    And the story "C" is planned in the sprint "S3"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:KAN/R1}/unplan-all"
    Then the response status is 200
    And the response field "$" has 3 items
    And the story "A" is in no sprint
    And the story "A" has the state ESTIMATED
    And the story "A" has the rank 1
    And the story "B" has the rank 2
    And the story "C" has the rank 3
    And the story "Left" has the rank 4
    And the story "X" is in the sprint "S1"
    And the sprint "S2" has the capacity 0
    And the sprint "S3" has the capacity 0

  Scenario: Unplanning a release is refused while a later release depends on its stories
    Given the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the sprint "T1" exists in the release "R2" from "2030-04-01" to "2030-04-14" with state WAIT
    And the story "Base" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Next" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Next" depends on the story "Base"
    And the story "Base" is planned in the sprint "S2"
    And the story "Next" is planned in the sprint "T1"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:KAN/R1}/unplan-all"
    Then the response status is 409
    And the response field "$.code" is "DEPENDENT_STORY_PLANNED"
    And the story "Base" is in the sprint "S2"
