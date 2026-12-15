Feature: Story copy, split and conversion API

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And the project "KAN" has the tags "Java"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the story "Login" exists in project "KAN" created by "tm"

  Scenario: Copying a story creates name_1 in the sandbox with its acceptance tests
    Given the acceptance test "Wrong password" exists for the story "Login"
    And the client is logged in as "po"
    And the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login", "type": "USER_STORY", "businessValue": 4, "tags": ["Java"]}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/copy"
    Then the response status is 201
    And the response field "$.name" is "Login_1"
    And the response field "$.state" is "SUGGESTED"
    And the response field "$.origin" is "Login"
    And the response field "$.businessValue" is the number 4
    And the response field "$.tags[0]" is "Java"
    And the response field "$.acceptanceTestCount" is the number 1
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/copy"
    Then the response field "$.name" is "Login_2"

  Scenario Outline: Copying a story
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/copy"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 201    |
      | tm   | 201    |
      | sh   | 403    |
      | out  | 404    |

  Scenario: Splitting an estimated story shares its effort and keeps the parts next to it
    Given the story "Signup" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Profile" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Profile" has the effort 8
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Profile}/split" with body
      """
      {"names": ["Profile view", "Profile edit"]}
      """
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[0].name" is "Profile view"
    And the response field "$[0].effort" is the number 4
    And the response field "$[1].name" is "Profile edit"
    And the response field "$[1].state" is "ESTIMATED"
    And the response field "$[1].effort" is the number 4
    And the response field "$[1].origin" is "Profile"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories?bucket=BACKLOG"
    Then the response field "$[1].name" is "Profile view"
    And the response field "$[2].name" is "Profile edit"

  Scenario: Splitting needs two names and an unplanned story, by the product owner
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/split" with body
      """
      {"names": ["Only one"]}
      """
    Then the response status is 400
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/split" with body
      """
      {"names": ["Login A", "Login B"]}
      """
    Then the response status is 403

  Scenario: Turning a sandbox story into a feature keeps its comments and attachments and deletes the story
    Given the comment "Worth a feature" exists on the story "Login" by "tm"
    And the file "spec.pdf" is attached to the story "Login"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/turn-into-feature"
    Then the response status is 201
    And the response field "$.name" is "Login"
    And the response field "$.attachmentCount" is the number 1
    And the feature "Login" has 1 attached file
    When the client calls GET "/api/v1/projects/{project:KAN}/features/{feature:Login}/comments"
    Then the response field "$[0].body" is "Worth a feature"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories?bucket=SANDBOX"
    Then the response field "$" has 0 items

  Scenario: Only a sandbox story turns into a feature or a task
    Given the story "Accepted" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Accepted}/turn-into-feature"
    Then the response status is 409
    And the response field "$.code" is "INVALID_STORY_STATE"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Accepted}/turn-into-task"
    Then the response status is 409

  Scenario: Turning a story into a task needs a running sprint
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/turn-into-task"
    Then the response status is 409
    And the response field "$.code" is "SPRINT_NOT_IN_PROGRESS"

  Scenario: Turning a story into an urgent task of the running sprint
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the comment "Do it now" exists on the story "Login" by "tm"
    And the file "spec.pdf" is attached to the story "Login"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/turn-into-task"
    Then the response status is 201
    And the response field "$.name" is "Login"
    And the response field "$.attachmentCount" is the number 1
    And the task "Login" has 1 attached file
    And the response field "$.type" is "URGENT"
    And the response field "$.state" is "TODO"
    And the response field "$.sprintId" is the id "{sprint:S1}"
    When the client calls GET "/api/v1/projects/{project:KAN}/tasks/{task:Login}/comments"
    Then the response field "$[0].body" is "Do it now"

  Scenario Outline: Turning a story into a feature
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/turn-into-feature"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 201    |
      | tm   | 403    |
      | sh   | 403    |
      | out  | 404    |
