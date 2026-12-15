@mcp
Feature: MCP board column tools

  Background:
    Given the user "alice" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"

  Scenario: The board column tools are listed with stable names
    Given the client has an MCP token for the user "sm"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_board_columns  |
      | create_board_column |
      | update_board_column |
      | move_board_column   |
      | delete_board_column |
    And the MCP tool "delete_board_column" is marked destructive

  Scenario: The Scrum Master adds, edits, moves and deletes a column, keeping omitted fields
    Given the client has an MCP token for the user "sm"
    When the client calls the MCP tool "create_board_column" with arguments
      """
      {"projectId": {project:KAN}, "board": "KANBAN", "name": "Review", "category": "IN_PROGRESS", "wipLimit": 3}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.board" is "KANBAN"
    And the MCP tool result field "$.wipLimit" is "3"
    When the client calls the MCP tool "update_board_column" with arguments
      """
      {"projectId": {project:KAN}, "columnId": {kanban:Review}, "name": "Code review"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "Code review"
    And the MCP tool result field "$.category" is "IN_PROGRESS"
    And the MCP tool result field "$.wipLimit" is "3"
    When the client calls the MCP tool "update_board_column" with arguments
      """
      {"projectId": {project:KAN}, "columnId": {kanban:Code review}, "wipLimit": 0}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.wipLimit" is "null"
    And the MCP tool result field "$.name" is "Code review"
    When the client calls the MCP tool "move_board_column" with arguments
      """
      {"projectId": {project:KAN}, "columnId": {kanban:Code review}, "position": 1}
      """
    Then the MCP tool call succeeds
    And the MCP tool result item 1 field "$.name" is "Code review"
    And the MCP tool result item 2 field "$.name" is "In progress"
    When the client calls the MCP tool "delete_board_column" with arguments
      """
      {"projectId": {project:KAN}, "columnId": {kanban:Code review}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "list_board_columns" with arguments
      """
      {"projectId": {project:KAN}, "board": "KANBAN"}
      """
    Then the MCP tool result has 3 items

  Scenario: The board column tools report the domain errors
    Given the client has an MCP token for the user "sm"
    And the client calls the MCP tool "list_board_columns" with arguments
      """
      {"projectId": {project:KAN}, "board": "SCRUM"}
      """
    When the client calls the MCP tool "create_board_column" with arguments
      """
      {"projectId": {project:KAN}, "board": "SCRUM", "name": "DONE", "category": "DONE"}
      """
    Then the MCP tool call fails with "COLUMN_NAME_TAKEN"
    When the client calls the MCP tool "delete_board_column" with arguments
      """
      {"projectId": {project:KAN}, "columnId": {scrum:Done}}
      """
    Then the MCP tool call fails with "LAST_COLUMN_OF_CATEGORY"
    When the client calls the MCP tool "update_board_column" with arguments
      """
      {"projectId": {project:KAN}, "columnId": {scrum:Done}, "category": "TODO"}
      """
    Then the MCP tool call fails with "LAST_COLUMN_OF_CATEGORY"
    When the client calls the MCP tool "update_board_column" with arguments
      """
      {"projectId": {project:KAN}, "columnId": 999999, "name": "Other"}
      """
    Then the MCP tool call fails with "COLUMN_NOT_FOUND"
    When the client calls the MCP tool "create_board_column" with arguments
      """
      {"projectId": {project:KAN}, "board": "SCRUM", "name": "Test", "category": "TODO", "wipLimit": 0}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario: A team member reads the columns but cannot configure them
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "list_board_columns" with arguments
      """
      {"projectId": {project:KAN}, "board": "SCRUM"}
      """
    Then the MCP tool result has 3 items
    When the client calls the MCP tool "create_board_column" with arguments
      """
      {"projectId": {project:KAN}, "board": "SCRUM", "name": "Test", "category": "IN_PROGRESS"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "update_board_column" with arguments
      """
      {"projectId": {project:KAN}, "columnId": {scrum:Done}, "name": "Finished"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "move_board_column" with arguments
      """
      {"projectId": {project:KAN}, "columnId": {scrum:Done}, "position": 1}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "delete_board_column" with arguments
      """
      {"projectId": {project:KAN}, "columnId": {scrum:Done}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "create_board_column" with arguments
      """
      {"projectId": {project:KAN}, "board": "SCRUM", "name": "Test", "category": "IN_PROGRESS"}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"

  Scenario: An unauthenticated board column call is rejected
    When the client calls the MCP tool "create_board_column" with arguments
      """
      {"projectId": 1, "board": "SCRUM", "name": "Test", "category": "TODO"}
      """
    Then the response status is 401
