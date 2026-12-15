Feature: Project preferences API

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
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS

  Scenario: A project without preferences keeps the behaviour Kanop had before them
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/preferences"
    Then the response status is 200
    And the response field "$.noEstimation" is false
    And the response field "$.autoDoneStory" is true
    And the response field "$.assignOnCreateTask" is false
    And the response field "$.assignOnBeginTask" is true
    And the response field "$.urgentTaskLimit" is the number 0
    And the response field "$.sprintDurationDays" is the number 14
    And the response field "$.timeZone" is null
    And the response field "$.effectiveTimeZone" is not null
    And the response field "$.displayUrgentTasks" is true
    And the response field "$.displayRecurrentTasks" is true

  Scenario Outline: Project members read the preferences
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/preferences"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | sm   | 200    |
      | tm   | 200    |
      | sh   | 200    |
      | out  | 404    |

  Scenario Outline: Only the Product Owner and the Scrum Master change the preferences
    Given the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/preferences" with body
      """
      {"urgentTaskLimit": 2}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | po    | 200    |
      | sm    | 200    |
      | alice | 200    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: An anonymous client cannot read the preferences
    When the client calls GET "/api/v1/projects/{project:KAN}/preferences"
    Then the response status is 401

  Scenario: An update changes only the given fields
    Given the client is logged in as "sm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/preferences" with body
      """
      {"autoDoneStory": false, "timeZone": "Europe/Paris"}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/preferences" with body
      """
      {"sprintDurationDays": 21}
      """
    Then the response status is 200
    And the response field "$.autoDoneStory" is false
    And the response field "$.sprintDurationDays" is the number 21
    And the response field "$.timeZone" is "Europe/Paris"
    And the response field "$.effectiveTimeZone" is "Europe/Paris"
    When the client calls PUT "/api/v1/projects/{project:KAN}/preferences" with body
      """
      {"timeZone": ""}
      """
    Then the response field "$.timeZone" is null

  Scenario Outline: Invalid preferences are refused
    Given the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/preferences" with body
      """
      <body>
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"
    And the response field "$.fields.<field>" is not null

    Examples:
      | body                          | field              |
      | {"timeZone": "Mars/Olympus"}  | timeZone           |
      | {"urgentTaskLimit": -1}       | urgentTaskLimit    |
      | {"sprintDurationDays": 0}     | sprintDurationDays |

  Scenario: An archived project's preferences cannot change
    Given the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/preferences" with body
      """
      {"urgentTaskLimit": 2}
      """
    Then the response status is 403

  Scenario: With the automatic end, finishing the last task finishes the story
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" is started in the sprint "S1"
    And the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "DONE"}
      """
    Then the response status is 200
    And the story "Login" has the state DONE

  Scenario: Without the automatic end, the story stays in progress when its last task is done
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" is started in the sprint "S1"
    And the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the client is logged in as "sm"
    And the client calls PUT "/api/v1/projects/{project:KAN}/preferences" with body
      """
      {"autoDoneStory": false}
      """
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "DONE"}
      """
    Then the response status is 200
    And the task "Write form" has the state DONE
    And the story "Login" has the state IN_PROGRESS

  Scenario: Without the automatic end, a remaining time of zero leaves the story in progress
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" is started in the sprint "S1"
    And the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the client is logged in as "sm"
    And the client calls PUT "/api/v1/projects/{project:KAN}/preferences" with body
      """
      {"autoDoneStory": false}
      """
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/estimation" with body
      """
      {"estimation": 0}
      """
    Then the response status is 200
    And the task "Write form" has the state DONE
    And the story "Login" has the state IN_PROGRESS

  Scenario: Starting a task leaves it unassigned when the assignment on start is off
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" is started in the sprint "S1"
    And the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client is logged in as "po"
    And the client calls PUT "/api/v1/projects/{project:KAN}/preferences" with body
      """
      {"assignOnBeginTask": false}
      """
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 200
    And the task "Write form" is unassigned

  Scenario: Starting a task assigns it to the member who starts it by default
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" is started in the sprint "S1"
    And the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 200
    And the task "Write form" has the responsible "tm"

  Scenario: A new task goes to its creator when the assignment on creation is on
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the client is logged in as "sm"
    And the client calls PUT "/api/v1/projects/{project:KAN}/preferences" with body
      """
      {"assignOnCreateTask": true}
      """
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks" with body
      """
      {"name": "Support", "type": "URGENT"}
      """
    Then the response status is 201
    And the task "Support" has the responsible "tm"

  Scenario: A new task has no responsible by default
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks" with body
      """
      {"name": "Support", "type": "URGENT"}
      """
    Then the response status is 201
    And the task "Support" is unassigned

  Scenario: An urgent task cannot start beyond the limit of urgent tasks in progress
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the URGENT task "Hotfix 1" exists in the sprint "S1" with state IN_PROGRESS and estimation 1
    And the URGENT task "Hotfix 2" exists in the sprint "S1" with state IN_PROGRESS and estimation 1
    And the URGENT task "Hotfix 3" exists in the sprint "S1" with state TODO and estimation 1
    And the RECURRENT task "Weekly" exists in the sprint "S1" with state IN_PROGRESS and estimation 1
    And the client is logged in as "sm"
    And the client calls PUT "/api/v1/projects/{project:KAN}/preferences" with body
      """
      {"urgentTaskLimit": 2}
      """
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Hotfix 3}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 409
    And the response field "$.code" is "URGENT_TASK_LIMIT"
    And the response field "$.message" is "The limit of urgent tasks in progress (2) has been reached"
    And the task "Hotfix 3" has the state TODO
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Weekly}/state" with body
      """
      {"state": "IN_PROGRESS", "type": "URGENT"}
      """
    Then the response status is 409
    And the response field "$.code" is "URGENT_TASK_LIMIT"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Hotfix 1}/state" with body
      """
      {"state": "DONE"}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Hotfix 3}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 200

  Scenario: Without a limit any number of urgent tasks can be in progress
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the URGENT task "Hotfix 1" exists in the sprint "S1" with state IN_PROGRESS and estimation 1
    And the URGENT task "Hotfix 2" exists in the sprint "S1" with state IN_PROGRESS and estimation 1
    And the URGENT task "Hotfix 3" exists in the sprint "S1" with state TODO and estimation 1
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Hotfix 3}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 200

  Scenario: Without estimation an accepted story is estimated at one point
    Given the story "Login" exists in project "KAN" created by "tm" with state SUGGESTED
    And the client is logged in as "po"
    And the client calls PUT "/api/v1/projects/{project:KAN}/preferences" with body
      """
      {"noEstimation": true}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/accept"
    Then the response status is 200
    And the response field "$.state" is "ESTIMATED"
    And the response field "$.effort" is the number 1
    And the response field "$.estimatedAt" is not null

  Scenario: Sprint generation uses the project's sprint duration
    Given the client is logged in as "po"
    And the client calls PUT "/api/v1/projects/{project:KAN}/preferences" with body
      """
      {"sprintDurationDays": 21}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints/generate"
    Then the response status is 201
    And the response field "$" has 4 items
    And the response field "$[0].endDate" is "2030-01-21"

  Scenario: Snapshots are dated in the project's time zone
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" is started in the sprint "S1"
    And the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the clock is at "2030-01-04T12:30:00Z"
    And the client is logged in as "sm"
    And the client calls PUT "/api/v1/projects/{project:KAN}/preferences" with body
      """
      {"timeZone": "Pacific/Kiritimati"}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 200
    And the sprint "S1" has the snapshot
      | date       | remaining_hours |
      | 2030-01-05 | 3               |
