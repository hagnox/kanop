@mcp @apps @retrospective
Feature: MCP retrospective tools

  Background:
    Given the user "alice" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "tm2" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "tm2" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the app "retrospective" is enabled in the project "KAN"

  Scenario: The retrospective tools are listed, only the card deletion is destructive
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_retrospectives         |
      | get_retrospective           |
      | open_retrospective          |
      | close_retrospective         |
      | add_retrospective_card      |
      | update_retrospective_card   |
      | delete_retrospective_card   |
      | vote_retrospective_card     |
      | unvote_retrospective_card   |
      | create_retrospective_action |
    And the MCP tool "delete_retrospective_card" is marked destructive
    And the MCP tool "close_retrospective" is not marked destructive
    And the MCP tool "open_retrospective" has the parameters "projectId,sprintId,template"
    And the MCP tool "add_retrospective_card" has the parameters "projectId,retrospectiveId,column,text"

  Scenario: The Scrum Master opens a board, a member adds a card and votes, another sees it without author
    Given the client has an MCP token for the user "sm"
    When the client calls the MCP tool "open_retrospective" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}, "template": "START_STOP_CONTINUE"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.columns[1]" is "stop"
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "add_retrospective_card" with arguments
      """
      {"projectId": {project:KAN}, "retrospectiveId": {retro:S1}, "column": "stop", "text": "Late reviews"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.cards[0].mine" is "true"
    When the client calls the MCP tool "vote_retrospective_card" with arguments
      """
      {"projectId": {project:KAN}, "retrospectiveId": {retro:S1}, "cardId": {card:Late reviews}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.votesLeft" is "2"
    Given the client has an MCP token for the user "tm2"
    When the client calls the MCP tool "get_retrospective" with arguments
      """
      {"projectId": {project:KAN}, "retrospectiveId": {retro:S1}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.cards[0].mine" is "false"
    And the MCP tool result field "$.cards[0].votes" is "1"
    And the MCP tool result field "$.cards[0].voted" is "false"
    And the MCP tool result body does not contain "\"username\":\"tm\""
    And the MCP tool result body does not contain "author"
    When the client calls the MCP tool "list_retrospectives" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items
    And the MCP tool result item 0 field "$.cardCount" is "1"

  Scenario: A stakeholder reads the board but cannot add a card
    Given the sprint "S1" has an open retrospective board
    And the client has an MCP token for the user "sh"
    When the client calls the MCP tool "get_retrospective" with arguments
      """
      {"projectId": {project:KAN}, "retrospectiveId": {retro:S1}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "add_retrospective_card" with arguments
      """
      {"projectId": {project:KAN}, "retrospectiveId": {retro:S1}, "column": "keep", "text": "Hello"}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: A team member cannot close a board, an outsider does not see the project
    Given the sprint "S1" has an open retrospective board
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "close_retrospective" with arguments
      """
      {"projectId": {project:KAN}, "retrospectiveId": {retro:S1}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_retrospectives" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"

  Scenario: The tools are refused while the app is off
    Given the sprint "S1" has an open retrospective board
    And the app "retrospective" is switched off in the project "KAN"
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "get_retrospective" with arguments
      """
      {"projectId": {project:KAN}, "retrospectiveId": {retro:S1}}
      """
    Then the MCP tool call fails with "APP_DISABLED"

  Scenario: An unauthenticated call is rejected
    When the client calls the MCP tool "list_retrospectives" with arguments
      """
      {"projectId": 1}
      """
    Then the response status is 401
