Feature: Moving a task to another story of the project

  Background:
    Given the user "alice" exists
    And the user "tm" exists
    And the user "sh" exists
    And the project "KAN" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" has the effort 5
    And the story "Login" is started in the sprint "S1"
    And the story "Search" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Search" has the effort 3
    And the story "Search" is started in the sprint "S1"
    And the story "Later" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Later" has the effort 2
    And the story "Later" is planned in the sprint "S2"
    And the task "Login one" exists in the story "Login" with state IN_PROGRESS and estimation 2
    And the task "Login two" exists in the story "Login" with state IN_PROGRESS and estimation 1
    And the task "Later one" exists in the story "Later" with state TODO and estimation 3
    And the client is logged in as "tm"

  Scenario: A task moves to a story of a later sprint, back to do, with its notes and remaining time
    Given the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}" with body
      """
      {"name": "Login one", "notes": "Keep the session cookie", "estimation": 2}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/story" with body
      """
      {"storyId": {story:Later}}
      """
    Then the response status is 200
    And the response field "$.storyId" is the id "{story:Later}"
    And the response field "$.state" is "TODO"
    And the response field "$.notes" is "Keep the session cookie"
    And the task "Login one" has the estimation 2.0
    And the task "Login one" is in the sprint "S2"
    And the task "Login one" has the rank 2
    And the task "Login two" has the rank 1
    When the client calls GET "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/activities"
    Then the response field "$[0].field" is "storyId"

  Scenario: A task keeps its state when it moves to another story of the running sprint
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/story" with body
      """
      {"storyId": {story:Search}}
      """
    Then the response status is 200
    And the response field "$.state" is "IN_PROGRESS"
    And the task "Login one" is in the sprint "S1"
    And the task "Login one" has the rank 1

  Scenario: A task moves to a story that is not planned yet
    Given the story "Someday" exists in project "KAN" created by "tm" with state ACCEPTED
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/story" with body
      """
      {"storyId": {story:Someday}}
      """
    Then the response status is 200
    And the task "Login one" has no sprint
    And the task "Login one" has the state TODO

  Scenario: An urgent task moves under a story
    Given the URGENT task "Hotfix" exists in the sprint "S1" with state TODO and estimation 1
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Hotfix}/story" with body
      """
      {"storyId": {story:Search}}
      """
    Then the response status is 200
    And the response field "$.type" is "STORY"
    And the response field "$.storyId" is the id "{story:Search}"

  Scenario: A recurrent task moves under a story
    Given the RECURRENT task "Daily check" exists in the sprint "S1" with state TODO and estimation 1
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Daily check}/story" with body
      """
      {"storyId": {story:Login}}
      """
    Then the response status is 200
    And the response field "$.type" is "STORY"
    And the task "Daily check" is in the sprint "S1"

  Scenario: The story a move leaves with only done tasks is done
    Given the task "Search done" exists in the story "Search" with state DONE and estimation 0
    And the task "Search open" exists in the story "Search" with state TODO and estimation 1
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Search open}/story" with body
      """
      {"storyId": {story:Later}}
      """
    Then the response status is 200
    And the story "Search" has the state DONE

  Scenario: The story a move leaves without tasks stays in progress
    Given the task "Search only" exists in the story "Search" with state TODO and estimation 1
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Search only}/story" with body
      """
      {"storyId": {story:Later}}
      """
    Then the response status is 200
    And the story "Search" has the state IN_PROGRESS

  Scenario: In a Kanban project a task keeps its state
    Given the project "KB" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KB"
    And the story "Flow one" exists in project "KB" created by "tm" with state ACCEPTED
    And the story "Flow two" exists in project "KB" created by "tm" with state ACCEPTED
    And the project "KB" is of type KANBAN
    And the task "Flow task" exists in the story "Flow one" with state IN_PROGRESS and estimation 2
    When the client calls PUT "/api/v1/projects/{project:KB}/tasks/{task:Flow task}/story" with body
      """
      {"storyId": {story:Flow two}}
      """
    Then the response status is 200
    And the response field "$.state" is "IN_PROGRESS"
    And the task "Flow task" has no sprint

  Scenario: In a Kanban project a task moved under a story off the board is back to do
    Given the project "KB" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KB"
    And the story "Flow one" exists in project "KB" created by "tm" with state ACCEPTED
    And the story "Idea" exists in project "KB" created by "tm" with state SUGGESTED
    And the project "KB" is of type KANBAN
    And the task "Flow task" exists in the story "Flow one" with state IN_PROGRESS and estimation 2
    When the client calls PUT "/api/v1/projects/{project:KB}/tasks/{task:Flow task}/story" with body
      """
      {"storyId": {story:Idea}}
      """
    Then the response status is 200
    And the response field "$.state" is "TODO"
    And the task "Flow task" has no sprint

  Scenario: A team member cannot move a task held by someone else, as on the board
    Given the task "Login one" is assigned to "alice"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/story" with body
      """
      {"storyId": {story:Later}}
      """
    Then the response status is 403
    And the task "Login one" has the state IN_PROGRESS

  Scenario: A team member moves the task they hold
    Given the task "Login one" is assigned to "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/story" with body
      """
      {"storyId": {story:Later}}
      """
    Then the response status is 200
    And the response field "$.storyId" is the id "{story:Later}"

  Scenario: The Scrum Master moves a task held by someone else
    Given the user "sm" exists
    And "sm" is SCRUM_MASTER of project "KAN"
    And the task "Login one" is assigned to "tm"
    And the client is logged in as "sm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/story" with body
      """
      {"storyId": {story:Later}}
      """
    Then the response status is 200
    And the response field "$.storyId" is the id "{story:Later}"

  Scenario: A done task cannot move
    Given the task "Finished" exists in the story "Login" with state DONE and estimation 0
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Finished}/story" with body
      """
      {"storyId": {story:Search}}
      """
    Then the response status is 409
    And the response field "$.code" is "INVALID_TASK_STATE"

  Scenario: A task cannot move to a done story
    Given the story "Shipped" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Shipped" has the effort 1
    And the story "Shipped" is done in the sprint "S1"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/story" with body
      """
      {"storyId": {story:Shipped}}
      """
    Then the response status is 409
    And the response field "$.code" is "STORY_DONE"

  Scenario: A task cannot move to a story of another project
    Given the project "OTHER" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "OTHER"
    And the story "Elsewhere" exists in project "OTHER" created by "tm" with state ACCEPTED
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/story" with body
      """
      {"storyId": {story:Elsewhere}}
      """
    Then the response status is 404
    And the response field "$.code" is "STORY_NOT_FOUND"

  Scenario: A task of another project is not found
    Given the project "OTHER" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "OTHER"
    And the story "Elsewhere" exists in project "OTHER" created by "tm" with state ACCEPTED
    And the task "Elsewhere one" exists in the story "Elsewhere" with state TODO and estimation 1
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Elsewhere one}/story" with body
      """
      {"storyId": {story:Later}}
      """
    Then the response status is 404
    And the response field "$.code" is "TASK_NOT_FOUND"

  Scenario: A task cannot move in an archived project
    Given the project "KAN" is archived
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/story" with body
      """
      {"storyId": {story:Later}}
      """
    Then the response status is 403
    And the task "Login one" has the state IN_PROGRESS

  Scenario: A task of a done sprint cannot move
    Given the sprint "S0" exists in the release "R1" from "2029-12-01" to "2029-12-14" with state DONE
    And the URGENT task "Old" exists in the sprint "S0" with state TODO and estimation 1
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Old}/story" with body
      """
      {"storyId": {story:Search}}
      """
    Then the response status is 409
    And the response field "$.code" is "SPRINT_DONE"

  Scenario: The target story is required
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/story" with body
      """
      {}
      """
    Then the response status is 400

  Scenario: A stakeholder cannot move a task
    Given the client is logged in as "sh"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Login one}/story" with body
      """
      {"storyId": {story:Search}}
      """
    Then the response status is 403
