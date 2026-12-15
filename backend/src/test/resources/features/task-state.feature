Feature: Task state machine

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

  Scenario Outline: Changing the state of an assigned task
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the task "Write form" is assigned to "tm"
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | sm    | 200    |
      | root  | 200    |
      | tm    | 200    |
      | tm2   | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: The creator of a task assigned to someone else can change its state
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the task "Write form" is created by "tm2"
    And the task "Write form" is assigned to "tm"
    And the client is logged in as "tm2"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 200
    And the task "Write form" has the responsible "tm"

  Scenario: A non-member of a public project cannot change a task state
    Given the project "KAN" is public
    And the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client is logged in as "out"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 403

  Scenario: An anonymous client cannot change a task state
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 401

  Scenario Outline: Any team member can change the state of an unassigned task and becomes responsible
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the task "Write form" is created by "<creator>"
    And the client is logged in as "tm2"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "<state>"}
      """
    Then the response status is 200
    And the response field "$.responsible.username" is "tm2"
    And the task "Write form" has the responsible "tm2"

    Examples:
      | creator | state       |
      | tm      | IN_PROGRESS |
      | tm      | DONE        |

  Scenario Outline: A product owner or scrum master moving an unassigned task
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "<state>"}
      """
    Then the response status is 200
    And the response field "$.state" is "<state>"

    Examples:
      | user | state       |
      | po   | IN_PROGRESS |
      | sm   | IN_PROGRESS |
      | po   | DONE        |
      | sm   | DONE        |

  Scenario: Starting a task defaults the responsible to the caller
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 200
    And the response field "$.responsible.username" is "po"

  Scenario: Completing an unassigned task as scrum master leaves it unassigned
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the task "Other" exists in the story "Login" with state TODO and estimation 1
    And the client is logged in as "sm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "DONE"}
      """
    Then the response status is 200
    And the task "Write form" is unassigned

  Scenario: Starting a task records the start and the initial estimation
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the task "Write form" is assigned to "tm"
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 200
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.responsible.username" is "tm"
    And the response field "$.inProgressAt" is not null
    And the response field "$.initialEstimation" is the number 3
    And the response field "$.estimation" is the number 3
    And the response field "$.rank" is the number 1
    And the response field "$.doneAt" is null

  Scenario: Starting a task with no estimation leaves the initial estimation empty
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/estimation" with body
      """
      {"estimation": 0}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 200
    And the response field "$.initialEstimation" is null
    And the task "Write form" has no initial estimation

  Scenario: Returning a task to TODO clears the start data
    Given the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the task "Write form" is assigned to "tm"
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "TODO"}
      """
    Then the response status is 200
    And the response field "$.state" is "TODO"
    And the response field "$.inProgressAt" is null
    And the response field "$.initialEstimation" is null
    And the response field "$.estimation" is the number 3
    And the response field "$.responsible.username" is "tm"

  Scenario: Completing a task zeroes its remaining time and unblocks it
    Given the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the task "Write form" is assigned to "tm"
    And the task "Write form" is flagged blocked
    And the task "Other" exists in the story "Login" with state TODO and estimation 1
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "DONE"}
      """
    Then the response status is 200
    And the response field "$.state" is "DONE"
    And the response field "$.estimation" is the number 0
    And the response field "$.blocked" is false
    And the response field "$.doneAt" is not null
    And the response field "$.initialEstimation" is the number 3
    And the story "Login" has the state IN_PROGRESS

  Scenario: Reopening a done task restores its remaining time
    Given the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the task "Write form" is assigned to "tm"
    And the task "Other" exists in the story "Login" with state TODO and estimation 1
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "DONE"}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 200
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.estimation" is the number 3
    And the response field "$.initialEstimation" is the number 3
    And the response field "$.doneAt" is null
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "DONE"}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "TODO"}
      """
    Then the response status is 200
    And the response field "$.state" is "TODO"
    And the response field "$.estimation" is the number 3
    And the response field "$.initialEstimation" is null
    And the response field "$.doneAt" is null

  Scenario: Moving a task to another column ranks it and compacts the column it left
    Given the task "A" exists in the story "Login" with state TODO and estimation 1
    And the task "B" exists in the story "Login" with state TODO and estimation 1
    And the task "C" exists in the story "Login" with state TODO and estimation 1
    And the task "Busy 1" exists in the story "Login" with state IN_PROGRESS and estimation 1
    And the task "Busy 2" exists in the story "Login" with state IN_PROGRESS and estimation 1
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:A}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response field "$.rank" is the number 3
    And the task "B" has the rank 1
    And the task "C" has the rank 2
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:B}/state" with body
      """
      {"state": "IN_PROGRESS", "rank": 1}
      """
    Then the response field "$.rank" is the number 1
    And the task "B" has the rank 1
    And the task "Busy 1" has the rank 2
    And the task "Busy 2" has the rank 3
    And the task "A" has the rank 4
    And the task "C" has the rank 1

  Scenario: Setting the same state without a rank changes nothing and with a rank reorders
    Given the task "A" exists in the story "Login" with state IN_PROGRESS and estimation 1
    And the task "B" exists in the story "Login" with state IN_PROGRESS and estimation 1
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:B}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 200
    And the task "B" has the rank 2
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:B}/state" with body
      """
      {"state": "IN_PROGRESS", "rank": 1}
      """
    Then the response status is 200
    And the task "B" has the rank 1
    And the task "A" has the rank 2

  Scenario Outline: Invalid state payloads are rejected
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      <body>
      """
    Then the response status is 400

    Examples:
      | body                                  |
      | {}                                    |
      | {"state": "BLOCKED"}                  |
      | {"state": "TODO", "rank": 0}          |

  Scenario Outline: The state of a task can only change in a sprint in progress
    Given the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the story "Later" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Later" is planned in the sprint "S2"
    And the task "Planned task" exists in the story "Later" with state TODO and estimation 2
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Planned task}/state" with body
      """
      {"state": "<state>"}
      """
    Then the response status is 409
    And the response field "$.code" is "SPRINT_NOT_IN_PROGRESS"
    And the task "Planned task" has the state TODO

    Examples:
      | state       |
      | IN_PROGRESS |
      | DONE        |

  Scenario: The state of a task of a backlog story cannot change
    Given the story "Backlog item" exists in project "KAN" created by "tm" with state ESTIMATED
    And the task "Prepare" exists in the story "Backlog item" with state TODO and estimation 2
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Prepare}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 409
    And the response field "$.code" is "SPRINT_NOT_IN_PROGRESS"

  Scenario: The state of a task of a done sprint cannot change
    Given the sprint "Past" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state DONE
    And the story "Old" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Old" is planned in the sprint "Past"
    And the task "Old task" exists in the story "Old" with state TODO and estimation 2
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Old task}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 409
    And the response field "$.code" is "SPRINT_DONE"

  Scenario: Sprint tasks follow the same state machine in their own columns
    Given the URGENT task "U1" exists in the sprint "S1" with state TODO and estimation 2
    And the URGENT task "U2" exists in the sprint "S1" with state TODO and estimation 1
    And the RECURRENT task "R1" exists in the sprint "S1" with state TODO and estimation 1
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:U1}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 200
    And the response field "$.rank" is the number 1
    And the response field "$.storyId" is null
    And the task "U2" has the rank 1
    And the task "R1" has the rank 1
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:U1}/state" with body
      """
      {"state": "DONE"}
      """
    Then the response status is 200
    And the response field "$.estimation" is the number 0
    And the story "Login" has the state IN_PROGRESS

  Scenario: Reopening a task of a done story is refused
    Given the story "Finished" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Finished" is done in the sprint "S1"
    And the task "Closed" exists in the story "Finished" with state DONE and estimation 0
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Closed}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 409
    And the response field "$.code" is "STORY_DONE"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Closed}/state" with body
      """
      {"state": "TODO"}
      """
    Then the response status is 409
    And the response field "$.code" is "STORY_DONE"
    And the task "Closed" has the state DONE

  Scenario: A task can be reopened once its story is marked undone
    Given the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/done"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/undone"
    And the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/state" with body
      """
      {"state": "IN_PROGRESS"}
      """
    Then the response status is 200
    And the story "Login" has the state IN_PROGRESS

  Scenario: Completing the last open task completes the story once
    Given the task "Done already" exists in the story "Login" with state DONE and estimation 0
    And the task "Last" exists in the story "Login" with state IN_PROGRESS and estimation 2
    And the acceptance test "Checks" exists for the story "Login" with state TO_CHECK
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Last}/state" with body
      """
      {"state": "DONE"}
      """
    Then the response status is 200
    And the story "Login" has the state DONE
    And the sprint "S1" has the velocity 5
    And the acceptance test "Checks" has the state SUCCESS
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}"
    Then the response field "$.doneAt" is not null
    And the response field "$.remainingTime" is the number 0
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/done"
    Then the response status is 409
    And the sprint "S1" has the velocity 5

  Scenario: Completing a task directly from TODO can complete the story
    Given the task "Only" exists in the story "Login" with state TODO and estimation 2
    And the client is logged in as "sm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Only}/state" with body
      """
      {"state": "DONE"}
      """
    Then the response status is 200
    And the story "Login" has the state DONE
    And the sprint "S1" has the velocity 5

  Scenario: The story stays open while another task is not done
    Given the task "Last" exists in the story "Login" with state IN_PROGRESS and estimation 2
    And the task "Pending" exists in the story "Login" with state TODO and estimation 1
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Last}/state" with body
      """
      {"state": "DONE"}
      """
    Then the response status is 200
    And the story "Login" has the state IN_PROGRESS
    And the sprint "S1" has the velocity 0

  Scenario: A done story moves to the bottom of the sprint
    Given the story "Second" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Second" is started in the sprint "S1"
    And the task "Only" exists in the story "Login" with state TODO and estimation 2
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Only}/state" with body
      """
      {"state": "DONE"}
      """
    Then the story "Login" has the state DONE
    And the story "Login" has the rank 2
    And the story "Second" has the rank 1

  Scenario Outline: Changing the remaining time
    Given the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/estimation" with body
      """
      {"estimation": 2}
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

  Scenario: Reducing the remaining time updates the story and the sprint totals
    Given the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the task "Other" exists in the story "Login" with state TODO and estimation 4
    And the URGENT task "Urgent" exists in the sprint "S1" with state TODO and estimation 1
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/estimation" with body
      """
      {"estimation": 1.5}
      """
    Then the response status is 200
    And the response field "$.estimation" is the number 1.5
    And the response field "$.initialEstimation" is the number 3
    And the response field "$.state" is "IN_PROGRESS"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}"
    Then the response field "$.remainingTime" is the number 5.5
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}"
    Then the response field "$.remainingTime" is the number 6.5

  Scenario: Reaching zero on a task in progress completes it
    Given the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the task "Busy" exists in the story "Login" with state IN_PROGRESS and estimation 2
    And the task "Open" exists in the story "Login" with state TODO and estimation 1
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/estimation" with body
      """
      {"estimation": 0}
      """
    Then the response status is 200
    And the response field "$.state" is "DONE"
    And the response field "$.estimation" is the number 0
    And the response field "$.doneAt" is not null
    And the response field "$.rank" is the number 1
    And the task "Busy" has the rank 1
    And the story "Login" has the state IN_PROGRESS

  Scenario: Reaching zero on the last open task completes the story
    Given the task "Done already" exists in the story "Login" with state DONE and estimation 0
    And the task "Last" exists in the story "Login" with state IN_PROGRESS and estimation 2
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Last}/estimation" with body
      """
      {"estimation": 0}
      """
    Then the response status is 200
    And the story "Login" has the state DONE
    And the sprint "S1" has the velocity 5

  Scenario: Zero remaining time on a task not started is stored as no estimation
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/estimation" with body
      """
      {"estimation": 0}
      """
    Then the response status is 200
    And the response field "$.state" is "TODO"
    And the response field "$.estimation" is null
    And the task "Write form" has no estimation

  Scenario: The remaining time of a done task cannot change
    Given the task "Finished" exists in the story "Login" with state DONE and estimation 0
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Finished}/estimation" with body
      """
      {"estimation": 3}
      """
    Then the response status is 409
    And the response field "$.code" is "INVALID_TASK_STATE"

  Scenario Outline: Invalid remaining times are rejected
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/estimation" with body
      """
      <body>
      """
    Then the response status is 400

    Examples:
      | body                    |
      | {}                      |
      | {"estimation": -1}      |
      | {"estimation": 1.234}   |

  Scenario: The remaining time of a task not started in a planned sprint can be changed
    Given the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the story "Later" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Later" is planned in the sprint "S2"
    And the task "Planned task" exists in the story "Later" with state TODO and estimation 2
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Planned task}/estimation" with body
      """
      {"estimation": 5}
      """
    Then the response status is 200
    And the task "Planned task" has the estimation 5
