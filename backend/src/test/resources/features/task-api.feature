Feature: Task API

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "tm2" exists
    And the user "sh" exists
    And the user "out" exists
    And the administrator "root" exists
    And the project "KAN" exists with owner "alice"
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

  Scenario Outline: Creating a story task
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/tasks" with body
      """
      {"name": "Write form", "estimation": 4}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 201    |
      | po    | 201    |
      | sm    | 201    |
      | tm    | 201    |
      | root  | 201    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: A non-member of a public project cannot create a task
    Given the project "KAN" is public
    And the client is logged in as "out"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/tasks" with body
      """
      {"name": "Write form"}
      """
    Then the response status is 403

  Scenario: An anonymous client cannot create a task
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/tasks" with body
      """
      {"name": "Write form"}
      """
    Then the response status is 401

  Scenario Outline: Task writes are refused in an archived project
    Given the task "Existing" exists in the story "Login" with state TODO and estimation 3
    And the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls <method> "/api/v1/projects/{project:KAN}/<path>" with body
      """
      {"name": "Changed", "estimation": 1, "state": "IN_PROGRESS", "blocked": true, "rank": 1}
      """
    Then the response status is 403

    Examples:
      | method | path                               |
      | POST   | stories/{story:Login}/tasks        |
      | POST   | sprints/{sprint:S1}/tasks          |
      | PUT    | tasks/{task:Existing}              |
      | PUT    | tasks/{task:Existing}/state        |
      | PUT    | tasks/{task:Existing}/estimation   |
      | PUT    | tasks/{task:Existing}/rank         |
      | PUT    | tasks/{task:Existing}/blocked      |
      | POST   | tasks/{task:Existing}/take         |
      | POST   | tasks/{task:Existing}/release      |
      | DELETE | tasks/{task:Existing}              |

  Scenario: A story task is created at the end of the story TODO column
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/tasks" with body
      """
      {"name": "First", "description": "Details", "notes": "Notes", "estimation": 4.5, "color": "#112233"}
      """
    Then the response status is 201
    And the response field "$.uid" is the number 1
    And the response field "$.ref" is "KAN-T1"
    And the response field "$.type" is "STORY"
    And the response field "$.state" is "TODO"
    And the response field "$.rank" is the number 1
    And the response field "$.estimation" is the number 4.5
    And the response field "$.color" is "#112233"
    And the response field "$.sprintId" is the id "{sprint:S1}"
    And the response field "$.storyId" is the id "{story:Login}"
    And the response field "$.creator.username" is "tm"
    And the response field "$.responsible" is null
    And the response field "$.blocked" is false
    And the response field "$.inProgressAt" is null
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/tasks" with body
      """
      {"name": "Second", "estimation": 0}
      """
    Then the response status is 201
    And the response field "$.uid" is the number 2
    And the response field "$.rank" is the number 2
    And the response field "$.color" is null
    And the response field "$.estimation" is null
    And the task "Second" has no estimation

  Scenario Outline: Invalid task payloads are rejected
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/tasks" with body
      """
      <body>
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

    Examples:
      | body                                |
      | {"name": ""}                        |
      | {"estimation": 2}                   |
      | {"name": "A", "estimation": -1}     |
      | {"name": "A", "color": "red"}       |

  Scenario: A task cannot be added to a done story
    Given the story "Finished" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Finished" is done in the sprint "S1"
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Finished}/tasks" with body
      """
      {"name": "Late"}
      """
    Then the response status is 409
    And the response field "$.code" is "STORY_DONE"

  Scenario: A task cannot be added to a story of a done sprint
    Given the sprint "Past" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state DONE
    And the story "Old" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Old" is planned in the sprint "Past"
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Old}/tasks" with body
      """
      {"name": "Late"}
      """
    Then the response status is 409
    And the response field "$.code" is "SPRINT_DONE"

  Scenario: A task of a backlog story has no sprint
    Given the story "Backlog item" exists in project "KAN" created by "tm" with state ESTIMATED
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Backlog item}/tasks" with body
      """
      {"name": "Prepare"}
      """
    Then the response status is 201
    And the response field "$.sprintId" is null
    And the response field "$.storyId" is not null

  Scenario: A task cannot be created for a story of another project
    Given the project "OTH" exists with owner "alice"
    And the story "Foreign" exists in project "OTH" created by "alice" with state ESTIMATED
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Foreign}/tasks" with body
      """
      {"name": "Sneaky"}
      """
    Then the response status is 404
    And the response field "$.code" is "STORY_NOT_FOUND"

  Scenario Outline: Creating a sprint task
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks" with body
      """
      {"name": "Support", "type": "URGENT", "estimation": 2}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 201    |
      | po    | 201    |
      | sm    | 201    |
      | tm    | 201    |
      | root  | 201    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: Sprint tasks are ranked per type
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks" with body
      """
      {"name": "Urgent 1", "type": "URGENT"}
      """
    And the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks" with body
      """
      {"name": "Recurrent 1", "type": "RECURRENT"}
      """
    Then the response field "$.rank" is the number 1
    And the response field "$.type" is "RECURRENT"
    And the response field "$.storyId" is null
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks" with body
      """
      {"name": "Urgent 2", "type": "URGENT"}
      """
    Then the response field "$.rank" is the number 2

  Scenario Outline: A sprint task needs a sprint task type
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks" with body
      """
      <body>
      """
    Then the response status is 400

    Examples:
      | body                              |
      | {"name": "No type"}               |
      | {"name": "Story", "type": "STORY"} |

  Scenario: A sprint task cannot be created in a done sprint
    Given the sprint "Past" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state DONE
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:Past}/tasks" with body
      """
      {"name": "Late", "type": "URGENT"}
      """
    Then the response status is 409
    And the response field "$.code" is "SPRINT_DONE"

  Scenario: A sprint of another project is not found
    Given the project "OTH" exists with owner "alice"
    And the release "ORel" exists in project "OTH" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "OSprint" exists in the release "ORel" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:OSprint}/tasks" with body
      """
      {"name": "Sneaky", "type": "URGENT"}
      """
    Then the response status is 404
    And the response field "$.code" is "SPRINT_NOT_FOUND"

  Scenario Outline: Reading tasks
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/<path>"
    Then the response status is <status>

    Examples:
      | user  | path                          | status |
      | alice | stories/{story:Login}/tasks   | 200    |
      | sh    | stories/{story:Login}/tasks   | 200    |
      | out   | stories/{story:Login}/tasks   | 404    |
      | tm    | sprints/{sprint:S1}/tasks     | 200    |
      | sh    | sprints/{sprint:S1}/tasks     | 200    |
      | out   | sprints/{sprint:S1}/tasks     | 404    |
      | tm    | tasks/{task:Write form}       | 200    |
      | sh    | tasks/{task:Write form}       | 200    |
      | out   | tasks/{task:Write form}       | 404    |

  Scenario: A non-member can read the tasks of a public project
    Given the project "KAN" is public
    And the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/tasks/{task:Write form}"
    Then the response status is 200

  Scenario: An anonymous client cannot read tasks
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    When the client calls GET "/api/v1/projects/{project:KAN}/tasks/{task:Write form}"
    Then the response status is 401

  Scenario: A task of another project is not found
    Given the project "OTH" exists with owner "alice"
    And the story "Foreign" exists in project "OTH" created by "alice" with state ESTIMATED
    And the task "Foreign task" exists in the story "Foreign" with state TODO and estimation 1
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}/tasks/{task:Foreign task}"
    Then the response status is 404
    And the response field "$.code" is "TASK_NOT_FOUND"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Foreign task}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 404
    When the client calls DELETE "/api/v1/projects/{project:KAN}/tasks/{task:Foreign task}"
    Then the response status is 404
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Foreign task}/take"
    Then the response status is 404
    And the task "Foreign task" is unassigned

  Scenario: An unknown task is not found
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/tasks/999999"
    Then the response status is 404
    And the response field "$.code" is "TASK_NOT_FOUND"

  Scenario Outline: Updating a task
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}" with body
      """
      {"name": "Write form v2", "description": "More", "estimation": 6, "color": "#445566"}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | sm    | 200    |
      | tm    | 200    |
      | tm2   | 200    |
      | root  | 200    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: Updating a task changes its fields but not its state or rank
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the task "Test form" exists in the story "Login" with state TODO and estimation 2
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Test form}" with body
      """
      {"name": "Test form v2", "notes": "N", "estimation": 0, "type": "URGENT"}
      """
    Then the response status is 200
    And the response field "$.name" is "Test form v2"
    And the response field "$.notes" is "N"
    And the response field "$.estimation" is null
    And the response field "$.state" is "TODO"
    And the response field "$.type" is "STORY"
    And the response field "$.rank" is the number 2
    And the response field "$.color" is null

  Scenario: Yellow is a colour like any other and an update without a colour removes it
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/tasks" with body
      """
      {"name": "Deliver", "color": "#FFCC01"}
      """
    Then the response status is 201
    And the response field "$.color" is "#FFCC01"
    When the client calls GET "/api/v1/projects/{project:KAN}/tasks/{task:Deliver}"
    Then the response field "$.color" is "#FFCC01"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Deliver}" with body
      """
      {"name": "Deliver"}
      """
    Then the response status is 200
    And the response field "$.color" is null

  Scenario: Updating a done task keeps its remaining time at zero
    Given the task "Finished" exists in the story "Login" with state DONE and estimation 0
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Finished}" with body
      """
      {"name": "Finished v2", "estimation": 5}
      """
    Then the response status is 200
    And the response field "$.name" is "Finished v2"
    And the task "Finished v2" has the estimation 0

  Scenario: A task of a done sprint is read-only
    Given the sprint "Past" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state DONE
    And the URGENT task "Old urgent" exists in the sprint "Past" with state DONE and estimation 0
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Old urgent}" with body
      """
      {"name": "Changed"}
      """
    Then the response status is 409
    And the response field "$.code" is "SPRINT_DONE"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/tasks/{task:Old urgent}"
    Then the response status is 409
    And the response field "$.code" is "SPRINT_DONE"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Old urgent}/blocked" with body
      """
      {"blocked": true}
      """
    Then the response status is 409
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Old urgent}/take"
    Then the response status is 409
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Old urgent}/state" with body
      """
      {"state": "TODO"}
      """
    Then the response status is 409
    And the response field "$.code" is "SPRINT_DONE"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Old urgent}/rank" with body
      """
      {"rank": 1}
      """
    Then the response status is 409
    And the task "Old urgent" has the state DONE

  Scenario Outline: Deleting a task
    Given the task "Write form" exists in the story "Login" with state <state> and estimation 3
    And the task "Write form" is created by "<creator>"
    And the task "Write form" is assigned to "<responsible>"
    And the client is logged in as "<user>"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/tasks/{task:Write form}"
    Then the response status is <status>

    Examples:
      | state | creator | responsible | user  | status |
      | TODO  | tm2     | tm2         | alice | 204    |
      | TODO  | tm2     | tm2         | po    | 204    |
      | TODO  | tm2     | tm2         | sm    | 204    |
      | TODO  | tm2     | tm2         | root  | 204    |
      | TODO  | tm2     | tm          | tm    | 204    |
      | TODO  | tm      | tm2         | tm    | 204    |
      | TODO  | tm2     | tm2         | tm    | 403    |
      | TODO  | tm2     | tm2         | sh    | 403    |
      | TODO  | tm2     | tm2         | out   | 404    |
      | DONE  | tm      | tm          | tm    | 403    |
      | DONE  | tm      | tm          | po    | 204    |
      | DONE  | tm      | tm          | sm    | 204    |

  Scenario: Only the creator among team members can delete an unassigned task
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the task "Write form" is created by "tm2"
    And the client is logged in as "tm"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/tasks/{task:Write form}"
    Then the response status is 403
    Given the client is logged in as "tm2"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/tasks/{task:Write form}"
    Then the response status is 204

  Scenario: Deleting a task compacts the ranks of its column
    Given the task "A" exists in the story "Login" with state TODO and estimation 1
    And the task "B" exists in the story "Login" with state TODO and estimation 1
    And the task "C" exists in the story "Login" with state TODO and estimation 1
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/tasks/{task:A}"
    Then the response status is 204
    And the task "A" does not exist
    And the task "B" has the rank 1
    And the task "C" has the rank 2

  Scenario: Deleting a task lowers the story remaining time
    Given the task "A" exists in the story "Login" with state TODO and estimation 2
    And the task "B" exists in the story "Login" with state TODO and estimation 3
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/tasks/{task:A}"
    And the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}"
    Then the response field "$.remainingTime" is the number 3
    And the response field "$.taskCount" is the number 1

  Scenario Outline: Taking a free task
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/take"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | sm    | 200    |
      | tm    | 200    |
      | root  | 200    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: Taking a task makes the caller responsible
    Given the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/take"
    Then the response status is 200
    And the response field "$.responsible.username" is "tm"
    And the response field "$.state" is "IN_PROGRESS"
    And the task "Write form" has the responsible "tm"

  Scenario Outline: A task held by another member cannot be taken
    Given the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the task "Write form" is assigned to "tm2"
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/take"
    Then the response status is 409
    And the response field "$.code" is "TASK_HELD"
    And the task "Write form" has the responsible "tm2"

    Examples:
      | user  |
      | tm    |
      | po    |
      | sm    |
      | alice |
      | root  |

  Scenario: Taking a task already held by the caller changes nothing
    Given the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the task "Write form" is assigned to "tm"
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/take"
    Then the response status is 200
    And the response field "$.responsible.username" is "tm"

  Scenario: A task released by its responsible can be taken by another member
    Given the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the task "Write form" is assigned to "tm"
    And the client is logged in as "tm"
    And the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/release"
    And the client is logged in as "tm2"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/take"
    Then the response status is 200
    And the task "Write form" has the responsible "tm2"

  Scenario: A Scrum Master frees a task held by another member, who then loses it
    Given the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the task "Write form" is assigned to "tm"
    And the client is logged in as "sm"
    And the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/release"
    And the client is logged in as "tm2"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/take"
    Then the response status is 200
    And the task "Write form" has the responsible "tm2"

  Scenario: Every change of responsible is in the task history
    Given the client is logged in as "tm"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/tasks" with body
      """
      {"name": "Write form", "estimation": 3}
      """
    And the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/take"
    And the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/release"
    And the client is logged in as "sm"
    And the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    And the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/release"
    When the client calls GET "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/activities"
    Then the response status is 200
    And the response field "$[0].field" is "responsible"
    And the response field "$[0].oldValue" is "Test User"
    And the response field "$[0].newValue" is null
    And the response field "$[0].user.username" is "po"
    And the response field "$[1].field" is "responsible"
    And the response field "$[1].newValue" is "Test User"
    And the response field "$[2].code" is "STATE"
    And the response field "$[3].field" is "responsible"
    And the response field "$[3].oldValue" is "Test User"
    And the response field "$[3].newValue" is null
    And the response field "$[4].field" is "responsible"
    And the response field "$[4].newValue" is "Test User"
    And the response field "$[4].user.username" is "tm"
    And the response field "$[5].code" is "CREATED"
    And the response field "$" has 6 items

  Scenario: A member who starts a free task becomes its responsible in the history
    Given the client is logged in as "tm"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/tasks" with body
      """
      {"name": "Write form", "estimation": 3}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "DONE"}
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/activities"
    Then the response field "$[0].field" is "responsible"
    And the response field "$[0].newValue" is "Test User"
    And the response field "$[1].field" is "estimation"
    And the response field "$[1].oldValue" is "3"
    And the response field "$[1].newValue" is "0"
    And the response field "$[2].code" is "STATE"
    And the response field "$[3].code" is "CREATED"
    And the response field "$" has 4 items

  Scenario: A Scrum Master cannot release a free task
    Given the task "Free" exists in the story "Login" with state TODO and estimation 3
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Free}/release"
    Then the response status is 403

  Scenario: A done task cannot be taken
    Given the task "Finished" exists in the story "Login" with state DONE and estimation 0
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Finished}/take"
    Then the response status is 409
    And the response field "$.code" is "INVALID_TASK_STATE"

  Scenario Outline: Releasing a task
    Given the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the task "Write form" is assigned to "tm"
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/release"
    Then the response status is <status>

    Examples:
      | user  | status |
      | tm    | 200    |
      | root  | 200    |
      | po    | 200    |
      | sm    | 200    |
      | alice | 200    |
      | tm2   | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: Releasing a task clears the responsible and keeps its state
    Given the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the task "Write form" is assigned to "tm"
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/release"
    Then the response status is 200
    And the response field "$.responsible" is null
    And the response field "$.state" is "IN_PROGRESS"
    And the task "Write form" is unassigned

  Scenario: An unassigned task cannot be released and a done task cannot be released
    Given the task "Free" exists in the story "Login" with state TODO and estimation 3
    And the task "Finished" exists in the story "Login" with state DONE and estimation 0
    And the task "Finished" is assigned to "tm"
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Free}/release"
    Then the response status is 403
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Finished}/release"
    Then the response status is 409
    And the response field "$.code" is "INVALID_TASK_STATE"
    And the task "Finished" has the responsible "tm"

  Scenario Outline: Blocking a task
    Given the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/blocked" with body
      """
      {"blocked": true}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | sm    | 200    |
      | tm    | 200    |
      | tm2   | 200    |
      | root  | 200    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: Blocking and unblocking a task
    Given the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/blocked" with body
      """
      {"blocked": true}
      """
    Then the response field "$.blocked" is true
    And the task "Write form" is blocked
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/blocked" with body
      """
      {"blocked": false}
      """
    Then the response field "$.blocked" is false
    And the task "Write form" is not blocked

  Scenario: A done task cannot be blocked and the flag is required
    Given the task "Finished" exists in the story "Login" with state DONE and estimation 0
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Finished}/blocked" with body
      """
      {"blocked": true}
      """
    Then the response status is 409
    And the response field "$.code" is "INVALID_TASK_STATE"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Finished}/blocked" with body
      """
      {}
      """
    Then the response status is 400

  Scenario Outline: Ranking a task
    Given the task "A" exists in the story "Login" with state TODO and estimation 1
    And the task "B" exists in the story "Login" with state TODO and estimation 1
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:B}/rank" with body
      """
      {"rank": 1}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | sm    | 200    |
      | tm    | 200    |
      | root  | 200    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: Moving a task within its column shifts the others
    Given the task "A" exists in the story "Login" with state TODO and estimation 1
    And the task "B" exists in the story "Login" with state TODO and estimation 1
    And the task "C" exists in the story "Login" with state TODO and estimation 1
    And the task "Busy" exists in the story "Login" with state IN_PROGRESS and estimation 1
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:C}/rank" with body
      """
      {"rank": 1}
      """
    Then the response status is 200
    And the response field "$" has 3 items
    And the response field "$[0].name" is "C"
    And the response field "$[2].name" is "B"
    And the task "C" has the rank 1
    And the task "A" has the rank 2
    And the task "B" has the rank 3
    And the task "Busy" has the rank 1
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:C}/rank" with body
      """
      {"rank": 99}
      """
    Then the task "C" has the rank 3
    And the task "A" has the rank 1
    And the task "B" has the rank 2

  Scenario: Sprint tasks are ranked within their type and column only
    Given the URGENT task "U1" exists in the sprint "S1" with state TODO and estimation 1
    And the URGENT task "U2" exists in the sprint "S1" with state TODO and estimation 1
    And the RECURRENT task "R1" exists in the sprint "S1" with state TODO and estimation 1
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:U2}/rank" with body
      """
      {"rank": 1}
      """
    Then the response status is 200
    And the response field "$" has 2 items
    And the task "U2" has the rank 1
    And the task "U1" has the rank 2
    And the task "R1" has the rank 1

  Scenario: The rank must be positive
    Given the task "A" exists in the story "Login" with state TODO and estimation 1
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:A}/rank" with body
      """
      {"rank": 0}
      """
    Then the response status is 400

  Scenario: The migration removes the legacy yellow default from tasks and template tasks
    Given a separate database migrated to version 71
    And the separate database contains
      """
      insert into app_user (id, created_at, updated_at, username, email, first_name, last_name, language)
        values (1, current_timestamp, current_timestamp, 'owner', 'o@x.test', 'N', 'N', 'en');
      insert into team (id, created_at, updated_at, name, owner_id)
        values (1, current_timestamp, current_timestamp, 'Team', 1);
      insert into project (id, created_at, updated_at, pkey, name, start_date, team_id)
        values (10, current_timestamp, current_timestamp, 'AAA', 'First', current_date, 1);
      insert into task (id, created_at, updated_at, project_id, uid, rank, name, creator_id, color)
        values (300, current_timestamp, current_timestamp, 10, 1, 1, 'default', 1, '#ffcc01'),
               (301, current_timestamp, current_timestamp, 10, 2, 2, 'upper', 1, '#FFCC01'),
               (302, current_timestamp, current_timestamp, 10, 3, 3, 'green', 1, '#22c55e');
      insert into story_template (id, created_at, updated_at, project_id, name, position)
        values (400, current_timestamp, current_timestamp, 10, 'Template', 1);
      insert into story_template_task (id, created_at, updated_at, template_id, position, name, color)
        values (500, current_timestamp, current_timestamp, 400, 1, 'yellow', '#ffcc01'),
               (501, current_timestamp, current_timestamp, 400, 2, 'orange', '#f97316'),
               (502, current_timestamp, current_timestamp, 400, 3, 'none', null)
      """
    When the separate database is migrated to the latest version
    Then the separate database query "select name, coalesce(color, '-') from task order by id" returns "default|-, upper|-, green|#22c55e"
    And the separate database query "select name, coalesce(color, '-') from story_template_task order by id" returns "yellow|-, orange|#f97316, none|-"
