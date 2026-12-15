@mcp @apps @poker
Feature: MCP planning poker tools

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "dev1" exists
    And the user "dev2" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "dev1" is TEAM_MEMBER of project "KAN"
    And "dev2" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the story "Login" exists in project "KAN" created by "po" with state ACCEPTED
    And the app "planning-poker" is enabled in the project "KAN"

  Scenario: The planning poker tools are listed, none of them destructive
    Given the client has an MCP token for the user "dev1"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_poker_votes       |
      | get_poker_vote         |
      | open_poker_vote        |
      | play_poker_vote_card   |
      | reveal_poker_vote      |
      | start_poker_vote_round |
      | estimate_poker_vote    |
      | close_poker_vote       |
    And the MCP tool "list_poker_votes" has the parameters "projectId,storyId"
    And the MCP tool "play_poker_vote_card" has the parameters "projectId,voteId,card"
    And the MCP tool "estimate_poker_vote" has the parameters "projectId,voteId,effort"
    And the MCP tool "close_poker_vote" is not marked destructive
    And the MCP tool "estimate_poker_vote" is not marked destructive

  Scenario: A vote from opening to the estimate, the cards hidden until the reveal
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "open_poker_vote" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.state" is "OPEN"
    Given the client has an MCP token for the user "dev1"
    When the client calls the MCP tool "play_poker_vote_card" with arguments
      """
      {"projectId": {project:KAN}, "voteId": {poker:Login}, "card": "3"}
      """
    Then the MCP tool call succeeds
    And the poker vote of the MCP tool result hides every card but the own card "3"
    Given the client has an MCP token for the user "dev2"
    When the client calls the MCP tool "play_poker_vote_card" with arguments
      """
      {"projectId": {project:KAN}, "voteId": {poker:Login}, "card": "8"}
      """
    Then the MCP tool call succeeds
    And the poker vote of the MCP tool result hides every card but the own card "8"
    When the client calls the MCP tool "list_poker_votes" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items
    And the poker vote of the MCP tool result hides every card but the own card "8"
    Given the client has an MCP token for the user "dev1"
    When the client calls the MCP tool "get_poker_vote" with arguments
      """
      {"projectId": {project:KAN}, "voteId": {poker:Login}}
      """
    Then the MCP tool call succeeds
    And the poker vote of the MCP tool result hides every card but the own card "3"
    When the client calls the MCP tool "reveal_poker_vote" with arguments
      """
      {"projectId": {project:KAN}, "voteId": {poker:Login}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "reveal_poker_vote" with arguments
      """
      {"projectId": {project:KAN}, "voteId": {poker:Login}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.rounds[0].votes[0].card" is "3"
    And the MCP tool result field "$.rounds[0].votes[1].card" is "8"
    When the client calls the MCP tool "estimate_poker_vote" with arguments
      """
      {"projectId": {project:KAN}, "voteId": {poker:Login}, "effort": 5}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.state" is "CLOSED"
    And the story "Login" has the state ESTIMATED

  Scenario: A second round and a close without estimate
    Given the client has an MCP token for the user "po"
    And the client calls the MCP tool "open_poker_vote" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    And the client calls the MCP tool "reveal_poker_vote" with arguments
      """
      {"projectId": {project:KAN}, "voteId": {poker:Login}}
      """
    When the client calls the MCP tool "start_poker_vote_round" with arguments
      """
      {"projectId": {project:KAN}, "voteId": {poker:Login}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.round" is "2"
    When the client calls the MCP tool "close_poker_vote" with arguments
      """
      {"projectId": {project:KAN}, "voteId": {poker:Login}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.state" is "CLOSED"
    And the story "Login" has the state ACCEPTED

  Scenario: A developer cannot open a vote and a stakeholder reads nothing
    Given the client has an MCP token for the user "dev1"
    When the client calls the MCP tool "open_poker_vote" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "sh"
    When the client calls the MCP tool "list_poker_votes" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_poker_votes" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"

  Scenario: With the app switched off the tools refuse to write and list nothing
    Given the client has an MCP token for the user "po"
    And the client calls the MCP tool "open_poker_vote" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    When the client calls the MCP tool "disable_app" with arguments
      """
      {"projectId": {project:KAN}, "appId": "planning-poker"}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "reveal_poker_vote" with arguments
      """
      {"projectId": {project:KAN}, "voteId": {poker:Login}}
      """
    Then the MCP tool call fails with "APP_DISABLED"
    When the client calls the MCP tool "list_poker_votes" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 0 items

  Scenario: An unauthenticated call is rejected
    When the client calls the MCP tool "list_poker_votes" with arguments
      """
      {"projectId": 1}
      """
    Then the response status is 401
