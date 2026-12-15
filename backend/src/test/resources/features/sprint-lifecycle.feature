Feature: Sprint lifecycle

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

  Scenario Outline: Activating a sprint
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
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

  Scenario: A non-member of a public project cannot activate a sprint
    Given the project "KAN" is public
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client is logged in as "out"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    Then the response status is 403

  Scenario: An anonymous client cannot activate a sprint
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    Then the response status is 401

  Scenario Outline: Sprint state changes are refused in an archived project
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/<action>"
    Then the response status is 403

    Examples:
      | action   |
      | activate |
      | close    |
      | reopen   |

  Scenario: Activating a sprint starts its stories and freezes the capacity and the remaining time
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "S1"
    And the story "B" is planned in the sprint "S1"
    And the task "TA" exists in the story "A" with state TODO and estimation 4
    And the task "TB" exists in the story "B" with state TODO and estimation 2.5
    And the urgent task "Fire" exists in the sprint "S1" with state TODO and estimation 1
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    Then the response status is 200
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.inProgressAt" is not null
    And the response field "$.capacity" is the number 6
    And the response field "$.initialRemainingTime" is the number 7.5
    And the response field "$.remainingTime" is the number 7.5
    And the response field "$.storyCount" is the number 2
    And the story "A" has the state IN_PROGRESS
    And the story "B" has the state IN_PROGRESS

  Scenario: A new sprint inherits the done definition of the previous one
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state DONE
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the sprint "S3" exists in the release "R1" from "2030-01-29" to "2030-02-11" with state WAIT
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}" with body
      """
      {"goal": "S1", "startDate": "2030-01-01", "endDate": "2030-01-14", "doneDefinition": "Reviewed and tested"}
      """
    Then the response status is 200
    When the client calls PUT "/api/v1/projects/{project:KAN}/sprints/{sprint:S3}" with body
      """
      {"goal": "S3", "startDate": "2030-01-29", "endDate": "2030-02-11", "doneDefinition": "Own definition"}
      """
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S2}/activate"
    Then the response status is 200
    And the response field "$.doneDefinition" is "Reviewed and tested"
    And the sprint "S2" has the done definition "Reviewed and tested"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S2}/close"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S3}/activate"
    Then the response status is 200
    And the sprint "S3" has the done definition "Own definition"

  Scenario Outline: Only a waiting sprint can be activated
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state <state>
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    Then the response status is 409
    And the response field "$.code" is "INVALID_SPRINT_STATE"

    Examples:
      | state       |
      | IN_PROGRESS |
      | DONE        |

  Scenario: A sprint cannot be activated before the previous one is done
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S2}/activate"
    Then the response status is 409
    And the response field "$.code" is "INVALID_SPRINT_STATE"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/close"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S2}/activate"
    Then the response status is 200

  Scenario: Only one sprint is in progress at a time
    Given the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the sprint "Other" exists in the release "R2" from "2030-04-01" to "2030-04-14" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    Then the response status is 409
    And the response field "$.code" is "ANOTHER_SPRINT_IN_PROGRESS"

  Scenario: A sprint of a done release cannot be activated
    Given the release "R0" exists in project "KAN" from "2029-01-01" to "2029-03-31" with state DONE
    And the sprint "Old" exists in the release "R0" from "2029-01-01" to "2029-01-14" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:Old}/activate"
    Then the response status is 409
    And the response field "$.code" is "INVALID_RELEASE_STATE"

  Scenario: Activating a sprint activates its waiting release when possible
    Given the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the sprint "Next" exists in the release "R2" from "2030-04-01" to "2030-04-14" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:Next}/activate"
    Then the response status is 409
    And the response field "$.code" is "ANOTHER_RELEASE_IN_PROGRESS"
    And the release "R2" has the state WAIT
    And the sprint "Next" has the state WAIT
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/close"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:Next}/activate"
    Then the response status is 200
    And the release "R2" has the state IN_PROGRESS
    And the sprint "Next" has the state IN_PROGRESS

  Scenario: A sprint of a release that cannot be activated stays waiting
    Given the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the release "R3" exists in project "KAN" from "2030-07-01" to "2030-09-30" with state WAIT
    And the sprint "Late" exists in the release "R3" from "2030-07-01" to "2030-07-14" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/close"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:Late}/activate"
    Then the response status is 409
    And the response field "$.code" is "INVALID_RELEASE_STATE"
    And the sprint "Late" has the state WAIT

  Scenario Outline: Closing a sprint
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/close"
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

  Scenario Outline: Only a sprint in progress can be closed
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state <state>
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/close"
    Then the response status is 409
    And the response field "$.code" is "INVALID_SPRINT_STATE"

    Examples:
      | state |
      | WAIT  |
      | DONE  |

  Scenario: Closing a sprint moves the unfinished work to the next sprint
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "C" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "D" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" has the effort 5
    And the story "A" is done in the sprint "S1"
    And the story "B" is planned in the sprint "S1"
    And the story "C" is planned in the sprint "S1"
    And the story "D" is planned in the sprint "S2"
    And the task "TB1" exists in the story "B" with state TODO and estimation 2
    And the task "TB2" exists in the story "B" with state DONE and estimation 0
    And the task "TC1" exists in the story "C" with state IN_PROGRESS and estimation 1
    And the urgent task "Fire" exists in the sprint "S1" with state IN_PROGRESS and estimation 3
    And the urgent task "Fixed" exists in the sprint "S1" with state DONE and estimation 0
    And the recurrent task "Daily" exists in the sprint "S1" with state TODO and estimation 1
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/close"
    Then the response status is 200
    And the response field "$.state" is "DONE"
    And the response field "$.doneAt" is not null
    And the response field "$.velocity" is the number 5
    And the response field "$.storyCount" is the number 1
    And the response field "$.doneStoryCount" is the number 1
    And the sprint "S1" has the velocity 5
    And the story "A" has the state DONE
    And the story "A" is in the sprint "S1"
    And the story "A" has the rank 1
    And the story "B" has the state PLANNED
    And the story "B" is in the sprint "S2"
    And the story "B" has the rank 1
    And the story "C" has the state PLANNED
    And the story "C" is in the sprint "S2"
    And the story "C" has the rank 2
    And the story "D" has the rank 3
    And the sprint "S2" has the capacity 9
    And the task "TB1" is in the sprint "S2"
    And the task "TB1" has the state TODO
    And the task "TB2" is in the sprint "S2"
    And the task "TB2" has the state DONE
    And the task "TC1" is in the sprint "S2"
    And the task "TC1" has the state TODO
    And the task "TC1" has the estimation 1
    And the task "Fire" is in the sprint "S2"
    And the task "Fire" has the state TODO
    And the task "Fire" has the rank 1
    And the task "Fixed" is in the sprint "S1"
    And the task "Fixed" has the state DONE
    And the task "Daily" is in the sprint "S1"
    And the task "Daily" has the state TODO

  Scenario: Closing a sprint moves the unfinished stories after their dependency
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" depends on the story "A"
    And the story "B" is planned in the sprint "S1"
    And the story "A" is planned in the sprint "S1"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/close"
    Then the response status is 200
    And the story "A" is in the sprint "S2"
    And the story "A" has the rank 1
    And the story "B" is in the sprint "S2"
    And the story "B" has the rank 2

  Scenario: Closing the last sprint returns the unfinished work to the backlog
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Ready" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "C" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is done in the sprint "S1"
    And the story "B" is planned in the sprint "S1"
    And the story "C" is planned in the sprint "S1"
    And the task "TB1" exists in the story "B" with state IN_PROGRESS and estimation 2
    And the task "TB2" exists in the story "B" with state DONE and estimation 0
    And the urgent task "Fire" exists in the sprint "S1" with state IN_PROGRESS and estimation 3
    And the recurrent task "Daily" exists in the sprint "S1" with state TODO and estimation 1
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/close"
    Then the response status is 200
    And the response field "$.velocity" is the number 3
    And the story "A" has the state DONE
    And the story "B" has the state ESTIMATED
    And the story "B" is in no sprint
    And the story "B" has the rank 1
    And the story "C" has the state ESTIMATED
    And the story "C" has the rank 2
    And the story "Ready" has the rank 3
    And the task "TB1" has the state TODO
    And the task "TB1" has no sprint
    And the task "TB2" has the state DONE
    And the task "TB2" is in the sprint "S1"
    And the task "Fire" has the state DONE
    And the task "Fire" has the estimation 0
    And the task "Daily" is in the sprint "S1"
    And the task "Daily" has the state TODO

  Scenario Outline: Reopening a sprint
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state DONE
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/reopen"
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

  Scenario: Reopening a sprint puts it back in progress
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state DONE
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/reopen"
    Then the response status is 200
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.doneAt" is null

  Scenario Outline: Only a done sprint can be reopened
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state <state>
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/reopen"
    Then the response status is 409
    And the response field "$.code" is "INVALID_SPRINT_STATE"

    Examples:
      | state       |
      | WAIT        |
      | IN_PROGRESS |

  Scenario: A sprint cannot be reopened when the next one has started
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state DONE
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state IN_PROGRESS
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/reopen"
    Then the response status is 409
    And the response field "$.code" is "INVALID_SPRINT_STATE"

  Scenario: A sprint cannot be reopened while another one is in progress
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state DONE
    And the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the sprint "Other" exists in the release "R2" from "2030-04-01" to "2030-04-14" with state IN_PROGRESS
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/reopen"
    Then the response status is 409
    And the response field "$.code" is "ANOTHER_SPRINT_IN_PROGRESS"

  Scenario: A sprint of a done release cannot be reopened
    Given the release "R0" exists in project "KAN" from "2029-01-01" to "2029-03-31" with state DONE
    And the sprint "Old" exists in the release "R0" from "2029-01-01" to "2029-01-14" with state DONE
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:Old}/reopen"
    Then the response status is 409
    And the response field "$.code" is "INVALID_RELEASE_STATE"

  Scenario: A release is delivered sprint after sprint
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints/generate" with body
      """
      {"durationDays": 30}
      """
    Then the response status is 201
    And the response field "$" has 3 items
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/close"
    Then the response status is 409
    And the response field "$.code" is "RELEASE_HAS_OPEN_SPRINTS"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints"
    Then the response status is 200
    And the response field "$[0].state" is "WAIT"
