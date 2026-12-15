@apps @poker
Feature: Planning poker votes

  The planning-poker app. The Product Owner or Scrum Master
  opens a vote on an accepted or estimated story, the Scrum Master and the developers play cards of the
  project's scale, hidden from everybody else until the reveal, then the facilitator sets the agreed value
  through the estimate rule. Only the Scrum Team reads votes; while the app is not active every write is
  refused and the stored votes are hidden.

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "dev1" exists
    And the user "dev2" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "dev1" is TEAM_MEMBER of project "KAN"
    And "dev2" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the story "Login" exists in project "KAN" created by "po" with state ESTIMATED
    And the story "Search" exists in project "KAN" created by "po" with state ACCEPTED
    And the story "Idea" exists in project "KAN" created by "sh" with state SUGGESTED
    And the app "planning-poker" is enabled in the project "KAN"

  Scenario: The app is in the catalogue
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/apps/planning-poker"
    Then the response status is 200
    And the response field "$.name" is "Planning poker"
    And the response field "$.docsPath" is "user-guide/apps/"
    And the response field "$.active" is true

  Scenario: Two developers vote and neither sees the other's card before the reveal
    Given "dev1" opens an event stream
    And "dev2" opens an event stream
    And "po" opens an event stream
    And "sh" opens an event stream
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    Then the response status is 201
    And the response field "$.state" is "OPEN"
    And the response field "$.storyName" is "Login"
    And the response field "$.round" is "1"
    And the response field "$.roundState" is "VOTING"
    And the response field "$.scale" is "FIBONACCI"
    And the response field "$.cards" has 12 items
    And the response field "$.cards[11]" is "?"
    And the response field "$.voters" has 4 items
    And the response field "$.openedBy.username" is "po"
    And the event stream of "dev1" receives "pokerVote.created" with
      | $.entity           | pokerVote     |
      | $.id               | {poker:Login} |
      | $.projectId        | {project:KAN} |
      | $.item.voteId      | {poker:Login} |
      | $.item.storyId     | {story:Login} |
      | $.item.state       | OPEN          |
      | $.item.roundNumber | 1             |
      | $.item.roundState  | VOTING        |
    And the event is a poker vote notice
    Given the client is logged in as "dev1"
    When the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "8"}
      """
    Then the response status is 200
    And the poker vote of the response hides every card but the own card "8"
    And the response field "$.rounds[0].votes" has 1 items
    And the response field "$.rounds[0].votes[0].voter.username" is "dev1"
    And the event stream of "dev1" receives "pokerVote.updated"
    And the event is a poker vote notice
    And the event stream of "dev2" receives "pokerVote.updated"
    And the event is a poker vote notice
    And the event stream of "po" receives "pokerVote.updated"
    And the event is a poker vote notice
    Given the client is logged in as "dev2"
    When the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "13"}
      """
    Then the response status is 200
    And the poker vote of the response hides every card but the own card "13"
    And the response field "$.rounds[0].votes" has 2 items
    And the event stream of "dev1" receives "pokerVote.updated"
    And the event is a poker vote notice
    And the event stream of "dev2" receives "pokerVote.updated"
    And the event is a poker vote notice
    And the event stream of "po" receives "pokerVote.updated"
    When the client calls GET "/api/v1/projects/{project:KAN}/poker-votes"
    Then the response status is 200
    And the response field "$" has 1 items
    And the poker vote of the response hides every card but the own card "13"
    Given the client is logged in as "dev1"
    When the client calls GET "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}"
    Then the poker vote of the response hides every card but the own card "8"
    And the response field "$.rounds[0].votes[0].votedAt" is not null
    And the client remembers the response field "$.rounds[0].votes[0].votedAt"
    When the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "5"}
      """
    Then the response status is 200
    And the poker vote of the response hides every card but the own card "5"
    And the response field "$.rounds[0].votes" has 2 items
    And the response field "$.rounds[0].votes[0].votedAt" is the remembered value
    And the event stream of "dev1" receives "pokerVote.updated"
    And the event is a poker vote notice
    And the event stream of "dev2" receives no event
    And the event stream of "po" receives no event
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}"
    Then the response status is 200
    And the poker vote of the response hides every card but the own card "none"
    And the event stream of "sh" receives no event

  Scenario: The facilitator reveals the cards and sets the agreed value as the estimate
    Given the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Search}"
    Then the response status is 201
    When the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Search}/card" with body
      """
      {"card": "3"}
      """
    Then the response status is 200
    Given the client is logged in as "dev1"
    When the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Search}/card" with body
      """
      {"card": "5"}
      """
    Then the response status is 200
    Given "dev2" opens an event stream
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Search}/reveal"
    Then the response status is 200
    And the response field "$.roundState" is "REVEALED"
    And the response field "$.rounds[0].revealedAt" is not null
    And the response field "$.rounds[0].votes[0].voter.username" is "sm"
    And the response field "$.rounds[0].votes[0].card" is "3"
    And the response field "$.rounds[0].votes[1].card" is "5"
    And the event stream of "dev2" receives "pokerVote.updated" with
      | $.item.roundState | REVEALED |
    And the event is a poker vote notice
    Given the client is logged in as "dev1"
    When the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Search}/card" with body
      """
      {"card": "8"}
      """
    Then the response status is 409
    And the response field "$.code" is "INVALID_POKER_STATE"
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Search}/estimate" with body
      """
      {"effort": 5}
      """
    Then the response status is 200
    And the response field "$.state" is "CLOSED"
    And the response field "$.estimate" is the number 5
    And the response field "$.closedBy.username" is "po"
    And the story "Search" has the state ESTIMATED
    And the event stream of "dev2" receives "story.moved" with
      | $.item.name  | Search    |
      | $.item.state | ESTIMATED |
    When the client calls GET "/api/v1/projects/{project:KAN}/poker-votes"
    Then the response field "$" has 0 items
    When the client calls GET "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Search}"
    Then the response field "$" has 1 items
    And the response field "$[0].rounds[0].votes[1].card" is "5"

  Scenario Outline: Only the Product Owner and the Scrum Master facilitate, only the team votes
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Search}"
    Then the response status is <open>
    When the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "2"}
      """
    Then the response status is <vote>
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/reveal"
    Then the response status is <reveal>

    Examples:
      | user  | open | vote | reveal |
      | dev1  | 403  | 200  | 403    |
      | po    | 201  | 403  | 200    |
      | sm    | 201  | 200  | 200    |
      | alice | 201  | 200  | 200    |
      | sh    | 403  | 403  | 403    |

  Scenario: A developer cannot set the estimate of a revealed vote
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    And the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/reveal"
    And the client is logged in as "dev1"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/estimate" with body
      """
      {"effort": 3}
      """
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"

  Scenario: Stakeholders read nothing and outsiders do not learn that the project exists
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    And the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/poker-votes"
    Then the response status is 403
    When the client calls GET "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}"
    Then the response status is 403
    Given the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/poker-votes"
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"
    Given the project "KAN" is public
    And "out" opens an event stream watching "KAN"
    And the client is logged in as "dev1"
    When the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "1"}
      """
    Then the response status is 200
    And the event stream of "out" receives no event

  Scenario: The rules of a vote
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Idea}"
    Then the response status is 409
    And the response field "$.code" is "INVALID_STORY_STATE"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId=999999"
    Then the response status is 404
    And the response field "$.code" is "STORY_NOT_FOUND"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    Then the response status is 201
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    Then the response status is 409
    And the response field "$.code" is "POKER_VOTE_ALREADY_OPEN"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/estimate" with body
      """
      {"effort": 3}
      """
    Then the response status is 409
    And the response field "$.code" is "INVALID_POKER_STATE"
    When the client calls GET "/api/v1/projects/{project:KAN}/poker-votes/999999"
    Then the response status is 404
    And the response field "$.code" is "POKER_VOTE_NOT_FOUND"
    Given the client is logged in as "dev1"
    When the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "4"}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"
    When the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "?"}
      """
    Then the response status is 200
    And the poker vote of the response hides every card but the own card "?"

  Scenario: The integer scale gives its own deck
    Given the client is logged in as "alice"
    And the client calls PUT "/api/v1/projects/{project:KAN}" with body
      """
      {"name": "KAN", "startDate": "2030-01-01", "planningPoker": "INTEGER", "privateProject": true, "type": "SCRUM"}
      """
    And the response status is 200
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    Then the response status is 201
    And the response field "$.scale" is "INTEGER"
    And the response field "$.cards" has 22 items
    And the response field "$.cards[20]" is "20"
    Given the client is logged in as "dev1"
    When the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "4"}
      """
    Then the response status is 200

  Scenario Outline: With the app off every write is refused and the votes are hidden
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    And <inactive>
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Search}"
    Then the response status is 409
    And the response field "$.code" is "<code>"
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/reveal"
    Then the response status is 409
    And the response field "$.code" is "<code>"
    When the client calls GET "/api/v1/projects/{project:KAN}/poker-votes"
    Then the response status is 200
    And the response field "$" has 0 items
    When the client calls GET "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}"
    Then the response status is 404
    And the response field "$.code" is "POKER_VOTE_NOT_FOUND"
    Given the client is logged in as "dev1"
    When the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "3"}
      """
    Then the response status is 409
    And the response field "$.code" is "<code>"

    Examples:
      | inactive                                                                        | code             |
      | the client calls POST "/api/v1/projects/{project:KAN}/apps/planning-poker/disable" | APP_DISABLED     |

  Scenario: The votes are kept while the app is off and come back as they were
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    And the client is logged in as "dev1"
    And the client calls PUT "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}/card" with body
      """
      {"card": "21"}
      """
    And the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/apps/planning-poker/disable"
    When the client calls POST "/api/v1/projects/{project:KAN}/apps/planning-poker/enable"
    Then the response status is 200
    Given the client is logged in as "dev1"
    When the client calls GET "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}"
    Then the response status is 200
    And the response field "$.state" is "OPEN"
    And the poker vote of the response hides every card but the own card "21"

  Scenario: The votes of an archived project are read only
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Login}"
    And the project "KAN" is archived
    When the client calls POST "/api/v1/projects/{project:KAN}/poker-votes?storyId={story:Search}"
    Then the response status is 403
    When the client calls GET "/api/v1/projects/{project:KAN}/poker-votes/{poker:Login}"
    Then the response status is 200
