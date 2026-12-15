@apps @retrospective
Feature: Retrospective actions and sprint summary

  The Product Owner or Scrum Master turns a card of an open board into an action: a task of the next sprint
  (urgent or recurrent) or a story in the sandbox, created by the task and story services and linked to the
  card. Closing the board adds a summary (the most voted cards of each column, then the actions) below the
  sprint retrospective text, which stays free and editable.

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists with first name "Tina" and last name "Member"
    And the user "tm2" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "tm2" is TEAM_MEMBER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the app "retrospective" is enabled in the project "KAN"
    And the sprint "S1" has an open retrospective board
    And "tm" wrote the card "Slow CI on the main branch" in the column "improve" of the retrospective of "S1"

  Scenario Outline: A card becomes a <type> task of the next sprint, linked to the card
    Given the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Slow CI on the main branch}/action" with body
      """
      {"kind": "TASK"<body>}
      """
    Then the response status is 201
    And the response field "$.cards[0].action.kind" is "TASK"
    And the response field "$.cards[0].action.name" is "<name>"
    And the response field "$.cards[0].action.sprintId" is the id "{sprint:S2}"
    And the response does not mention the user "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/tasks/{task:<name>}"
    Then the response status is 200
    And the response field "$.type" is "<type>"
    And the response field "$.sprintId" is the id "{sprint:S2}"
    And the response field "$.description" is "Slow CI on the main branch"
    And the response field "$.state" is "TODO"
    And the response does not mention the user "tm"

    Examples:
      | type      | body                                                      | name                       |
      | URGENT    |                                                           | Slow CI on the main branch |
      | RECURRENT | , "taskType": "RECURRENT", "name": "Check the CI timings" | Check the CI timings       |

  Scenario: A card becomes a story in the sandbox
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Slow CI on the main branch}/action" with body
      """
      {"kind": "STORY", "name": "Faster pipeline"}
      """
    Then the response status is 201
    And the response field "$.cards[0].action.kind" is "STORY"
    And the response field "$.cards[0].action.sprintId" is null
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Faster pipeline}"
    Then the response status is 200
    And the response field "$.state" is "SUGGESTED"
    And the response field "$.description" is "Slow CI on the main branch"
    And the response field "$.creator.username" is "po"

  Scenario: A card becomes one action only
    Given the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Slow CI on the main branch}/action" with body
      """
      {"kind": "STORY"}
      """
    Then the response status is 201
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Slow CI on the main branch}/action" with body
      """
      {"kind": "TASK"}
      """
    Then the response status is 409
    And the response field "$.code" is "RETROSPECTIVE_ACTION_EXISTS"

  Scenario: A task action needs a sprint after the board's sprint
    Given the sprint "S2" has an open retrospective board
    And "tm" wrote the card "Last sprint card" in the column "keep" of the retrospective of "S2"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S2}/cards/{card:Last sprint card}/action" with body
      """
      {"kind": "TASK"}
      """
    Then the response status is 409
    And the response field "$.code" is "NO_NEXT_SPRINT"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S2}/cards/{card:Last sprint card}/action" with body
      """
      {"kind": "STORY"}
      """
    Then the response status is 201

  Scenario Outline: Only the Product Owner or Scrum Master turns cards into actions (<user>)
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Slow CI on the main branch}/action" with body
      """
      {"kind": "STORY"}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | po    | 201    |
      | sm    | 201    |
      | alice | 201    |
      | tm    | 403    |

  Scenario: A deleted task leaves the card without action
    Given the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Slow CI on the main branch}/action" with body
      """
      {"kind": "TASK"}
      """
    Then the response status is 201
    When the client calls DELETE "/api/v1/projects/{project:KAN}/tasks/{task:Slow CI on the main branch}"
    Then the response status is 204
    When the client calls GET "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}"
    Then the response field "$.cards[0].action" is null

  Scenario: Closing the board adds the top cards and the actions below the sprint retrospective
    Given "tm" wrote the card "Pairing on reviews" in the column "keep" of the retrospective of "S1"
    And "tm2" wrote the card "Demo on Friday" in the column "keep" of the retrospective of "S1"
    And "tm2" wrote the card "Short stand-ups" in the column "keep" of the retrospective of "S1"
    And "po" wrote the card "Written release notes" in the column "keep" of the retrospective of "S1"
    And "tm" voted for the card "Short stand-ups"
    And "tm2" voted for the card "Short stand-ups"
    And "po" voted for the card "Short stand-ups"
    And "tm" voted for the card "Pairing on reviews"
    And "sm" voted for the card "Pairing on reviews"
    And "tm2" voted for the card "Written release notes"
    And "sm" voted for the card "Slow CI on the main branch"
    And the sprint "S1" has the retrospective text "Notes written during the sprint."
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Slow CI on the main branch}/action" with body
      """
      {"kind": "TASK", "name": "Cache the build"}
      """
    Then the response status is 201
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/close"
    Then the response status is 200
    And the sprint "S1" has the retrospective text
      """
      Notes written during the sprint.

      Retrospective board (Keep / Improve / Ideas)

      Keep
      - Short stand-ups (3 votes)
      - Pairing on reviews (2 votes)
      - Written release notes (1 vote)

      Improve
      - Slow CI on the main branch (1 vote)

      Ideas
      - No card

      Actions
      - Task KAN-T1 Cache the build
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}"
    Then the response does not mention the user "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}" with body
      """
      {"goal": "S1", "startDate": "2030-01-01", "endDate": "2030-01-14", "retrospective": "Edited after the board"}
      """
    Then the response status is 200
    And the response field "$.retrospective" is "Edited after the board"

  Scenario: The summary is written in the language of the user who closes the board
    Given the user "sm" uses the language "fr"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Slow CI on the main branch}/action" with body
      """
      {"kind": "STORY", "name": "Faster pipeline"}
      """
    Then the response status is 201
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/close"
    Then the response status is 200
    And the sprint "S1" has the retrospective text
      """
      Tableau de rétrospective (À garder / À améliorer / Idées)

      À garder
      - Aucune carte

      À améliorer
      - Slow CI on the main branch (aucun vote)

      Idées
      - Aucune carte

      Actions
      - Story KAN-1 Faster pipeline (bac à sable)
      """

  Scenario: Actions are refused on a closed board
    Given the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/close"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Slow CI on the main branch}/action" with body
      """
      {"kind": "STORY"}
      """
    Then the response status is 409
    And the response field "$.code" is "RETROSPECTIVE_CLOSED"

  Scenario: A card that became an action is not deleted
    Given the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Slow CI on the main branch}/action" with body
      """
      {"kind": "STORY", "name": "Faster pipeline"}
      """
    Then the response status is 201
    When the client calls DELETE "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Slow CI on the main branch}"
    Then the response status is 409
    And the response field "$.code" is "RETROSPECTIVE_ACTION_EXISTS"

  Scenario: A task action is refused when the next sprint is done
    Given the sprint "S0" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state DONE
    And the sprint "S2" has an open retrospective board
    And "tm" wrote the card "Before a done sprint" in the column "keep" of the retrospective of "S2"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S2}/cards/{card:Before a done sprint}/action" with body
      """
      {"kind": "TASK"}
      """
    Then the response status is 409
    And the response field "$.code" is "SPRINT_DONE"

  Scenario: A long sprint retrospective keeps its text and the actions, the card lines are shortened
    Given the sprint "S1" has a retrospective text of 9700 characters
    And "tm" wrote the card "A very long card that cannot fit whole in the little room left after the notes, it goes on and on and on and on and on and on and on and on and on and on and on and on" in the column "keep" of the retrospective of "S1"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/cards/{card:Slow CI on the main branch}/action" with body
      """
      {"kind": "TASK", "name": "Cache the build"}
      """
    Then the response status is 201
    When the client calls POST "/api/v1/projects/{project:KAN}/retrospectives/{retro:S1}/close"
    Then the response status is 200
    And the retrospective text of the sprint "S1" starts with 9700 characters "x", contains "- Task KAN-T1 Cache the build" and has at most 10000 characters
    And the retrospective text of the sprint "S1" starts with 9700 characters "x", contains "…" and has at most 10000 characters
