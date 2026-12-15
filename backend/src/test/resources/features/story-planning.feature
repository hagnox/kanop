Feature: Story planning

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the administrator "root" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT

  Scenario Outline: Planning a story
    Given the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/plan" with body
      """
      {"sprintId": {sprint:S1}}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | sm    | 200    |
      | root  | 200    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: A non-member of a public project cannot plan a story
    Given the project "KAN" is public
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the client is logged in as "out"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/plan" with body
      """
      {"sprintId": {sprint:S1}}
      """
    Then the response status is 403

  Scenario: An anonymous client cannot plan a story
    Given the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/plan" with body
      """
      {"sprintId": {sprint:S1}}
      """
    Then the response status is 401

  Scenario Outline: Planning actions are refused in an archived project
    Given the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" is planned in the sprint "S1"
    And the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/<action>" with body
      """
      {"sprintId": {sprint:S2}}
      """
    Then the response status is 403

    Examples:
      | action |
      | plan   |
      | unplan |
      | done   |
      | undone |

  Scenario: Planning a story adds it at the end of the sprint and updates the capacity
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Other" exists in project "KAN" created by "tm" with state ESTIMATED
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/plan" with body
      """
      {"sprintId": {sprint:S1}}
      """
    Then the response status is 200
    And the response field "$.state" is "PLANNED"
    And the response field "$.sprintId" is the id "{sprint:S1}"
    And the response field "$.rank" is the number 1
    And the response field "$.plannedAt" is not null
    And the response field "$.inProgressAt" is null
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:B}/plan" with body
      """
      {"sprintId": {sprint:S1}}
      """
    Then the response status is 200
    And the response field "$.rank" is the number 2
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}"
    Then the response field "$.capacity" is the number 6
    And the response field "$.plannedEffort" is the number 6
    And the response field "$.storyCount" is the number 2
    When the client calls GET "/api/v1/projects/{project:KAN}/stories?sprintId={sprint:S1}"
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[0].name" is "A"
    And the response field "$[1].name" is "B"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories?bucket=BACKLOG"
    Then the response field "$" has 1 items

  Scenario Outline: Planning a story at a given rank
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "C" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "D" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "S1"
    And the story "B" is planned in the sprint "S1"
    And the story "C" is planned in the sprint "S1"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:D}/plan" with body
      """
      {"sprintId": {sprint:S1}, "rank": <rank>}
      """
    Then the response status is 200
    And the response field "$.rank" is the number <expected>
    And the story "A" has the rank <a>
    And the story "B" has the rank <b>
    And the story "C" has the rank <c>

    Examples:
      | rank | expected | a | b | c |
      | 1    | 1        | 2 | 3 | 4 |
      | 2    | 2        | 1 | 3 | 4 |
      | 99   | 4        | 1 | 2 | 3 |

  Scenario: Planning in a sprint in progress starts the story above the finished ones
    Given the sprint "Live" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state IN_PROGRESS
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "New" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "Live"
    And the story "B" is done in the sprint "Live"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:New}/plan" with body
      """
      {"sprintId": {sprint:Live}}
      """
    Then the response status is 200
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.inProgressAt" is not null
    And the response field "$.rank" is the number 2
    And the story "A" has the rank 1
    And the story "B" has the rank 3
    And the story "B" has the state DONE

  Scenario Outline: Only an estimated story can be planned from the backlog
    Given the story "Login" exists in project "KAN" created by "tm" with state <state>
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/plan" with body
      """
      {"sprintId": {sprint:S1}}
      """
    Then the response status is 409
    And the response field "$.code" is "INVALID_STORY_STATE"

    Examples:
      | state     |
      | SUGGESTED |
      | ACCEPTED  |
      | DONE      |

  Scenario: A story cannot be planned in a done sprint
    Given the sprint "Past" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state DONE
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/plan" with body
      """
      {"sprintId": {sprint:Past}}
      """
    Then the response status is 409
    And the response field "$.code" is "SPRINT_DONE"

  Scenario Outline: Invalid plan requests are rejected
    Given the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/plan" with body
      """
      <body>
      """
    Then the response status is <status>
    And the response field "$.code" is "<code>"

    Examples:
      | body                           | status | code             |
      | {}                             | 400    | VALIDATION_ERROR |
      | {"sprintId": 999999}           | 404    | SPRINT_NOT_FOUND |

  Scenario: A rank below one is rejected when planning
    Given the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/plan" with body
      """
      {"sprintId": {sprint:S1}, "rank": 0}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario: Stories and sprints of another project are not found
    Given the project "OTH" exists with owner "alice"
    And the release "Foreign" exists in project "OTH" from "2030-01-01" to "2030-03-31" with state WAIT
    And the sprint "Alien" exists in the release "Foreign" from "2030-01-01" to "2030-01-14" with state WAIT
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Stranger" exists in project "OTH" created by "alice" with state ESTIMATED
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/plan" with body
      """
      {"sprintId": {sprint:OTH/Alien}}
      """
    Then the response status is 404
    And the response field "$.code" is "SPRINT_NOT_FOUND"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:OTH/Stranger}/plan" with body
      """
      {"sprintId": {sprint:S1}}
      """
    Then the response status is 404
    And the response field "$.code" is "STORY_NOT_FOUND"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:OTH/Stranger}/unplan"
    Then the response status is 404
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:OTH/Stranger}/done"
    Then the response status is 404
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:OTH/Stranger}/undone"
    Then the response status is 404

  Scenario: Moving a story to another sprint compacts the first one and recomputes both capacities
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "C" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "S1"
    And the story "B" is planned in the sprint "S1"
    And the story "C" is planned in the sprint "S2"
    And the task "TA1" exists in the story "A" with state TODO and estimation 2
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/plan" with body
      """
      {"sprintId": {sprint:S2}}
      """
    Then the response status is 200
    And the response field "$.sprintId" is the id "{sprint:S2}"
    And the response field "$.rank" is the number 2
    And the story "B" has the rank 1
    And the story "C" has the rank 1
    And the task "TA1" is in the sprint "S2"
    And the sprint "S1" has the capacity 3
    And the sprint "S2" has the capacity 6

  Scenario: Moving a started story back to a waiting sprint resets it and its tasks
    Given the sprint "Live" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state IN_PROGRESS
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "Live"
    And the task "TA1" exists in the story "A" with state IN_PROGRESS and estimation 1
    And the task "TA2" exists in the story "A" with state DONE and estimation 0
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/plan" with body
      """
      {"sprintId": {sprint:S1}}
      """
    Then the response status is 200
    And the response field "$.state" is "PLANNED"
    And the response field "$.inProgressAt" is null
    And the task "TA1" is in the sprint "S1"
    And the task "TA1" has the state TODO
    And the task "TA2" has the state DONE

  Scenario: Moving a planned story into a sprint in progress starts it
    Given the sprint "Live" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state IN_PROGRESS
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "S1"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/plan" with body
      """
      {"sprintId": {sprint:Live}}
      """
    Then the response status is 200
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.inProgressAt" is not null

  Scenario: A story is re-ranked inside its own sprint
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "S1"
    And the story "B" is planned in the sprint "S1"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:B}/plan" with body
      """
      {"sprintId": {sprint:S1}, "rank": 1}
      """
    Then the response status is 200
    And the story "B" has the rank 1
    And the story "A" has the rank 2

  Scenario: A story cannot be planned before its dependency is planned
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" depends on the story "A"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:B}/plan" with body
      """
      {"sprintId": {sprint:S1}}
      """
    Then the response status is 409
    And the response field "$.code" is "DEPENDENCY_NOT_PLANNED"
    And the response field "$.params.story" is "A"

  Scenario: A story cannot be planned in a sprint before its dependency
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" depends on the story "A"
    And the story "A" is planned in the sprint "S2"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:B}/plan" with body
      """
      {"sprintId": {sprint:S1}}
      """
    Then the response status is 409
    And the response field "$.code" is "DEPENDENCY_NOT_PLANNED"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:B}/plan" with body
      """
      {"sprintId": {sprint:S2}}
      """
    Then the response status is 200
    And the response field "$.rank" is the number 2

  Scenario: A story can follow a dependency planned in an earlier sprint or already done
    Given the sprint "Live" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state IN_PROGRESS
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "C" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" depends on the story "A"
    And the story "C" depends on the story "A"
    And the story "A" is planned in the sprint "S1"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:B}/plan" with body
      """
      {"sprintId": {sprint:S2}}
      """
    Then the response status is 200
    Given the story "A" is done in the sprint "Live"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:C}/plan" with body
      """
      {"sprintId": {sprint:S1}}
      """
    Then the response status is 200

  Scenario: A planned story can only depend on a story planned no later or done
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "C" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" is planned in the sprint "S1"
    And the story "C" is planned in the sprint "S2"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:B}" with body
      """
      {"name": "B", "type": "USER_STORY", "businessValue": 1, "dependsOnId": {story:A}}
      """
    Then the response status is 409
    And the response field "$.code" is "DEPENDENCY_NOT_PLANNED"
    And the response field "$.params.story" is "A"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:B}" with body
      """
      {"name": "B", "type": "USER_STORY", "businessValue": 1, "dependsOnId": {story:C}}
      """
    Then the response status is 409
    And the response field "$.code" is "DEPENDENCY_NOT_PLANNED"
    And the story "B" depends on nothing
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:C}" with body
      """
      {"name": "C", "type": "USER_STORY", "businessValue": 1, "dependsOnId": {story:B}}
      """
    Then the response status is 200
    And the response field "$.dependsOnId" is the id "{story:B}"

  Scenario: A planned story can depend on a done story
    Given the sprint "Live" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state IN_PROGRESS
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is done in the sprint "Live"
    And the story "B" is planned in the sprint "S1"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:B}" with body
      """
      {"name": "B", "type": "USER_STORY", "businessValue": 1, "dependsOnId": {story:A}}
      """
    Then the response status is 200
    And the response field "$.dependsOnId" is the id "{story:A}"

  Scenario: A story whose dependency went back to the backlog can still be edited
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" depends on the story "A"
    And the story "A" is planned in the sprint "S1"
    And the story "B" is planned in the sprint "S2"
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}"
    Then the response status is 204
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:B}" with body
      """
      {"name": "B renamed", "type": "USER_STORY", "businessValue": 1, "dependsOnId": {story:A}}
      """
    Then the response status is 200
    And the response field "$.name" is "B renamed"
    And the response field "$.dependsOnId" is the id "{story:A}"

  Scenario: A story cannot be planned above its dependency in the same sprint
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" depends on the story "A"
    And the story "A" is planned in the sprint "S1"
    And the story "B" is planned in the sprint "S2"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:B}/plan" with body
      """
      {"sprintId": {sprint:S1}, "rank": 1}
      """
    Then the response status is 409
    And the response field "$.code" is "RANK_BREAKS_DEPENDENCY"
    And the story "B" is in the sprint "S2"
    And the story "A" has the rank 1

  Scenario: A dependency cannot move after a planned dependent
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" depends on the story "A"
    And the story "A" is planned in the sprint "S1"
    And the story "B" is planned in the sprint "S1"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/plan" with body
      """
      {"sprintId": {sprint:S2}}
      """
    Then the response status is 409
    And the response field "$.code" is "DEPENDENT_STORY_PLANNED"
    And the story "A" is in the sprint "S1"

  Scenario Outline: Unplanning a story
    Given the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" is planned in the sprint "S1"
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/unplan"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | sm    | 200    |
      | root  | 200    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: Unplanning a story returns it to the top of the backlog
    Given the story "Ready" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "S1"
    And the story "B" is planned in the sprint "S1"
    And the task "TA1" exists in the story "A" with state TODO and estimation 2
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/unplan"
    Then the response status is 200
    And the response field "$.state" is "ESTIMATED"
    And the response field "$.sprintId" is null
    And the response field "$.rank" is the number 1
    And the response field "$.plannedAt" is null
    And the story "Ready" has the rank 2
    And the story "B" has the rank 1
    And the sprint "S1" has the capacity 3
    And the task "TA1" has no sprint

  Scenario: Unplanning a started story resets its open tasks and keeps the finished ones
    Given the sprint "Live" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state IN_PROGRESS
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "Live"
    And the task "TA1" exists in the story "A" with state IN_PROGRESS and estimation 1
    And the task "TA2" exists in the story "A" with state DONE and estimation 0
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/unplan"
    Then the response status is 200
    And the response field "$.state" is "ESTIMATED"
    And the response field "$.inProgressAt" is null
    And the task "TA1" has the state TODO
    And the task "TA1" has no sprint
    And the task "TA2" has the state DONE
    And the task "TA2" is in the sprint "Live"

  Scenario Outline: Only a planned or started story can be unplanned
    Given the story "Login" exists in project "KAN" created by "tm" with state <state>
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/unplan"
    Then the response status is 409
    And the response field "$.code" is "INVALID_STORY_STATE"

    Examples:
      | state     |
      | SUGGESTED |
      | ACCEPTED  |
      | ESTIMATED |
      | DONE      |

  Scenario: A story with a planned dependent cannot be unplanned
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" depends on the story "A"
    And the story "A" is planned in the sprint "S1"
    And the story "B" is planned in the sprint "S2"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/unplan"
    Then the response status is 409
    And the response field "$.code" is "DEPENDENT_STORY_PLANNED"
    And the response field "$.params.story" is "B"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:B}/unplan"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/unplan"
    Then the response status is 200

  Scenario: A dependent planned in an earlier sprint does not block unplanning its dependency
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" depends on the story "A"
    And the story "B" is planned in the sprint "S1"
    And the story "A" is planned in the sprint "S2"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/unplan"
    Then the response status is 200

  Scenario: A dependent planned in the same sprint blocks unplanning its dependency
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" depends on the story "A"
    And the story "A" is planned in the sprint "S1"
    And the story "B" is planned in the sprint "S1"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/unplan"
    Then the response status is 409
    And the response field "$.code" is "DEPENDENT_STORY_PLANNED"

  Scenario: Planning an unplanned story again brings its open tasks into the new sprint
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "S1"
    And the task "TA1" exists in the story "A" with state TODO and estimation 2
    And the task "TA2" exists in the story "A" with state DONE and estimation 0
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/unplan"
    Then the response status is 200
    And the task "TA1" has no sprint
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/plan" with body
      """
      {"sprintId": {sprint:S2}}
      """
    Then the response status is 200
    And the task "TA1" is in the sprint "S2"
    And the task "TA2" is in the sprint "S2"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S2}"
    Then the response status is 200
    And the response field "$.remainingTime" is the number 2

  Scenario Outline: Finishing a story
    Given the sprint "Live" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" is planned in the sprint "Live"
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/done"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | sm    | 200    |
      | root  | 200    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: Finishing a story completes its work and adds its effort to the velocity
    Given the sprint "Live" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state IN_PROGRESS
    And the story "Old" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" has the effort 5
    And the story "Old" is done in the sprint "Live"
    And the story "A" is planned in the sprint "Live"
    And the story "B" is planned in the sprint "Live"
    And the acceptance test "AT1" exists for the story "A"
    And the acceptance test "AT2" exists for the story "A" with state FAILED
    And the task "TA1" exists in the story "A" with state TODO and estimation 2
    And the task "TA2" exists in the story "A" with state IN_PROGRESS and estimation 1
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/done"
    Then the response status is 200
    And the response field "$.state" is "DONE"
    And the response field "$.doneAt" is not null
    And the response field "$.rank" is the number 3
    And the response field "$.testState" is "SUCCESS"
    And the response field "$.remainingTime" is the number 0
    And the story "B" has the rank 1
    And the story "Old" has the rank 2
    And the acceptance test "AT1" has the state SUCCESS
    And the acceptance test "AT2" has the state SUCCESS
    And the task "TA1" has the state DONE
    And the task "TA1" has the estimation 0
    And the task "TA2" has the state DONE
    And the sprint "Live" has the velocity 8

  Scenario Outline: Only a started story can be finished
    Given the sprint "Live" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "tm" with state <state>
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/done"
    Then the response status is 409
    And the response field "$.code" is "INVALID_STORY_STATE"

    Examples:
      | state     |
      | ESTIMATED |
      | DONE      |

  Scenario: A planned story in a waiting sprint cannot be finished
    Given the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" is planned in the sprint "S1"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/done"
    Then the response status is 409
    And the response field "$.code" is "INVALID_STORY_STATE"

  Scenario: A started story of a sprint that is not in progress cannot be finished
    Given the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" is started in the sprint "S1"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/done"
    Then the response status is 409
    And the response field "$.code" is "SPRINT_NOT_IN_PROGRESS"

  Scenario Outline: Reopening a finished story
    Given the sprint "Live" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" is done in the sprint "Live"
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/undone"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | sm    | 200    |
      | root  | 200    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: Reopening a finished story removes its effort from the velocity and ranks it above the finished ones
    Given the sprint "Live" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state IN_PROGRESS
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "C" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "D" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "Live"
    And the story "B" is planned in the sprint "Live"
    And the story "C" is done in the sprint "Live"
    And the story "D" is done in the sprint "Live"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:D}/undone"
    Then the response status is 200
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.doneAt" is null
    And the response field "$.rank" is the number 3
    And the story "C" has the rank 4
    And the sprint "Live" has the velocity 3

  Scenario: Only a finished story of a sprint in progress can be reopened
    Given the sprint "Live" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state IN_PROGRESS
    And the sprint "Past" exists in the release "R1" from "2030-02-15" to "2030-02-28" with state DONE
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "Live"
    And the story "B" is done in the sprint "Past"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/undone"
    Then the response status is 409
    And the response field "$.code" is "INVALID_STORY_STATE"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:B}/undone"
    Then the response status is 409
    And the response field "$.code" is "SPRINT_NOT_IN_PROGRESS"

  Scenario Outline: Ranking a story inside its sprint
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "S1"
    And the story "B" is planned in the sprint "S1"
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:B}/rank" with body
      """
      {"rank": 1}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | sm    | 200    |
      | root  | 200    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: Ranking inside a sprint keeps the finished stories at the bottom
    Given the sprint "Live" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state IN_PROGRESS
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "C" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "Live"
    And the story "B" is planned in the sprint "Live"
    And the story "C" is done in the sprint "Live"
    And the client is logged in as "sm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:A}/rank" with body
      """
      {"rank": 99}
      """
    Then the response status is 200
    And the response field "$" has 3 items
    And the response field "$[0].name" is "B"
    And the response field "$[1].name" is "A"
    And the response field "$[2].name" is "C"
    And the story "C" has the rank 3

  Scenario: A finished story cannot be ranked
    Given the sprint "Live" exists in the release "R1" from "2030-02-01" to "2030-02-14" with state IN_PROGRESS
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is done in the sprint "Live"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:A}/rank" with body
      """
      {"rank": 1}
      """
    Then the response status is 409
    And the response field "$.code" is "INVALID_STORY_STATE"

  Scenario: The sprint order keeps a story after its dependency
    Given the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" depends on the story "A"
    And the story "A" is planned in the sprint "S1"
    And the story "B" is planned in the sprint "S1"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:B}/rank" with body
      """
      {"rank": 1}
      """
    Then the response status is 409
    And the response field "$.code" is "RANK_BREAKS_DEPENDENCY"

  Scenario: The backlog can still only be ranked by the product owner
    Given the story "A" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "B" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client is logged in as "sm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:B}/rank" with body
      """
      {"rank": 1}
      """
    Then the response status is 403
