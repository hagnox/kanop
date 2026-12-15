Feature: Shift a story to the next sprint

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
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" has the effort 3
    And the story "Signup" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Signup" has the effort 2

  Scenario: A started story moves to the top of the next sprint and is planned again
    Given the story "Login" is started in the sprint "S1"
    And the story "Signup" is planned in the sprint "S2"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/shift-to-next"
    Then the response status is 200
    And the response field "$.sprintId" is the id "{sprint:S2}"
    And the response field "$.state" is "PLANNED"
    And the response field "$.rank" is the number 1

  Scenario: The last sprint has no next sprint
    Given the story "Signup" is planned in the sprint "S2"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Signup}/shift-to-next"
    Then the response status is 409
    And the response field "$.code" is "NO_NEXT_SPRINT"

  Scenario: A story outside a sprint cannot be shifted
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/shift-to-next"
    Then the response status is 409
    And the response field "$.code" is "INVALID_STORY_STATE"

  Scenario Outline: Shifting a story
    Given the story "Login" is planned in the sprint "S1"
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/shift-to-next"
    Then the response status is <status>

    Examples:
      | user  | status |
      | po    | 200    |
      | alice | 200    |
      | tm    | 403    |
      | out   | 404    |
