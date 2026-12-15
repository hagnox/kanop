Feature: Sprint API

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

  Scenario Outline: Listing and reading sprints
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints"
    Then the response status is <status>
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints"
    Then the response status is <status>
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | sm    | 200    |
      | tm    | 200    |
      | sh    | 200    |
      | root  | 200    |
      | out   | 404    |

  Scenario: Any user reads the sprints of a public project
    Given the project "KAN" is public
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints"
    Then the response status is 200
    And the response field "$" has 1 items

  Scenario: An anonymous client cannot list sprints
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints"
    Then the response status is 401

  Scenario: Sprints are listed by order and can be filtered by state
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state DONE
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state IN_PROGRESS
    And the sprint "S3" exists in the release "R1" from "2030-01-29" to "2030-02-11" with state WAIT
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints"
    Then the response field "$[0].goal" is "S1"
    And the response field "$[1].goal" is "S2"
    And the response field "$[2].goal" is "S3"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints?state=IN_PROGRESS"
    Then the response field "$" has 1 items
    And the response field "$[0].goal" is "S2"
    And the response field "$[0].releaseId" is the id "{release:R1}"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints"
    Then the response field "$" has 3 items

  Scenario Outline: Creating a sprint
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints" with body
      """
      {"goal": "Ship login", "startDate": "2030-01-01", "endDate": "2030-01-14"}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 201    |
      | po    | 201    |
      | sm    | 201    |
      | root  | 201    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: A non-member of a public project cannot create a sprint
    Given the project "KAN" is public
    And the client is logged in as "out"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints" with body
      """
      {"startDate": "2030-01-01", "endDate": "2030-01-14"}
      """
    Then the response status is 403

  Scenario: An anonymous client cannot create a sprint
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints" with body
      """
      {"startDate": "2030-01-01", "endDate": "2030-01-14"}
      """
    Then the response status is 401

  Scenario: A sprint cannot be created in an archived project
    Given the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints" with body
      """
      {"startDate": "2030-01-01", "endDate": "2030-01-14"}
      """
    Then the response status is 403

  Scenario: Sprints are created waiting and numbered inside their release
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints" with body
      """
      {"goal": "First", "startDate": "2030-01-01", "endDate": "2030-01-14"}
      """
    Then the response status is 201
    And the response field "$.state" is "WAIT"
    And the response field "$.orderNumber" is the number 1
    And the response field "$.index" is the number 1
    And the response field "$.goal" is "First"
    And the response field "$.startDate" is "2030-01-01"
    And the response field "$.endDate" is "2030-01-14"
    And the response field "$.releaseId" is the id "{release:R1}"
    And the response field "$.velocity" is the number 0
    And the response field "$.capacity" is the number 0
    And the response field "$.storyCount" is the number 0
    And the response field "$.initialRemainingTime" is null
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints" with body
      """
      {"goal": "Second", "startDate": "2030-01-15", "endDate": "2030-01-28"}
      """
    Then the response status is 201
    And the response field "$.orderNumber" is the number 2

  Scenario: A sprint may last a single day
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints" with body
      """
      {"startDate": "2030-01-01", "endDate": "2030-01-01"}
      """
    Then the response status is 201

  Scenario Outline: Invalid sprint bodies and dates are rejected
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints" with body
      """
      <body>
      """
    Then the response status is 400
    And the response field "$.code" is "<code>"

    Examples:
      | body                                                      | code             |
      | {"goal": "x", "endDate": "2030-01-14"}                    | VALIDATION_ERROR |
      | {"goal": "x", "startDate": "2030-01-01"}                  | VALIDATION_ERROR |
      | {"startDate": "bad", "endDate": "2030-01-14"}             | INVALID_REQUEST  |
      | {"startDate": "2030-01-14", "endDate": "2030-01-01"}      | INVALID_DATES    |
      | {"startDate": "2029-12-31", "endDate": "2030-01-14"}      | INVALID_DATES    |
      | {"startDate": "2030-03-20", "endDate": "2030-04-01"}      | INVALID_DATES    |

  Scenario: A sprint must start after the end of the previous one
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints" with body
      """
      {"startDate": "2030-01-14", "endDate": "2030-01-28"}
      """
    Then the response status is 409
    And the response field "$.code" is "SPRINT_OVERLAP"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints" with body
      """
      {"startDate": "2030-01-15", "endDate": "2030-01-28"}
      """
    Then the response status is 201

  Scenario: A sprint cannot be created in a done release
    Given the release "R0" exists in project "KAN" from "2029-01-01" to "2029-03-31" with state DONE
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R0}/sprints" with body
      """
      {"startDate": "2029-01-01", "endDate": "2029-01-14"}
      """
    Then the response status is 409
    And the response field "$.code" is "INVALID_RELEASE_STATE"

  Scenario: A sprint cannot be created in the release of another project
    Given the project "OTH" exists with owner "alice"
    And the release "Foreign" exists in project "OTH" from "2030-01-01" to "2030-03-31" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:OTH/Foreign}/sprints" with body
      """
      {"startDate": "2030-01-01", "endDate": "2030-01-14"}
      """
    Then the response status is 404
    And the response field "$.code" is "RELEASE_NOT_FOUND"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:OTH/Foreign}/sprints"
    Then the response status is 404

  Scenario Outline: Generating sprints
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints/generate" with body
      """
      {"durationDays": 14}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 201    |
      | po    | 201    |
      | sm    | 201    |
      | root  | 201    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: Sprints are generated to fill the release with a default duration of fourteen days
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints/generate"
    Then the response status is 201
    And the response field "$" has 6 items
    And the response field "$[0].startDate" is "2030-01-01"
    And the response field "$[0].endDate" is "2030-01-14"
    And the response field "$[1].startDate" is "2030-01-15"
    And the response field "$[5].endDate" is "2030-03-25"
    And the response field "$[5].orderNumber" is the number 6
    And the response field "$[0].state" is "WAIT"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints"
    Then the response field "$" has 6 items
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R1}"
    Then the response field "$.sprintCount" is the number 6

  Scenario: Generation continues after the existing sprints
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state DONE
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints/generate" with body
      """
      {"durationDays": 30}
      """
    Then the response status is 201
    And the response field "$" has 2 items
    And the response field "$[0].startDate" is "2030-01-15"
    And the response field "$[0].endDate" is "2030-02-13"
    And the response field "$[0].orderNumber" is the number 2
    And the response field "$[1].endDate" is "2030-03-15"

  Scenario: Generating a one day sprint
    Given the release "R2" exists in project "KAN" from "2030-04-01" to "2030-04-03" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R2}/sprints/generate" with body
      """
      {"durationDays": 1}
      """
    Then the response status is 201
    And the response field "$" has 3 items
    And the response field "$[2].startDate" is "2030-04-03"
    And the response field "$[2].endDate" is "2030-04-03"

  Scenario: No sprint is generated when none fits
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-03-30" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints/generate" with body
      """
      {"durationDays": 14}
      """
    Then the response status is 409
    And the response field "$.code" is "NO_ROOM_FOR_SPRINT"

  Scenario Outline: Invalid generation durations are rejected
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints/generate" with body
      """
      {"durationDays": <days>}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

    Examples:
      | days |
      | 0    |
      | 61   |

  Scenario: Sprints cannot be generated in a done release or an archived project
    Given the release "R0" exists in project "KAN" from "2029-01-01" to "2029-03-31" with state DONE
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R0}/sprints/generate"
    Then the response status is 409
    And the response field "$.code" is "INVALID_RELEASE_STATE"
    Given the project "KAN" is archived
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints/generate"
    Then the response status is 403

  Scenario Outline: Updating a sprint
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}" with body
      """
      {"goal": "Changed", "startDate": "2030-01-02", "endDate": "2030-01-20"}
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

  Scenario: Updating a waiting sprint changes every field
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}" with body
      """
      {"goal": "Changed", "startDate": "2030-01-02", "endDate": "2030-01-20", "deliveredVersion": "1.0",
       "retrospective": "Good", "doneDefinition": "Tested"}
      """
    Then the response status is 200
    And the response field "$.goal" is "Changed"
    And the response field "$.startDate" is "2030-01-02"
    And the response field "$.endDate" is "2030-01-20"
    And the response field "$.deliveredVersion" is "1.0"
    And the response field "$.retrospective" is "Good"
    And the response field "$.doneDefinition" is "Tested"

  Scenario: The start date of a sprint in progress cannot change
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}" with body
      """
      {"goal": "S1", "startDate": "2030-01-05", "endDate": "2030-01-20", "retrospective": "Early"}
      """
    Then the response status is 409
    And the response field "$.code" is "SPRINT_DATES_LOCKED"
    And the sprint "S1" runs from "2030-01-01" to "2030-01-14"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}"
    Then the response field "$.retrospective" is null

  Scenario: A sprint in progress keeps its start date and moves its end date
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}" with body
      """
      {"goal": "S1", "startDate": "2030-01-01", "endDate": "2030-01-20"}
      """
    Then the response status is 200
    And the response field "$.startDate" is "2030-01-01"
    And the response field "$.endDate" is "2030-01-20"

  Scenario Outline: The dates of a done sprint cannot change
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state DONE
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}" with body
      """
      {"goal": "S1", "startDate": "<start>", "endDate": "<end>", "retrospective": "Learned"}
      """
    Then the response status is 409
    And the response field "$.code" is "SPRINT_DATES_LOCKED"
    And the sprint "S1" runs from "2030-01-01" to "2030-01-14"

    Examples:
      | user | start      | end        |
      | po   | 2030-01-02 | 2030-01-14 |
      | sm   | 2030-01-01 | 2030-01-10 |
      | po   | 2030-02-01 | 2030-02-14 |

  Scenario: A done sprint changes its goal, version, retrospective and done definition when its dates are kept
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state DONE
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}" with body
      """
      {"goal": "Achieved", "startDate": "2030-01-01", "endDate": "2030-01-14", "deliveredVersion": "2.0",
       "retrospective": "Learned", "doneDefinition": "Reviewed"}
      """
    Then the response status is 200
    And the response field "$.goal" is "Achieved"
    And the response field "$.startDate" is "2030-01-01"
    And the response field "$.endDate" is "2030-01-14"
    And the response field "$.deliveredVersion" is "2.0"
    And the response field "$.retrospective" is "Learned"
    And the response field "$.doneDefinition" is "Reviewed"
    And the response field "$.state" is "DONE"

  Scenario Outline: Updated sprint dates are validated
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the sprint "S3" exists in the release "R1" from "2030-01-29" to "2030-02-11" with state WAIT
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/sprints/{sprint:S2}" with body
      """
      {"goal": "S2", "startDate": "<start>", "endDate": "<end>"}
      """
    Then the response status is <status>
    And the response field "$.code" is "<code>"

    Examples:
      | start      | end        | status | code           |
      | 2030-01-14 | 2030-01-28 | 409    | SPRINT_OVERLAP |
      | 2030-01-15 | 2030-01-29 | 409    | SPRINT_OVERLAP |
      | 2030-01-28 | 2030-01-15 | 400    | INVALID_DATES  |
      | 2030-01-15 | 2030-04-01 | 400    | INVALID_DATES  |

  Scenario: A sprint can shrink between its neighbours
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the sprint "S3" exists in the release "R1" from "2030-01-29" to "2030-02-11" with state WAIT
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/sprints/{sprint:S2}" with body
      """
      {"goal": "S2", "startDate": "2030-01-16", "endDate": "2030-01-27"}
      """
    Then the response status is 200

  Scenario: A sprint cannot be updated in an archived project
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}" with body
      """
      {"goal": "S1", "startDate": "2030-01-01", "endDate": "2030-01-14"}
      """
    Then the response status is 403

  Scenario Outline: Deleting a sprint
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client is logged in as "<user>"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 204    |
      | po    | 204    |
      | sm    | 204    |
      | root  | 204    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario Outline: Only a waiting sprint can be deleted
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state <state>
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}"
    Then the response status is 409
    And the response field "$.code" is "INVALID_SPRINT_STATE"

    Examples:
      | state       |
      | IN_PROGRESS |
      | DONE        |

  Scenario: Deleting a sprint renumbers the next ones and returns its stories to the backlog
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state DONE
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the sprint "S3" exists in the release "R1" from "2030-01-29" to "2030-02-11" with state WAIT
    And the story "Ready" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "P1" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "P2" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "P1" is planned in the sprint "S2"
    And the story "P2" is planned in the sprint "S2"
    And the task "T1" exists in the story "P1" with state TODO and estimation 4
    And the urgent task "U1" exists in the sprint "S2" with state TODO and estimation 2
    And the client is logged in as "sm"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/sprints/{sprint:S2}"
    Then the response status is 204
    And the sprint "S2" does not exist
    And the sprint "S3" has the order number 2
    And the story "P1" has the state ESTIMATED
    And the story "P1" is in no sprint
    And the story "P1" has the rank 1
    And the story "P2" has the rank 2
    And the story "Ready" has the rank 3
    And the task "T1" has no sprint
    And the task "U1" does not exist

  Scenario: Sprint figures are aggregated from its stories and tasks
    Given the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" is planned in the sprint "S1"
    And the story "B" is done in the sprint "S1"
    And the task "T1" exists in the story "A" with state TODO and estimation 4
    And the task "T2" exists in the story "A" with state IN_PROGRESS and estimation 1.5
    And the recurrent task "Daily" exists in the sprint "S1" with state TODO and estimation 2
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}"
    Then the response status is 200
    And the response field "$.storyCount" is the number 2
    And the response field "$.doneStoryCount" is the number 1
    And the response field "$.plannedEffort" is the number 6
    And the response field "$.remainingTime" is the number 7.5
    And the response field "$.velocity" is the number 3

  Scenario: A sprint of another project is not found
    Given the project "OTH" exists with owner "alice"
    And the release "Foreign" exists in project "OTH" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "Alien" exists in the release "Foreign" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:OTH/Alien}"
    Then the response status is 404
    And the response field "$.code" is "SPRINT_NOT_FOUND"
    When the client calls PUT "/api/v1/projects/{project:KAN}/sprints/{sprint:OTH/Alien}" with body
      """
      {"goal": "x", "startDate": "2030-01-01", "endDate": "2030-01-14"}
      """
    Then the response status is 404
    When the client calls DELETE "/api/v1/projects/{project:KAN}/sprints/{sprint:OTH/Alien}"
    Then the response status is 404
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:OTH/Alien}/activate"
    Then the response status is 404
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:OTH/Alien}/close"
    Then the response status is 404
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:OTH/Alien}/reopen"
    Then the response status is 404
