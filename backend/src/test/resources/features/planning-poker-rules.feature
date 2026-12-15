@apps @poker
Feature: Planning poker limits and guards

  One open vote per story holds in the database too; a vote has at most 20 rounds and a story keeps at most 20
  votes; only Scrum Master and developer members play, an administrator outside the project does not; a vote
  on a story that left the backlog can only be closed, and the cards of a member who lost the voting role are
  dropped at the reveal. Poker events carry no card, no voter and no actor.

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "dev1" exists
    And the user "dev2" exists
    And the administrator "root" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "dev1" is TEAM_MEMBER of project "KAN"
    And "dev2" is TEAM_MEMBER of project "KAN"
    And the story "Login" exists in project "KAN" created by "po" with state ACCEPTED
    And the app "planning-poker" is enabled in the project "KAN"

  Scenario: Two openings at the same time give one vote, and the database keeps one open vote per story
    When "po" opens a vote on the story "Login" of project "KAN" twice at the same time
    Then one opening succeeded and the other got "POKER_VOTE_ALREADY_OPEN"
    And the database refuses a second open vote on the story "Login"
    And the story "Login" has 1 poker votes

  Scenario: A story keeps its last 20 votes
    Given 20 closed votes already exist on the story "Login"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    Then the response status is 201
    And the story "Login" has 20 poker votes
    When the client calls GET "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    Then the response field "$" has 20 items
    And the response field "$[0].state" is "OPEN"

  Scenario: A vote has at most 20 rounds
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    And the open vote on the story "Login" has already played 20 rounds
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/rounds"
    Then the response status is 409
    And the response field "$.code" is "POKER_LIMIT_REACHED"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/estimate" with body
      """
      {"effort": 3}
      """
    Then the response status is 200

  Scenario: An administrator outside the project facilitates but does not vote
    Given the client is logged in as "root"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    Then the response status is 201
    And the response field "$.voters" has 3 items
    When the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "3"}
      """
    Then the response status is 403
    When the client calls GET "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}"
    Then the response field "$.rounds[0].votes" has 0 items

  Scenario: A vote on a story that left the backlog can only be closed
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/return-to-sandbox"
    And the client is logged in as "dev1"
    When the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "3"}
      """
    Then the response status is 409
    And the response field "$.code" is "INVALID_STORY_STATE"
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/reveal"
    Then the response status is 409
    And the response field "$.code" is "INVALID_STORY_STATE"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/close"
    Then the response status is 200

  Scenario: The card of a member who lost the voting role during the round is dropped at the reveal
    Given the client is logged in as "po"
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
    And "dev2" is no longer a member of project "KAN"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/reveal"
    Then the response status is 200
    And the response field "$.rounds[0].votes" has 1 items
    And the response field "$.rounds[0].votes[0].voter.username" is "dev1"

  Scenario: A round closed before its reveal sends a notice and keeps its cards hidden
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    And the client is logged in as "dev1"
    And the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "8"}
      """
    And "dev2" opens an event stream
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/close"
    Then the event stream of "dev2" receives "pokerVote.updated" with
      | $.item.state       | CLOSED |
      | $.item.roundNumber | 1      |
      | $.item.roundState  | VOTING |
    And the event is a poker vote notice
    Given the client is logged in as "dev2"
    When the client calls GET "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    Then the response field "$[0].rounds[0].votes[0].card" is null
    And the poker vote of the response hides every card but the own card "none"

  Scenario: A member who lost the Scrum Team rights gets no poker event replayed
    Given "dev2" opens an event stream
    And the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    And the event stream of "dev2" receives "pokerVote.created"
    And "dev2" is no longer a member of project "KAN"
    And the client is logged in as "dev1"
    And the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "5"}
      """
    When "dev2" reconnects the event stream with the header Last-Event-ID after the last received event
    Then the event stream of "dev2" receives "reset" as the next event
    And the event stream of "dev2" receives no event
