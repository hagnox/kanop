Feature: Task board moves between rows

  Background:
    Given the user "alice" exists
    And the user "tm" exists
    And the user "sh" exists
    And the project "KAN" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" has the effort 5
    And the story "Login" is started in the sprint "S1"
    And the story "Search" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Search" has the effort 3
    And the story "Search" is started in the sprint "S1"
    And the task "Login one" exists in the story "Login" with state TODO and estimation 1
    And the task "Login two" exists in the story "Login" with state TODO and estimation 2
    And the task "Search one" exists in the story "Search" with state TODO and estimation 3
    And the client is logged in as "tm"

  Scenario: A task moves into another story row at a rank and both rows are renumbered
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/state" with body
      """
      {"state": "TODO", "storyId": {story:Search}, "rank": 1}
      """
    Then the response status is 200
    And the response field "$.storyId" is the id "{story:Search}"
    And the response field "$.type" is "STORY"
    And the response field "$.rank" is the number 1
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Search}/tasks"
    Then the response field "$" has 2 items
    And the response field "$[0].name" is "Login one"
    And the response field "$[1].name" is "Search one"
    And the response field "$[1].rank" is the number 2
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/tasks"
    Then the response field "$" has 1 items
    And the response field "$[0].name" is "Login two"
    And the response field "$[0].rank" is the number 1

  Scenario: A story task moves into the urgent lane
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/state" with body
      """
      {"state": "TODO", "type": "URGENT"}
      """
    Then the response status is 200
    And the response field "$.type" is "URGENT"
    And the response field "$.storyId" is null
    And the response field "$.sprintId" is the id "{sprint:S1}"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/tasks"
    Then the response field "$" has 1 items
    And the response field "$[0].rank" is the number 1

  Scenario: A recurrent task moves into a story row and changes state in the same move
    Given the RECURRENT task "Standup" exists in the sprint "S1" with state TODO and estimation 1
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Standup}/state" with body
      """
      {"state": "IN_PROGRESS", "storyId": {story:Login}}
      """
    Then the response status is 200
    And the response field "$.type" is "STORY"
    And the response field "$.storyId" is the id "{story:Login}"
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.inProgressAt" is not null

  Scenario: A move into another row appears in the task history
    Given the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/state" with body
      """
      {"state": "TODO", "type": "URGENT"}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/state" with body
      """
      {"state": "TODO", "storyId": {story:Search}}
      """
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/activities"
    Then the response status is 200
    And the response field "$[0].field" is "storyId"
    And the response field "$[1].field" is "type"
    And the response field "$[1].oldValue" is "URGENT"
    And the response field "$[1].newValue" is "STORY"

  Scenario: A task cannot move into a story of another sprint
    Given the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the story "Later" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Later" has the effort 2
    And the story "Later" is planned in the sprint "S2"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/state" with body
      """
      {"state": "TODO", "storyId": {story:Later}}
      """
    Then the response status is 409
    And the response field "$.code" is "STORY_NOT_IN_SPRINT"

  Scenario: A task cannot move into a done story
    Given the story "Finished" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Finished" has the effort 1
    And the story "Finished" is done in the sprint "S1"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/state" with body
      """
      {"state": "TODO", "storyId": {story:Finished}}
      """
    Then the response status is 409
    And the response field "$.code" is "STORY_DONE"

  Scenario: A task of a done sprint cannot move
    Given the sprint "S0" exists in the release "R1" from "2029-12-01" to "2029-12-14" with state DONE
    And the URGENT task "Old" exists in the sprint "S0" with state TODO and estimation 1
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Old}/state" with body
      """
      {"state": "TODO", "type": "RECURRENT"}
      """
    Then the response status is 409
    And the response field "$.code" is "SPRINT_DONE"

  Scenario: A move cannot target a story and a lane at once, nor the story type
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/state" with body
      """
      {"state": "TODO", "storyId": {story:Search}, "type": "URGENT"}
      """
    Then the response status is 400
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/state" with body
      """
      {"state": "TODO", "type": "STORY"}
      """
    Then the response status is 400

  Scenario: A stakeholder cannot move a task between rows
    Given the client is logged in as "sh"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/state" with body
      """
      {"state": "TODO", "type": "URGENT"}
      """
    Then the response status is 403

  Scenario: Moving a task between rows is Scrum only
    Given the project "KAN" is of type KANBAN
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/state" with body
      """
      {"state": "TODO", "type": "URGENT"}
      """
    Then the response status is 409
    And the response field "$.code" is "PROJECT_TYPE_MISMATCH"
