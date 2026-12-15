Feature: Item history API

  Background:
    Given the user "alice" exists
    And the user "po" exists with first name "Paula" and last name "Owner"
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And the project "KAN" has the tags "Java"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"

  Scenario: Creating, editing, accepting and commenting a story are recorded newest first
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "type": "USER_STORY", "businessValue": 3}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login page", "type": "USER_STORY", "businessValue": 3, "tags": ["Java"]}
      """
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login page}/accept"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login page}/comments" with body
      """
      {"body": "Looks good"}
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login page}/activities"
    Then the response status is 200
    And the response field "$[0].code" is "COMMENTED"
    And the response field "$[1].code" is "STATE"
    And the response field "$[1].oldValue" is "SUGGESTED"
    And the response field "$[1].newValue" is "ACCEPTED"
    And the response field "$[2].code" is "UPDATED"
    And the response field "$[2].field" is "tags"
    And the response field "$[2].newValue" is "Java"
    And the response field "$[3].field" is "name"
    And the response field "$[3].oldValue" is "Login"
    And the response field "$[3].newValue" is "Login page"
    And the response field "$[3].user.firstName" is "Paula"
    And the response field "$[4].code" is "CREATED"
    And the response field "$" has 5 items

  Scenario: A name that reads as a number is compared as text
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "1.0", "type": "USER_STORY"}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:1.0}" with body
      """
      {"name": "1", "type": "USER_STORY"}
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:1}/activities"
    Then the response field "$[0].field" is "name"
    And the response field "$[0].oldValue" is "1.0"
    And the response field "$[0].newValue" is "1"

  Scenario: Saving without a change records nothing
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "type": "USER_STORY"}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login", "type": "USER_STORY"}
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/activities"
    Then the response field "$" has 1 items
    And the response field "$[0].code" is "CREATED"

  Scenario Outline: Reading a history
    Given the story "Login" exists in project "KAN" created by "tm"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/activities"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | tm   | 200    |
      | sh   | 200    |
      | out  | 404    |

  Scenario: An anonymous client cannot read a history
    Given the story "Login" exists in project "KAN" created by "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/activities"
    Then the response status is 401
