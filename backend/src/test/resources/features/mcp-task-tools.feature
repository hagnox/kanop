@mcp
Feature: MCP task tools

  Background:
    Given the user "alice" exists
    And the user "tm" exists
    And the user "tm2" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "tm2" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" has the effort 5
    And the story "Login" is started in the sprint "S1"

  Scenario: The task tools are listed with stable names
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_sprint_tasks      |
      | list_story_tasks       |
      | create_task            |
      | update_task            |
      | update_task_state      |
      | update_task_estimation |
      | take_task              |
      | release_task           |
      | delete_task            |
      | get_task               |
      | rank_task              |
      | set_task_blocked       |
      | move_task              |
    And the MCP tool "delete_task" is marked destructive

  Scenario: A team member runs a task through its life cycle
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "create_task" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "name": "Write form", "estimation": 4}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.state" is "TODO"
    When the client calls the MCP tool "take_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}}
      """
    Then the MCP tool call succeeds
    And the task "Write form" has the responsible "tm"
    When the client calls the MCP tool "update_task_state" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}, "state": "IN_PROGRESS"}
      """
    Then the MCP tool call succeeds
    And the task "Write form" has the state IN_PROGRESS
    When the client calls the MCP tool "update_task_estimation" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}, "estimation": 2}
      """
    Then the MCP tool call succeeds
    And the task "Write form" has the estimation 2
    When the client calls the MCP tool "list_story_tasks" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool result has 1 items
    When the client calls the MCP tool "list_sprint_tasks" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}}
      """
    Then the MCP tool result has 1 items

  Scenario: A task is updated, released and deleted
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the task "Write form" is assigned to "tm"
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "update_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}, "name": "Write the form", "estimation": 3}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "release_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write the form}}
      """
    Then the MCP tool call succeeds
    And the task "Write the form" is unassigned
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "delete_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write the form}}
      """
    Then the MCP tool call succeeds
    And the task "Write the form" does not exist

  Scenario: A task colour is set, kept and cleared through MCP
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "create_task" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "name": "Plain"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.color" is "null"
    When the client calls the MCP tool "update_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Plain}, "color": "#ffcc01"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.color" is "#ffcc01"
    When the client calls the MCP tool "update_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Plain}, "name": "Plain task"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.color" is "#ffcc01"
    When the client calls the MCP tool "update_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Plain task}, "color": ""}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.color" is "null"

  Scenario: Exactly one task owner must be given
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "create_task" with arguments
      """
      {"projectId": {project:KAN}, "name": "Write form"}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario: A team member cannot change the state of a task assigned to someone else
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the task "Write form" is assigned to "tm"
    And the client has an MCP token for the user "tm2"
    When the client calls the MCP tool "update_task_state" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}, "state": "IN_PROGRESS"}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: A stakeholder reads but cannot write tasks
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client has an MCP token for the user "sh"
    When the client calls the MCP tool "list_story_tasks" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool result has 1 items
    When the client calls the MCP tool "create_task" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "name": "Other"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "delete_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: A non-member does not see the tasks
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_sprint_tasks" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"

  Scenario: An unauthenticated call is rejected
    When the client calls the MCP tool "list_sprint_tasks" with arguments
      """
      {"projectId": 1, "sprintId": 1}
      """
    Then the response status is 401
    And the response header "WWW-Authenticate" contains "resource_metadata"

  Scenario: The Kanban board is read and driven through the tools
    Given the story "Kanban story" exists in project "KAN" created by "tm" with state ACCEPTED
    And the project "KAN" is of type KANBAN
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "list_board_columns" with arguments
      """
      {"projectId": {project:KAN}, "board": "KANBAN"}
      """
    Then the MCP tool result has 3 items
    When the client calls the MCP tool "move_kanban_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Kanban story}, "columnId": {kanban:In progress}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.state" is "IN_PROGRESS"
    When the client calls the MCP tool "list_kanban_stories" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool result item 0 field "$.name" is "Kanban story"

  Scenario: A stakeholder cannot move a Kanban story
    Given the story "Kanban story" exists in project "KAN" created by "tm" with state ACCEPTED
    And the project "KAN" is of type KANBAN
    And the client has an MCP token for the user "alice"
    And the client calls the MCP tool "list_board_columns" with arguments
      """
      {"projectId": {project:KAN}, "board": "KANBAN"}
      """
    And the client has an MCP token for the user "sh"
    When the client calls the MCP tool "move_kanban_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Kanban story}, "columnId": {kanban:In progress}}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: An unauthenticated Kanban call is rejected
    When the client calls the MCP tool "list_kanban_stories" with arguments
      """
      {"projectId": 1}
      """
    Then the response status is 401

  Scenario: A task moves into the urgent lane and back into a story row through the tool
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "update_task_state" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}, "state": "TODO", "targetType": "URGENT"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.type" is "URGENT"
    When the client calls the MCP tool "update_task_state" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}, "state": "TODO", "storyId": {story:Login}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.type" is "STORY"
    When the client calls the MCP tool "update_task_state" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}, "state": "TODO", "storyId": {story:Login}, "targetType": "URGENT"}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario: A team member reads, ranks and blocks tasks
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the task "Write API" exists in the story "Login" with state TODO and estimation 2
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "get_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write API}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "Write API"
    And the MCP tool result field "$.blocked" is "false"
    When the client calls the MCP tool "rank_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write API}, "rank": 1}
      """
    Then the MCP tool call succeeds
    And the MCP tool result item 0 field "$.name" is "Write API"
    And the task "Write API" has the rank 1
    And the task "Write form" has the rank 2
    When the client calls the MCP tool "set_task_blocked" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}, "blocked": true}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.blocked" is "true"
    And the task "Write form" is blocked
    When the client calls the MCP tool "set_task_blocked" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}, "blocked": false}
      """
    Then the MCP tool call succeeds
    And the task "Write form" is not blocked

  Scenario: The new task tools report the domain errors
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "get_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": 999999}
      """
    Then the MCP tool call fails with "TASK_NOT_FOUND"
    When the client calls the MCP tool "rank_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}, "rank": 0}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario: A stakeholder reads a task but cannot rank or block it
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client has an MCP token for the user "sh"
    When the client calls the MCP tool "get_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "rank_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}, "rank": 1}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "set_task_blocked" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}, "blocked": true}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "get_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"

  Scenario: A task moves into a custom column of the Scrum board through the tool
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client has an MCP token for the user "alice"
    And the client calls the MCP tool "create_board_column" with arguments
      """
      {"projectId": {project:KAN}, "board": "SCRUM", "name": "Test", "category": "IN_PROGRESS"}
      """
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "update_task_state" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}, "state": "TODO", "columnId": {scrum:Test}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.state" is "IN_PROGRESS"
    And the MCP tool result field "$.columnId" is "{scrum:Test}"

  Scenario: A team member copies a task, turns one into a story and reads their tasks through MCP
    Given the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the task "Write form" is assigned to "tm"
    And the task "Write form" is created by "tm"
    And the task "Spike" exists in the story "Login" with state TODO and estimation 2
    And the task "Spike" is created by "tm"
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "copy_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.state" is "TODO"
    And the MCP tool result field "$.responsible.username" is "tm"
    When the client calls the MCP tool "turn_task_into_story" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Spike}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.state" is "SUGGESTED"
    And the task "Spike" does not exist
    When the client calls the MCP tool "list_my_tasks" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items
    And the MCP tool result field "$[0].tasks[0].name" is "Write form"
    When the client calls the MCP tool "get_my_daily_tasks" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.inProgress[0].name" is "Write form"

  Scenario: The task actions are listed, the conversion marked destructive, and refused to a stakeholder
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client has an MCP token for the user "sh"
    When the client calls the MCP method "tools/list"
    Then the MCP tool list contains
      | copy_task            |
      | turn_task_into_story |
      | list_my_tasks        |
      | get_my_daily_tasks   |
    And the MCP tool "turn_task_into_story" is marked destructive
    When the client calls the MCP tool "copy_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "turn_task_into_story" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: A team member moves a task to a story of a later sprint
    Given the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the story "Later" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Later" has the effort 2
    And the story "Later" is planned in the sprint "S2"
    And the task "Write form" exists in the story "Login" with state IN_PROGRESS and estimation 3
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "move_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}, "storyId": {story:Later}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.state" is "TODO"
    And the task "Write form" is in the sprint "S2"
    Given the client has an MCP token for the user "sh"
    When the client calls the MCP tool "move_task" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Write form}, "storyId": {story:Login}}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: In a Kanban project a task moved under a sandbox story is back to do
    Given the project "KB" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KB"
    And the story "Flow one" exists in project "KB" created by "tm" with state ACCEPTED
    And the story "Idea" exists in project "KB" created by "tm" with state SUGGESTED
    And the project "KB" is of type KANBAN
    And the task "Flow task" exists in the story "Flow one" with state IN_PROGRESS and estimation 2
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "move_task" with arguments
      """
      {"projectId": {project:KB}, "taskId": {task:Flow task}, "storyId": {story:Idea}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.state" is "TODO"

  Scenario: An unauthenticated call to my tasks is rejected
    When the client calls the MCP tool "list_my_tasks" with arguments
      """
      {}
      """
    Then the response status is 401
