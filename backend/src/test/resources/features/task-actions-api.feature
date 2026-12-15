Feature: Task copy, turn into story, my tasks and daily tasks API

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "tm2" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And the project "KAN" has the tags "Java"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "tm2" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" has the effort 5
    And the story "Login" is started in the sprint "S1"
    And the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the task "Write form" is assigned to "tm"
    And the task "Write form" is created by "tm"

  Scenario: Copying a task adds a to-do task at the end of its story with its texts, tags and responsible
    Given the task "Check form" exists in the story "Login" with state TODO and estimation 2
    And the client is logged in as "tm"
    And the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}" with body
      """
      {"name": "Write form", "description": "Fields", "notes": "See mockup", "color": "#22c55e", "tags": ["Java"], "estimation": 3}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/copy"
    Then the response status is 201
    And the response field "$.name" is "Write form"
    And the response field "$.state" is "TODO"
    And the response field "$.rank" is the number 2
    And the response field "$.storyId" is the id "{story:Login}"
    And the response field "$.sprintId" is the id "{sprint:S1}"
    And the response field "$.description" is "Fields"
    And the response field "$.notes" is "See mockup"
    And the response field "$.color" is "#22c55e"
    And the response field "$.tags[0]" is "Java"
    And the response field "$.responsible.username" is "tm"
    And the response field "$.estimation" is null

  Scenario: An urgent task is copied into the urgent lane of its sprint
    Given the URGENT task "Hotfix" exists in the sprint "S1" with state DONE and estimation 0
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Hotfix}/copy"
    Then the response status is 201
    And the response field "$.type" is "URGENT"
    And the response field "$.state" is "TODO"
    And the response field "$.storyId" is null
    And the response field "$.sprintId" is the id "{sprint:S1}"

  Scenario Outline: Copying a task
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/copy"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 201    |
      | tm2  | 201    |
      | sh   | 403    |
      | out  | 404    |

  Scenario: An anonymous client cannot copy a task
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/copy"
    Then the response status is 401

  Scenario: A task of a done sprint is not copied
    Given the sprint "Past" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state DONE
    And the story "Old" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Old" is planned in the sprint "Past"
    And the task "Late" exists in the story "Old" with state TODO and estimation 2
    And the task "Late" is assigned to "tm"
    And the task "Late" is created by "tm"
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Late}/copy"
    Then the response status is 409
    And the response field "$.code" is "SPRINT_DONE"

  Scenario: Turning a task into a story keeps its texts, comments and files and deletes it
    Given the comment "Needs a design" exists on the task "Write form" by "tm2"
    And the file "mockup.png" is attached to the task "Write form"
    And the client is logged in as "tm"
    And the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}" with body
      """
      {"name": "Write form", "description": "Fields", "notes": "See mockup", "tags": ["Java"], "estimation": 3}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/turn-into-story"
    Then the response status is 201
    And the response field "$.name" is "Write form"
    And the response field "$.state" is "SUGGESTED"
    And the response field "$.description" is "Fields"
    And the response field "$.notes" is "See mockup"
    And the response field "$.tags[0]" is "Java"
    And the response field "$.attachmentCount" is the number 1
    And the task "Write form" does not exist
    And the story "Write form" has 1 attached file
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Write form}/comments"
    Then the response field "$[0].body" is "Needs a design"

  Scenario: A story name already taken gets a suffix
    Given the story "Write form" exists in project "KAN" created by "po"
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/turn-into-story"
    Then the response status is 201
    And the response field "$.name" is "Write form_2"

  Scenario Outline: Turning a task into a story is for those who may delete it
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/turn-into-story"
    Then the response status is <status>

    Examples:
      | user | status |
      | sm   | 201    |
      | po   | 201    |
      | tm2  | 403    |
      | sh   | 403    |
      | out  | 404    |

  Scenario: A done task is not turned into a story
    Given the task "Done one" exists in the story "Login" with state DONE and estimation 0
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Done one}/turn-into-story"
    Then the response status is 409
    And the response field "$.code" is "INVALID_TASK_STATE"

  Scenario: A task of a done sprint is not turned into a story, and nothing is created
    Given the sprint "Past" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state DONE
    And the story "Old" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Old" is planned in the sprint "Past"
    And the task "Late" exists in the story "Old" with state TODO and estimation 2
    And the task "Late" is assigned to "tm"
    And the task "Late" is created by "tm"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Late}/turn-into-story"
    Then the response status is 409
    And the response field "$.code" is "SPRINT_DONE"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories?bucket=SANDBOX"
    Then the response field "$" has 0 items

  Scenario: My tasks lists my open tasks of open sprints across projects, in progress first
    Given the project "OPS" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "OPS"
    And the release "R9" exists in project "OPS" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S9" exists in the release "R9" from "2030-01-01" to "2030-01-14" with state WAIT
    And the URGENT task "Patch" exists in the sprint "S9" with state TODO and estimation 1
    And the task "Patch" is assigned to "tm"
    And the task "Check form" exists in the story "Login" with state TODO and estimation 2
    And the task "Check form" is assigned to "tm"
    And the task "Old one" exists in the story "Login" with state DONE and estimation 0
    And the task "Old one" is assigned to "tm"
    And the task "Not mine" exists in the story "Login" with state TODO and estimation 2
    And the task "Not mine" is assigned to "tm2"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/me/tasks"
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[0].projectKey" is "KAN"
    And the response field "$[0].tasks" has 2 items
    And the response field "$[0].tasks[0].name" is "Write form"
    And the response field "$[0].tasks[1].name" is "Check form"
    And the response field "$[1].projectKey" is "OPS"
    And the response field "$[1].tasks[0].name" is "Patch"

  Scenario: My tasks leaves out closed sprints
    Given the sprint "Past" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state DONE
    And the story "Old" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Old" is planned in the sprint "Past"
    And the task "Late" exists in the story "Old" with state TODO and estimation 2
    And the task "Late" is assigned to "tm"
    And the task "Late" is created by "tm"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/me/tasks"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].tasks" has 1 items
    And the response field "$[0].tasks[0].name" is "Write form"

  Scenario: My tasks lists the tasks of a Kanban project, which has no sprint
    Given the project "FLOW" exists with owner "alice"
    And the project "FLOW" is of type KANBAN
    And "tm" is TEAM_MEMBER of project "FLOW"
    And the story "Import" exists in project "FLOW" created by "tm" with state ESTIMATED
    And the task "Map fields" exists in the story "Import" with state TODO and estimation 2
    And the task "Map fields" is assigned to "tm"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/me/tasks"
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[0].projectKey" is "FLOW"
    And the response field "$[0].projectType" is "KANBAN"
    And the response field "$[0].tasks[0].name" is "Map fields"

  Scenario: My tasks leaves out a project I no longer see, without failing
    Given a private project "SEC" owned by "alice"
    And "tm" is TEAM_MEMBER of project "SEC"
    And the release "R8" exists in project "SEC" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S8" exists in the release "R8" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the URGENT task "Secret" exists in the sprint "S8" with state TODO and estimation 1
    And the task "Secret" is assigned to "tm"
    And "tm" is no longer a member of project "SEC"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/me/tasks"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].projectKey" is "KAN"

  Scenario: An anonymous client has no tasks of its own
    When the client calls GET "/api/v1/me/tasks"
    Then the response status is 401

  Scenario: The daily tasks sort my tasks of the running sprint
    Given the task "Check form" exists in the story "Login" with state TODO and estimation 2
    And the task "Check form" is assigned to "tm"
    And the task "Stuck" exists in the story "Login" with state TODO and estimation 2
    And the task "Stuck" is assigned to "tm"
    And the task "Stuck" is flagged blocked
    And the task "Finished" exists in the story "Login" with state IN_PROGRESS and estimation 1
    And the task "Finished" is assigned to "tm"
    And the task "Not mine" exists in the story "Login" with state TODO and estimation 2
    And the task "Not mine" is assigned to "tm2"
    And the client is logged in as "tm"
    And the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Finished}/state" with body
      """
      {"state": "DONE"}
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/daily-tasks?days=2"
    Then the response status is 200
    And the response field "$.sprintId" is the id "{sprint:S1}"
    And the response field "$.days" is the number 2
    And the response field "$.inProgress[0].name" is "Write form"
    And the response field "$.blocked[0].name" is "Stuck"
    And the response field "$.done[0].name" is "Finished"
    And the response field "$.todo" has 1 items
    And the response field "$.todo[0].name" is "Check form"

  Scenario: The daily tasks show only the tasks done within the chosen days
    Given the task "Yesterday" exists in the story "Login" with state TODO and estimation 1
    And the task "Yesterday" is assigned to "tm"
    And the task "Yesterday" was done 1 days ago
    And the task "Last week" exists in the story "Login" with state TODO and estimation 1
    And the task "Last week" is assigned to "tm"
    And the task "Last week" was done 6 days ago
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/daily-tasks?days=2"
    Then the response field "$.done" has 1 items
    And the response field "$.done[0].name" is "Yesterday"
    When the client calls GET "/api/v1/projects/{project:KAN}/daily-tasks?days=7"
    Then the response field "$.done" has 2 items

  Scenario: The daily tasks are empty without a running sprint
    Given the project "OPS" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "OPS"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:OPS}/daily-tasks"
    Then the response status is 200
    And the response field "$.sprintId" is null
    And the response field "$.inProgress" has 0 items

  Scenario Outline: The daily tasks need a number of days from 1 to 30 and a visible project
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/daily-tasks?days=<days>"
    Then the response status is <status>

    Examples:
      | user | days | status |
      | tm   | 0    | 400    |
      | tm   | 31   | 400    |
      | sh   | 1    | 200    |
      | out  | 1    | 404    |
