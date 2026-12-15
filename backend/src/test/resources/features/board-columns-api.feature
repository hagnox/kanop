Feature: Board columns API

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"

  Scenario Outline: Every board starts with one column per category
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/board-columns?board=<board>"
    Then the response status is 200
    And the response field "$" has 3 items
    And the response field "$[0].name" is "To do"
    And the response field "$[0].category" is "TODO"
    And the response field "$[1].category" is "IN_PROGRESS"
    And the response field "$[2].category" is "DONE"

    Examples:
      | user | board  |
      | tm   | SCRUM  |
      | sh   | KANBAN |

  Scenario: Columns of a private project are hidden from outsiders
    Given the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/board-columns?board=SCRUM"
    Then the response status is 404

  Scenario: An anonymous client cannot read the columns
    When the client calls GET "/api/v1/projects/{project:KAN}/board-columns?board=SCRUM"
    Then the response status is 401

  Scenario: The Scrum Master adds a Test column that stays with the in progress columns
    Given the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/board-columns?board=SCRUM" with body
      """
      {"name": "Test", "category": "IN_PROGRESS", "wipLimit": 3}
      """
    Then the response status is 201
    And the response field "$.position" is the number 3
    When the client calls GET "/api/v1/projects/{project:KAN}/board-columns?board=SCRUM"
    Then the response field "$" has 4 items
    And the response field "$[1].name" is "In progress"
    And the response field "$[2].name" is "Test"
    And the response field "$[2].wipLimit" is the number 3
    And the response field "$[3].name" is "Done"

  Scenario Outline: Only the Scrum Master and the owner configure columns
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/board-columns?board=KANBAN" with body
      """
      {"name": "Review", "category": "IN_PROGRESS"}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 201    |
      | sm    | 201    |
      | po    | 403    |
      | tm    | 403    |
      | sh    | 403    |

  Scenario: Column names are unique per board, ignoring case
    Given the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/board-columns?board=SCRUM" with body
      """
      {"name": "DONE", "category": "DONE"}
      """
    Then the response status is 409
    And the response field "$.code" is "COLUMN_NAME_TAKEN"

  Scenario: The last column of a category cannot be deleted or moved to another category
    Given the client is logged in as "sm"
    And the client calls GET "/api/v1/projects/{project:KAN}/board-columns?board=SCRUM"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/board-columns/{scrum:Done}"
    Then the response status is 409
    And the response field "$.code" is "LAST_COLUMN_OF_CATEGORY"
    When the client calls PUT "/api/v1/projects/{project:KAN}/board-columns/{scrum:Done}" with body
      """
      {"name": "Done", "category": "TODO"}
      """
    Then the response status is 409

  Scenario: A column is renamed, moved inside its category and deleted
    Given the client is logged in as "sm"
    And the client calls POST "/api/v1/projects/{project:KAN}/board-columns?board=SCRUM" with body
      """
      {"name": "Test", "category": "IN_PROGRESS"}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/board-columns/{scrum:Test}/position" with body
      """
      {"rank": 1}
      """
    Then the response status is 200
    And the response field "$[1].name" is "Test"
    And the response field "$[2].name" is "In progress"
    When the client calls PUT "/api/v1/projects/{project:KAN}/board-columns/{scrum:Test}" with body
      """
      {"name": "QA", "category": "IN_PROGRESS"}
      """
    Then the response status is 200
    And the response field "$.name" is "QA"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/board-columns/{scrum:QA}"
    Then the response status is 204

  Scenario: Moving a task to a custom column keeps its state category
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" has the effort 5
    And the story "Login" is started in the sprint "S1"
    And the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client is logged in as "sm"
    And the client calls POST "/api/v1/projects/{project:KAN}/board-columns?board=SCRUM" with body
      """
      {"name": "Test", "category": "IN_PROGRESS"}
      """
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "TODO", "columnId": {scrum:Test}}
      """
    Then the response status is 200
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.columnId" is the id "{scrum:Test}"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "IN_PROGRESS", "columnId": {scrum:In progress}}
      """
    Then the response status is 200
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.columnId" is the id "{scrum:In progress}"
