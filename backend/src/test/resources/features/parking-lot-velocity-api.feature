Feature: Parking lot and project velocity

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
    And the feature "Checkout" exists in project "KAN"
    And the feature "Billing" exists in project "KAN"
    And the feature "Empty" exists in project "KAN"
    And the story "A" exists in project "KAN" created by "sm" with state ESTIMATED
    And the story "A" has the effort 5
    And the story "A" belongs to the feature "Checkout"
    And the story "A" is planned in the sprint "S1"
    And the story "B" exists in project "KAN" created by "sm" with state ESTIMATED
    And the story "B" has the effort 3
    And the story "B" belongs to the feature "Checkout"
    And the story "B" is planned in the sprint "S1"
    And the story "C" exists in project "KAN" created by "sm" with state ESTIMATED
    And the story "C" belongs to the feature "Checkout"
    And the story "D" exists in project "KAN" created by "sm" with state ESTIMATED
    And the story "D" belongs to the feature "Billing"
    And the story "D" is planned in the sprint "S3"
    And the client is logged in as "sm"
    And today is "2030-01-01"
    And the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/done"

  Scenario: The project parking lot counts every story of a feature, least complete first
    Given the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/parking-lot"
    Then the response status is 200
    And the response field "$.releaseId" is null
    And the response field "$.features" has 2 items
    And the response field "$.features[0].name" is "Billing"
    And the response field "$.features[0].stories" is the number 1
    And the response field "$.features[0].doneStories" is the number 0
    And the response field "$.features[0].percent" is the number 0
    And the response field "$.features[0].color" is "#0067e8"
    And the response field "$.features[1].featureId" is the id "{feature:Checkout}"
    And the response field "$.features[1].stories" is the number 3
    And the response field "$.features[1].doneStories" is the number 1
    And the response field "$.features[1].percent" is the number 33.3

  Scenario: The release parking lot counts the stories planned in the release, a feature done is at 100 %
    Given the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:B}/done"
    Then the response status is 200
    Given the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R1}/parking-lot"
    Then the response status is 200
    And the response field "$.releaseId" is the id "{release:R1}"
    And the response field "$.features" has 1 items
    And the response field "$.features[0].name" is "Checkout"
    And the response field "$.features[0].stories" is the number 2
    And the response field "$.features[0].doneStories" is the number 2
    And the response field "$.features[0].percent" is the number 100
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R2}/parking-lot"
    Then the response status is 200
    And the response field "$.features" has 1 items
    And the response field "$.features[0].name" is "Billing"

  Scenario: A closed sprint adds a point to the project velocity
    Given the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/velocity"
    Then the response status is 200
    And the response field "$.sprints" has 0 items
    Given the client is logged in as "sm"
    And today is "2030-01-14"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/close"
    Then the response status is 200
    Given the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/velocity"
    Then the response status is 200
    And the response field "$.sprints" has 1 items
    And the response field "$.sprints[0].sprintId" is the id "{sprint:S1}"
    And the response field "$.sprints[0].number" is the number 1
    And the response field "$.sprints[0].releaseId" is the id "{release:R1}"
    And the response field "$.sprints[0].releaseName" is "R1"
    And the response field "$.sprints[0].startDate" is "2030-01-01"
    And the response field "$.sprints[0].capacity" is the number 8
    And the response field "$.sprints[0].velocity" is the number 5

  Scenario Outline: Reading the parking lot and the project velocity
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/parking-lot"
    Then the response status is <status>
    When the client calls GET "/api/v1/projects/{project:KAN}/velocity"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | sh    | 200    |
      | out   | 404    |

  Scenario: The release parking lot of another project is not found
    Given the project "OTH" exists with owner "alice"
    And the release "RO" exists in project "OTH" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:RO}/parking-lot"
    Then the response status is 404
    And the response field "$.code" is "RELEASE_NOT_FOUND"

  Scenario: A Kanban project has no parking lot nor velocity
    Given the project "KB" exists with owner "alice"
    And the project "KB" is of type KANBAN
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KB}/parking-lot"
    Then the response status is 409
    And the response field "$.code" is "PROJECT_TYPE_MISMATCH"
    When the client calls GET "/api/v1/projects/{project:KB}/velocity"
    Then the response status is 409
