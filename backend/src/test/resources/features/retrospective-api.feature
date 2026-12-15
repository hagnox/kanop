@apps @retrospective
Feature: Retrospective board API

  The retrospective app gives each sprint one board: the Product Owner or Scrum Master opens it from a template
  and closes it; the members of the project except the stakeholders add cards and have three votes each. The
  cards are anonymous: no answer and no event tells another member who wrote a card or who voted, the author
  edits or deletes their own card. Without the app active the boards are kept and hidden.

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists with first name "Tina" and last name "Member"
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
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the app "retrospective" is enabled in the project "KAN"

  Scenario: The app is in the catalogue
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/apps/retrospective"
    Then the response status is 200
    And the response field "$.name" is "Retrospective board"
    And the response field "$.docsPath" is "user-guide/apps/"
    And the response field "$.active" is true

  Scenario Outline: The Scrum Master opens the board of a sprint from a template (<template>)
    Given the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives" with body
      """
      {"sprintId": {sprint:S1}<template>}
      """
    Then the response status is 201
    And the response field "$.sprintId" is the id "{sprint:S1}"
    And the response field "$.state" is "OPEN"
    And the response field "$.template" is "<name>"
    And the response field "$.columns[0]" is "<first>"
    And the response field "$.columns" has 3 items
    And the response field "$.votesPerMember" is the number 3
    And the response field "$.canManage" is true
    And the response field "$.openedBy.username" is "sm"
    And the response field "$.cards" has 0 items
    When the client calls GET "/api/v1/projects/{project:KAN}/retrospectives?sprintId={sprint:S1}"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].cardCount" is the number 0
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives" with body
      """
      {"sprintId": {sprint:S1}}
      """
    Then the response status is 409
    And the response field "$.code" is "RETROSPECTIVE_EXISTS"

    Examples:
      | template                               | name                | first |
      |                                        | KEEP_IMPROVE_IDEAS  | keep  |
      | , "template": "START_STOP_CONTINUE"    | START_STOP_CONTINUE | start |

  Scenario Outline: Only the Product Owner, the Scrum Master and administrators open a board (<user>)
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives" with body
      """
      {"sprintId": {sprint:S1}}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | po    | 201    |
      | sm    | 201    |
      | alice | 201    |
      | root  | 201    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario Outline: The members read the board, an outsider does not learn the project exists (<user>)
    Given the sprint "S1" has an open retrospective board
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}"
    Then the response status is <status>
    When the client calls GET "/api/v1/projects/{project:KAN}/retrospectives"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | tm   | 200    |
      | sh   | 200    |
      | root | 200    |
      | out  | 404    |

  Scenario: A reader of a public project who is not a member cannot read the board
    Given the project "KAN" is public
    And the sprint "S1" has an open retrospective board
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}"
    Then the response status is 403

  Scenario Outline: The members except the stakeholders add cards (<user>)
    Given the sprint "S1" has an open retrospective board
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards" with body
      """
      {"column": "keep", "text": "Pairing on reviews"}
      """
    Then the response status is <status>

    Examples:
      | user | status |
      | tm   | 201    |
      | po   | 201    |
      | sm   | 201    |
      | root | 201    |
      | sh   | 403    |
      | out  | 404    |

  Scenario: An archived project keeps its board read only
    Given the sprint "S1" has an open retrospective board
    And "tm" wrote the card "Pairing on reviews" in the column "keep" of the retrospective of "S1"
    And the project "KAN" is archived
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}"
    Then the response status is 200
    And the response field "$.canContribute" is false
    And the response field "$.cards[0].canEdit" is false
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards" with body
      """
      {"column": "keep", "text": "More pairing"}
      """
    Then the response status is 403

  Scenario: A card is shown without its author to the others, the author sees it as theirs
    Given the sprint "S1" has an open retrospective board
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards" with body
      """
      {"column": "improve", "text": "  Too many meetings  "}
      """
    Then the response status is 201
    And the response field "$.cards[0].text" is "Too many meetings"
    And the response field "$.cards[0].column" is "improve"
    And the response field "$.cards[0].mine" is true
    And the response field "$.cards[0].canEdit" is true
    And the response field "$.cards[0].canDelete" is true
    Given the client is logged in as "tm2"
    When the client calls GET "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}"
    Then the response status is 200
    And the response field "$.cards[0].text" is "Too many meetings"
    And the response field "$.cards[0].mine" is false
    And the response field "$.cards[0].canEdit" is false
    And the response field "$.cards[0].canDelete" is false
    And the response does not mention the user "tm"
    Given the client is logged in as "sm"
    When the client calls GET "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}"
    Then the response field "$.cards[0].mine" is false
    And the response field "$.cards[0].canEdit" is false
    And the response field "$.cards[0].canDelete" is true
    And the response does not mention the user "tm"
    Given the client is logged in as "root"
    When the client calls GET "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}"
    Then the response field "$.cards[0].mine" is false
    And the response does not mention the user "tm"

  Scenario: The author edits and deletes their own card, the others cannot edit it
    Given the sprint "S1" has an open retrospective board
    And "tm" wrote the card "Slow CI" in the column "improve" of the retrospective of "S1"
    And the client is logged in as "tm2"
    When the client calls PUT "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Slow CI}" with body
      """
      {"column": "improve", "text": "Changed by another"}
      """
    Then the response status is 403
    When the client calls DELETE "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Slow CI}"
    Then the response status is 403
    Given the client is logged in as "sm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Slow CI}" with body
      """
      {"column": "improve", "text": "Changed by the facilitator"}
      """
    Then the response status is 403
    Given the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Slow CI}" with body
      """
      {"column": "ideas", "text": "Cache the build"}
      """
    Then the response status is 200
    And the response field "$.cards[0].text" is "Cache the build"
    And the response field "$.cards[0].column" is "ideas"
    And the response field "$.cards[0].edited" is true
    When the client calls DELETE "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Cache the build}"
    Then the response status is 200
    And the response field "$.cards" has 0 items

  Scenario: The Product Owner or Scrum Master removes any card with its votes
    Given the sprint "S1" has an open retrospective board
    And "tm" wrote the card "Off topic" in the column "ideas" of the retrospective of "S1"
    And "tm2" voted for the card "Off topic"
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Off topic}"
    Then the response status is 200
    And the retrospective of "S1" has 0 cards and 0 votes

  Scenario Outline: A card goes into a column of the board's template (<column>)
    Given the sprint "S1" has an open retrospective board
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards" with body
      """
      {"column": "<column>", "text": "Something"}
      """
    Then the response status is <status>

    Examples:
      | column  | status |
      | ideas   | 201    |
      | stop    | 400    |
      |         | 400    |

  Scenario: Each member has three votes per board, counted without the voters
    Given the sprint "S1" has an open retrospective board
    And "tm2" wrote the card "One" in the column "keep" of the retrospective of "S1"
    And "tm2" wrote the card "Two" in the column "keep" of the retrospective of "S1"
    And "tm2" wrote the card "Three" in the column "improve" of the retrospective of "S1"
    And "tm2" wrote the card "Four" in the column "ideas" of the retrospective of "S1"
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:One}/vote"
    Then the response status is 200
    And the response field "$.votesLeft" is the number 2
    And the response field "$.cards[0].votes" is the number 1
    And the response field "$.cards[0].voted" is true
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:One}/vote"
    Then the response status is 200
    And the response field "$.votesLeft" is the number 2
    And the response field "$.cards[0].votes" is the number 1
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Two}/vote"
    And the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Three}/vote"
    Then the response status is 200
    And the response field "$.votesLeft" is the number 0
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Four}/vote"
    Then the response status is 409
    And the response field "$.code" is "RETROSPECTIVE_NO_VOTES_LEFT"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Three}/vote"
    Then the response status is 200
    And the response field "$.votesLeft" is the number 1
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Four}/vote"
    Then the response status is 200
    And the response field "$.votesLeft" is the number 0
    Given the client is logged in as "tm2"
    When the client calls GET "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}"
    Then the response field "$.votesLeft" is the number 3
    And the response field "$.cards[0].votes" is the number 1
    And the response field "$.cards[0].voted" is false
    And the response does not mention the user "tm"
    Given the client is logged in as "sh"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Four}/vote"
    Then the response status is 403
    When the client calls GET "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}"
    Then the response field "$.votesLeft" is the number 0
    And the response field "$.canContribute" is false

  Scenario Outline: The Scrum Master closes the board, which then takes no more cards or votes (<user>)
    Given the sprint "S1" has an open retrospective board
    And "tm" wrote the card "Keep the demo" in the column "keep" of the retrospective of "S1"
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/close"
    Then the response status is <status>

    Examples:
      | user | status |
      | sm   | 200    |
      | po   | 200    |
      | tm   | 403    |
      | sh   | 403    |
      | out  | 404    |

  Scenario: A closed board is read only
    Given the sprint "S1" has an open retrospective board
    And "tm" wrote the card "Keep the demo" in the column "keep" of the retrospective of "S1"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/close"
    Then the response status is 200
    And the response field "$.state" is "CLOSED"
    And the response field "$.closedBy.username" is "sm"
    And the response field "$.closedAt" is not null
    And the response field "$.canManage" is false
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/close"
    Then the response status is 409
    And the response field "$.code" is "RETROSPECTIVE_CLOSED"
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}"
    Then the response status is 200
    And the response field "$.canContribute" is false
    And the response field "$.votesLeft" is the number 0
    And the response field "$.cards[0].canEdit" is false
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards" with body
      """
      {"column": "keep", "text": "Late card"}
      """
    Then the response status is 409
    And the response field "$.code" is "RETROSPECTIVE_CLOSED"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Keep the demo}/vote"
    Then the response status is 409
    When the client calls DELETE "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Keep the demo}"
    Then the response status is 409

  Scenario: A board or card of another project or board is not found
    Given the project "OTH" exists with owner "alice"
    And the sprint "S1" has an open retrospective board
    And "tm" wrote the card "Elsewhere" in the column "keep" of the retrospective of "S1"
    And the app "retrospective" is enabled in the project "OTH"
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:OTH}/retrospectives/{retro:S1}"
    Then the response status is 404
    And the response field "$.code" is "RETROSPECTIVE_NOT_FOUND"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/999999/vote"
    Then the response status is 404
    And the response field "$.code" is "RETROSPECTIVE_CARD_NOT_FOUND"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives" with body
      """
      {"sprintId": 999999}
      """
    Then the response status is 404
    And the response field "$.code" is "SPRINT_NOT_FOUND"

  Scenario Outline: Without the app active the boards are refused and kept (<case>)
    Given the sprint "S1" has an open retrospective board
    And "tm" wrote the card "Kept card" in the column "keep" of the retrospective of "S1"
    And <state>
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}"
    Then the response status is 409
    And the response field "$.code" is "<code>"
    When the client calls GET "/api/v1/projects/{project:KAN}/retrospectives"
    Then the response status is 409
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards" with body
      """
      {"column": "keep", "text": "Refused"}
      """
    Then the response status is 409
    And the response field "$.code" is "<code>"
    Given the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives" with body
      """
      {"sprintId": {sprint:S2}}
      """
    Then the response status is 409
    And the response field "$.code" is "<code>"
    And the retrospective of "S1" has 1 cards and 0 votes

    Examples:
      | case                     | state                                                                  | code             |
      | app switched off         | the app "retrospective" is switched off in the project "KAN"           | APP_DISABLED     |

  Scenario: Switching the app off and on again brings the board back as it was
    Given the sprint "S1" has an open retrospective board
    And "tm" wrote the card "Kept card" in the column "keep" of the retrospective of "S1"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/apps/retrospective/disable"
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}"
    Then the response status is 409
    And the response field "$.code" is "APP_DISABLED"
    When the client calls POST "/api/v1/projects/{project:KAN}/apps/retrospective/enable"
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}"
    Then the response status is 200
    And the response field "$.cards[0].text" is "Kept card"

  Scenario Outline: The sprint retrospective text stays free and editable without the app (<case>)
    Given <state>
    And the client is logged in as "sm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}" with body
      """
      {"goal": "S1", "startDate": "2030-01-01", "endDate": "2030-01-14", "retrospective": "Keep the demo"}
      """
    Then the response status is 200
    And the response field "$.retrospective" is "Keep the demo"

    Examples:
      | case             | state                                                       |
      | app switched off | the app "retrospective" is switched off in the project "KAN" |

  Scenario: Cards and votes reach the other members as the id of the board, without author
    Given the sprint "S1" has an open retrospective board
    And "tm" opens an event stream
    And "tm2" opens an event stream
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards" with body
      """
      {"column": "keep", "text": "Live card"}
      """
    Then the response status is 201
    And the event stream of "tm2" receives "retrospective.updated" with
      | $.projectId      | {project:KAN} |
      | $.id             | {retro:S1}    |
      | $.actorId        | null          |
      | $.originClientId | null          |
      | $.item           | null          |
    And the event does not mention the user "tm"
    And the event stream of "tm" receives "retrospective.updated" with
      | $.actorId | null |
      | $.item    | null |
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Live card}/vote"
    Then the response status is 200
    And the event stream of "tm2" receives "retrospective.updated" with
      | $.actorId | null |
      | $.item    | null |
    And the event does not mention the user "tm"

  Scenario: Opening and closing the board reach the members, nothing reaches a watcher of a public project
    Given the project "KAN" is public
    And "tm" opens an event stream
    And "out" opens an event stream watching "KAN"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives" with body
      """
      {"sprintId": {sprint:S1}}
      """
    Then the response status is 201
    And the event stream of "tm" receives "retrospective.created" with
      | $.id   | {retro:S1} |
      | $.item | null       |
    And the event stream of "out" receives no event
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/close"
    Then the response status is 200
    And the event stream of "tm" receives "retrospective.closed" with
      | $.id | {retro:S1} |
    And the event stream of "out" receives "sprint.updated"
    And the event stream of "out" receives no event

  Scenario: A board opens only on a sprint in progress or done
    Given the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives" with body
      """
      {"sprintId": {sprint:S2}}
      """
    Then the response status is 409
    And the response field "$.code" is "INVALID_SPRINT_STATE"

  Scenario: A member writes at most 30 cards on a board
    Given the sprint "S1" has an open retrospective board
    And "tm" wrote 30 cards in the column "keep" of the retrospective of "S1"
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards" with body
      """
      {"column": "keep", "text": "One too many"}
      """
    Then the response status is 409
    And the response field "$.code" is "RETROSPECTIVE_CARD_LIMIT"
    Given the client is logged in as "tm2"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards" with body
      """
      {"column": "keep", "text": "Another member still writes"}
      """
    Then the response status is 201

  Scenario: A board holds at most 200 cards
    Given the sprint "S1" has an open retrospective board
    And "po" wrote 200 cards in the column "ideas" of the retrospective of "S1"
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards" with body
      """
      {"column": "keep", "text": "No room left"}
      """
    Then the response status is 409
    And the response field "$.code" is "RETROSPECTIVE_CARD_LIMIT"

  Scenario Outline: A card text keeps line breaks and tabs and refuses other control characters (<case>)
    Given the sprint "S1" has an open retrospective board
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards" with body
      """
      {"column": "keep", "text": "<text>"}
      """
    Then the response status is <status>

    Examples:
      | case                | text                    | status |
      | line break and tab  | First line\\nSecond\\tend | 201    |
      | line separator      | Hidden line        | 400    |
      | right-to-left mark  | Reversed‮text      | 400    |
      | null character      | Null\u0000char          | 400    |

  Scenario: Two simultaneous opens of the same sprint give one board
    When these requests are sent at the same time
      | user | method | path                                           | body                      |
      | sm   | POST   | /api/v1/projects/{project:KAN}/retrospectives  | {"sprintId": {sprint:S1}} |
      | po   | POST   | /api/v1/projects/{project:KAN}/retrospectives  | {"sprintId": {sprint:S1}} |
    Then 1 of these requests answered 201
    And 1 of these requests answered 409 with the code "RETROSPECTIVE_EXISTS"

  Scenario: Simultaneous votes never go past three per member
    Given the sprint "S1" has an open retrospective board
    And "tm2" wrote the card "One" in the column "keep" of the retrospective of "S1"
    And "tm2" wrote the card "Two" in the column "keep" of the retrospective of "S1"
    And "tm2" wrote the card "Three" in the column "keep" of the retrospective of "S1"
    And "tm2" wrote the card "Four" in the column "keep" of the retrospective of "S1"
    And "tm2" wrote the card "Five" in the column "keep" of the retrospective of "S1"
    When these requests are sent at the same time
      | user | method | path                                                                   |
      | tm   | POST   | /api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:One}/vote   |
      | tm   | POST   | /api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Two}/vote   |
      | tm   | POST   | /api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Three}/vote |
      | tm   | POST   | /api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Four}/vote  |
      | tm   | POST   | /api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Five}/vote  |
    Then 3 of these requests answered 200
    And 2 of these requests answered 409 with the code "RETROSPECTIVE_NO_VOTES_LEFT"
    And the retrospective of "S1" has 5 cards and 3 votes

  Scenario: Simultaneous votes of one member on one card count once
    Given the sprint "S1" has an open retrospective board
    And "tm2" wrote the card "One" in the column "keep" of the retrospective of "S1"
    When these requests are sent at the same time
      | user | method | path                                                                         |
      | tm   | POST   | /api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:One}/vote |
      | tm   | POST   | /api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:One}/vote |
    Then 2 of these requests answered 200
    And the retrospective of "S1" has 1 cards and 1 votes
