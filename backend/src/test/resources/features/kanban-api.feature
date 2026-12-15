Feature: Kanban API

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And the project "KAN" is of type KANBAN
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" has the effort 3
    And the story "Idea" exists in project "KAN" created by "tm"
    And the client is logged in as "sm"
    And the client calls GET "/api/v1/projects/{project:KAN}/board-columns?board=KANBAN"

  Scenario Outline: Reading the Kanban stories
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/kanban/stories"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | tm   | 200    |
      | sh   | 200    |
      | out  | 404    |

  Scenario: The board lists accepted stories outside sprints, not the sandbox
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/kanban/stories"
    Then the response field "$" has 1 items
    And the response field "$[0].name" is "Login"

  Scenario: A story goes in progress, done, and back to do through the columns
    Given the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/kanban/stories/{story:Login}" with body
      """
      {"columnId": {kanban:In progress}}
      """
    Then the response status is 200
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.kanbanColumnId" is the id "{kanban:In progress}"
    When the client calls PUT "/api/v1/projects/{project:KAN}/kanban/stories/{story:Login}" with body
      """
      {"columnId": {kanban:Done}}
      """
    Then the response field "$.state" is "DONE"
    And the response field "$.doneAt" is not null
    When the client calls PUT "/api/v1/projects/{project:KAN}/kanban/stories/{story:Login}" with body
      """
      {"columnId": {kanban:To do}}
      """
    Then the response field "$.state" is "ESTIMATED"
    And the response field "$.doneAt" is null

  Scenario: Starting a story renumbers the backlog and moving it back to do puts it on top
    Given the story "Other" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/kanban/stories/{story:Login}" with body
      """
      {"columnId": {kanban:In progress}}
      """
    Then the response status is 200
    And the backlog of project "KAN" is ranked "Other"
    When the client calls PUT "/api/v1/projects/{project:KAN}/kanban/stories/{story:Login}" with body
      """
      {"columnId": {kanban:To do}}
      """
    Then the response status is 200
    And the backlog of project "KAN" is ranked "Login, Other"

  Scenario: A custom column keeps the category state and its WIP limit is enforced
    Given the client calls POST "/api/v1/projects/{project:KAN}/board-columns?board=KANBAN" with body
      """
      {"name": "Review", "category": "IN_PROGRESS", "wipLimit": 1}
      """
    And the story "Other" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/kanban/stories/{story:Login}" with body
      """
      {"columnId": {kanban:Review}}
      """
    Then the response status is 200
    And the response field "$.state" is "IN_PROGRESS"
    When the client calls PUT "/api/v1/projects/{project:KAN}/kanban/stories/{story:Other}" with body
      """
      {"columnId": {kanban:Review}}
      """
    Then the response status is 409
    And the response field "$.code" is "WIP_LIMIT_REACHED"

  Scenario: Sandbox stories and stakeholders cannot move on the board
    Given the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/kanban/stories/{story:Idea}" with body
      """
      {"columnId": {kanban:In progress}}
      """
    Then the response status is 409
    And the response field "$.code" is "INVALID_STORY_STATE"
    Given the client is logged in as "sh"
    When the client calls PUT "/api/v1/projects/{project:KAN}/kanban/stories/{story:Login}" with body
      """
      {"columnId": {kanban:In progress}}
      """
    Then the response status is 403

  Scenario: A Scrum column is not a Kanban column
    Given the client is logged in as "sm"
    And the client calls GET "/api/v1/projects/{project:KAN}/board-columns?board=SCRUM"
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/kanban/stories/{story:Login}" with body
      """
      {"columnId": {scrum:Done}}
      """
    Then the response status is 404
    And the response field "$.code" is "COLUMN_NOT_FOUND"
