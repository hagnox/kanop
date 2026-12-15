@apps @poker
Feature: Planning poker rounds and closing

  After a reveal the facilitator starts another round: everybody plays again, the earlier rounds are kept with
  their cards, and the cards of the new round stay hidden until it is revealed in turn. A vote can be closed
  without setting the estimate; its rounds stay readable.

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "dev1" exists
    And the user "dev2" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "dev1" is TEAM_MEMBER of project "KAN"
    And "dev2" is TEAM_MEMBER of project "KAN"
    And the story "Login" exists in project "KAN" created by "po" with state ACCEPTED
    And the app "planning-poker" is enabled in the project "KAN"
    And the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    And the client is logged in as "dev1"
    And the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "3"}
      """
    And the client is logged in as "dev2"
    And the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "13"}
      """

  Scenario: A second round after the reveal keeps the first one and hides its own cards
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/rounds"
    Then the response status is 409
    And the response field "$.code" is "INVALID_POKER_STATE"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/reveal"
    Then the response status is 200
    Given "dev2" opens an event stream
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/rounds"
    Then the response status is 200
    And the response field "$.round" is "2"
    And the response field "$.roundState" is "VOTING"
    And the response field "$.rounds" has 2 items
    And the response field "$.rounds[0].votes[0].card" is "3"
    And the response field "$.rounds[0].votes[1].card" is "13"
    And the response field "$.rounds[1].votes" has 0 items
    And the event stream of "dev2" receives "pokerVote.updated" with
      | $.item.roundNumber | 2       |
      | $.item.roundState  | VOTING  |
    And the event is a poker vote notice
    Given the client is logged in as "dev1"
    When the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "8"}
      """
    Then the response status is 200
    And the poker vote of the response hides every card but the own card "8"
    And the response field "$.rounds[0].votes[0].card" is "3"
    And the event stream of "dev2" receives "pokerVote.updated"
    And the event is a poker vote notice
    Given the client is logged in as "dev2"
    When the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "8"}
      """
    Then the response status is 200
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/reveal"
    Then the response field "$.rounds[1].votes[0].card" is "8"
    And the response field "$.rounds[1].votes[1].card" is "8"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/estimate" with body
      """
      {"effort": 8}
      """
    Then the response status is 200
    And the response field "$.state" is "CLOSED"
    And the response field "$.rounds" has 2 items

  Scenario: The facilitator closes a vote without an estimate; the rounds stay readable
    Given the client is logged in as "dev1"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/close"
    Then the response status is 403
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/close"
    Then the response status is 200
    And the response field "$.state" is "CLOSED"
    And the response field "$.estimate" is null
    And the response field "$.closedBy.username" is "po"
    And the story "Login" has the state ACCEPTED
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/close"
    Then the response status is 409
    And the response field "$.code" is "INVALID_POKER_STATE"
    Given the client is logged in as "dev2"
    When the client calls GET "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    Then the response status is 200
    And the response field "$[0].state" is "CLOSED"
    And the response field "$[0].rounds[0].votes" has 2 items
    And the poker vote of the response hides every card but the own card "13"
    When the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "5"}
      """
    Then the response status is 409
    And the response field "$.code" is "INVALID_POKER_STATE"
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    Then the response status is 201
    When the client calls GET "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    Then the response field "$" has 2 items
    And the response field "$[0].state" is "OPEN"

  Scenario: A vote can be held on a story of a Kanban project
    Given the project "KBN" exists with owner "alice"
    And the project "KBN" is of type KANBAN
    And "dev1" is TEAM_MEMBER of project "KBN"
    And the story "Search" exists in project "KBN" created by "alice" with state ACCEPTED
    And the app "planning-poker" is enabled in the project "KBN"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:KBN}/poker-votes?storyId={story:Search}"
    Then the response status is 201
    Given the client is logged in as "dev1"
    When the client calls PUT "/api/v1/projects/{project:KBN}/poker-votes/{poker:Search}/card" with body
      """
      {"card": "2"}
      """
    Then the response status is 200
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:KBN}/poker-votes/{poker:Search}/close"
    Then the response status is 200
