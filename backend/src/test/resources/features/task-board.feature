Feature: Task board

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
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

  Scenario: The sprint board is ordered by story rank, type, state and rank
    Given the task "Search todo" exists in the story "Search" with state TODO and estimation 1
    And the task "Login done" exists in the story "Login" with state DONE and estimation 0
    And the task "Login busy" exists in the story "Login" with state IN_PROGRESS and estimation 2
    And the task "Login todo 2" exists in the story "Login" with state TODO and estimation 3
    And the task "Login todo 1" exists in the story "Login" with state TODO and estimation 4
    And the URGENT task "Urgent todo" exists in the sprint "S1" with state TODO and estimation 5
    And the RECURRENT task "Recurrent todo" exists in the sprint "S1" with state TODO and estimation 6
    And the task "Login todo 1" is assigned to "tm"
    And the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks"
    Then the response status is 200
    And the response field "$" has 7 items
    And the response field "$[0].name" is "Login todo 2"
    And the response field "$[1].name" is "Login todo 1"
    And the response field "$[2].name" is "Login busy"
    And the response field "$[3].name" is "Login done"
    And the response field "$[4].name" is "Search todo"
    And the response field "$[5].name" is "Recurrent todo"
    And the response field "$[6].name" is "Urgent todo"
    And the response field "$[1].responsible.username" is "tm"
    And the response field "$[0].responsible" is null
    And the response field "$[0].storyId" is the id "{story:Login}"
    And the response field "$[0].sprintId" is the id "{sprint:S1}"
    And the response field "$[5].storyId" is null

  Scenario: A story that becomes done moves its tasks to the end of the board
    Given the task "Login only" exists in the story "Login" with state IN_PROGRESS and estimation 2
    And the task "Search todo" exists in the story "Search" with state TODO and estimation 1
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login only}/state" with body
      """
      {"state": "DONE"}
      """
    And the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks"
    Then the response field "$[0].name" is "Search todo"
    And the response field "$[1].name" is "Login only"
    And the response field "$[1].state" is "DONE"

  Scenario: The board only lists the tasks of the requested sprint
    Given the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the story "Later" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Later" is planned in the sprint "S2"
    And the task "Later task" exists in the story "Later" with state TODO and estimation 2
    And the task "Login task" exists in the story "Login" with state TODO and estimation 2
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks"
    Then the response field "$" has 1 items
    And the response field "$[0].name" is "Login task"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S2}/tasks"
    Then the response field "$" has 1 items
    And the response field "$[0].name" is "Later task"

  Scenario: An empty sprint has an empty board
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks"
    Then the response status is 200
    And the response field "$" has 0 items

  Scenario: The tasks of a story are listed by column then rank
    Given the task "Done" exists in the story "Login" with state DONE and estimation 0
    And the task "Busy" exists in the story "Login" with state IN_PROGRESS and estimation 2
    And the task "Todo 1" exists in the story "Login" with state TODO and estimation 1
    And the task "Todo 2" exists in the story "Login" with state TODO and estimation 1
    And the task "Search todo" exists in the story "Search" with state TODO and estimation 1
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/tasks"
    Then the response field "$" has 4 items
    And the response field "$[0].name" is "Todo 1"
    And the response field "$[1].name" is "Todo 2"
    And the response field "$[2].name" is "Busy"
    And the response field "$[3].name" is "Done"

  Scenario: The board of a sprint of another project is not found
    Given the project "OTH" exists with owner "alice"
    And the release "ORel" exists in project "OTH" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "OSprint" exists in the release "ORel" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:OSprint}/tasks"
    Then the response status is 404
    And the response field "$.code" is "SPRINT_NOT_FOUND"
    When the client calls GET "/api/v1/projects/{project:OTH}/sprints/{sprint:S1}/tasks"
    Then the response status is 404
    And the response field "$.code" is "SPRINT_NOT_FOUND"

  Scenario: The tasks of a story of another project are not found
    Given the project "OTH" exists with owner "alice"
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:OTH}/stories/{story:Login}/tasks"
    Then the response status is 404
    And the response field "$.code" is "STORY_NOT_FOUND"

  Scenario: The board stays readable in an archived project and in a done sprint
    Given the sprint "Past" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state DONE
    And the URGENT task "Old urgent" exists in the sprint "Past" with state DONE and estimation 0
    And the task "Login task" exists in the story "Login" with state TODO and estimation 2
    And the project "KAN" is archived
    And the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:Past}/tasks"
    Then the response status is 200
    And the response field "$[0].name" is "Old urgent"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks"
    Then the response status is 200
    And the response field "$[0].name" is "Login task"

  Scenario: Remaining times stay consistent through the board operations
    Given the task "Design" exists in the story "Login" with state TODO and estimation 4
    And the task "Build" exists in the story "Login" with state TODO and estimation 6
    And the task "Test" exists in the story "Search" with state TODO and estimation 2
    And the URGENT task "Hotfix" exists in the sprint "S1" with state TODO and estimation 1
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}"
    Then the response field "$.remainingTime" is the number 13
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Design}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Design}/estimation" with body
      """
      {"estimation": 1}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Build}/state" with body
      """
      {"state": "DONE"}
      """
    And the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks" with body
      """
      {"name": "Extra", "type": "RECURRENT", "estimation": 0.5}
      """
    And the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}"
    Then the response field "$.remainingTime" is the number 1
    And the response field "$.taskCount" is the number 2
    And the response field "$.doneTaskCount" is the number 1
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Search}"
    Then the response field "$.remainingTime" is the number 2
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}"
    Then the response field "$.remainingTime" is the number 4.5
