Feature: Release API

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

  Scenario Outline: Listing and reading releases
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state WAIT
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases"
    Then the response status is <status>
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R1}"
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

  Scenario: Any user reads the releases of a public project
    Given the project "KAN" is public
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state WAIT
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases"
    Then the response status is 200
    And the response field "$" has 1 items

  Scenario: An anonymous client cannot list releases
    When the client calls GET "/api/v1/projects/{project:KAN}/releases"
    Then the response status is 401

  Scenario Outline: Creating a release
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases" with body
      """
      {"name": "R1", "vision": "First", "startDate": "2030-01-01", "endDate": "2030-03-31"}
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

  Scenario: A non-member of a public project cannot create a release
    Given the project "KAN" is public
    And the client is logged in as "out"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases" with body
      """
      {"name": "R1", "startDate": "2030-01-01", "endDate": "2030-03-31"}
      """
    Then the response status is 403

  Scenario: An anonymous client cannot create a release
    When the client calls POST "/api/v1/projects/{project:KAN}/releases" with body
      """
      {"name": "R1", "startDate": "2030-01-01", "endDate": "2030-03-31"}
      """
    Then the response status is 401

  Scenario: A release cannot be created in an archived project
    Given the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases" with body
      """
      {"name": "R1", "startDate": "2030-01-01", "endDate": "2030-03-31"}
      """
    Then the response status is 403

  Scenario: The first release starts in progress and the next ones wait
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases" with body
      """
      {"name": "R1", "vision": "First", "startDate": "2030-01-01", "endDate": "2030-03-31"}
      """
    Then the response status is 201
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.orderNumber" is the number 1
    And the response field "$.inProgressAt" is not null
    And the response field "$.vision" is "First"
    And the response field "$.sprintCount" is the number 0
    And the response field "$.openSprintCount" is the number 0
    And the response field "$.featureIds" has 0 items
    When the client calls POST "/api/v1/projects/{project:KAN}/releases" with body
      """
      {"name": "R2", "startDate": "2030-04-01", "endDate": "2030-06-30"}
      """
    Then the response status is 201
    And the response field "$.state" is "WAIT"
    And the response field "$.orderNumber" is the number 2
    And the response field "$.inProgressAt" is null
    When the client calls GET "/api/v1/projects/{project:KAN}/releases"
    Then the response field "$[0].name" is "R1"
    And the response field "$[1].name" is "R2"

  Scenario Outline: Invalid release bodies are rejected
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases" with body
      """
      <body>
      """
    Then the response status is 400
    And the response field "$.code" is "<code>"

    Examples:
      | body                                                                 | code             |
      | {"name": "", "startDate": "2030-01-01", "endDate": "2030-03-31"}     | VALIDATION_ERROR |
      | {"startDate": "2030-01-01", "endDate": "2030-03-31"}                 | VALIDATION_ERROR |
      | {"name": "R1", "endDate": "2030-03-31"}                              | VALIDATION_ERROR |
      | {"name": "R1", "startDate": "2030-01-01"}                            | VALIDATION_ERROR |
      | {"name": "R1", "startDate": "not-a-date", "endDate": "2030-03-31"}   | INVALID_REQUEST  |
      | {"name": "R1", "startDate": "2030-03-31", "endDate": "2030-01-01"}   | INVALID_DATES    |
      | {"name": "R1", "startDate": "2030-01-01", "endDate": "2030-01-01"}   | INVALID_DATES    |
      | {"name": "R1", "startDate": "2000-01-01", "endDate": "2030-03-31"}   | INVALID_DATES    |

  Scenario: Release names are unique per project
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases" with body
      """
      {"name": "R1", "startDate": "2030-04-01", "endDate": "2030-06-30"}
      """
    Then the response status is 409
    And the response field "$.code" is "RELEASE_NAME_TAKEN"

  Scenario: A release cannot start before the end of the previous one
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases" with body
      """
      {"name": "R2", "startDate": "2030-03-31", "endDate": "2030-06-30"}
      """
    Then the response status is 409
    And the response field "$.code" is "RELEASE_OVERLAP"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases" with body
      """
      {"name": "R2", "startDate": "2030-04-01", "endDate": "2030-06-30"}
      """
    Then the response status is 201

  Scenario Outline: Updating a release
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state WAIT
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/releases/{release:R1}" with body
      """
      {"name": "Renamed", "vision": "Changed", "startDate": "2030-01-05", "endDate": "2030-04-15"}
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

  Scenario: Updating a release changes its fields
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state WAIT
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/releases/{release:R1}" with body
      """
      {"name": "Renamed", "vision": "Changed", "startDate": "2030-01-05", "endDate": "2030-04-15"}
      """
    Then the response status is 200
    And the response field "$.name" is "Renamed"
    And the response field "$.vision" is "Changed"
    And the response field "$.startDate" is "2030-01-05"
    And the response field "$.endDate" is "2030-04-15"

  Scenario: A release keeps its own name when updated
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state WAIT
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/releases/{release:R1}" with body
      """
      {"name": "R1", "startDate": "2030-01-01", "endDate": "2030-03-31"}
      """
    Then the response status is 200

  Scenario: A release cannot take the name of another release
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state WAIT
    And the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/releases/{release:R2}" with body
      """
      {"name": "R1", "startDate": "2030-04-01", "endDate": "2030-06-30"}
      """
    Then the response status is 409
    And the response field "$.code" is "RELEASE_NAME_TAKEN"

  Scenario Outline: Updated release dates must not overlap the neighbours
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state DONE
    And the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the release "R3" exists in project "KAN" from "2030-07-01" to "2030-09-30" with state WAIT
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/releases/{release:R2}" with body
      """
      {"name": "R2", "startDate": "<start>", "endDate": "<end>"}
      """
    Then the response status is <status>
    And the response field "$.code" is "<code>"

    Examples:
      | start      | end        | status | code          |
      | 2030-03-31 | 2030-06-30 | 409    | RELEASE_OVERLAP |
      | 2030-04-01 | 2030-07-01 | 409    | RELEASE_OVERLAP |
      | 2030-06-30 | 2030-04-01 | 400    | INVALID_DATES |

  Scenario: Updated release dates may shrink between the neighbours
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state DONE
    And the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the release "R3" exists in project "KAN" from "2030-07-01" to "2030-09-30" with state WAIT
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/releases/{release:R2}" with body
      """
      {"name": "R2", "startDate": "2030-04-02", "endDate": "2030-06-29"}
      """
    Then the response status is 200

  Scenario: The dates of a release must still contain its sprints
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-10" to "2030-01-23" with state WAIT
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/releases/{release:R1}" with body
      """
      {"name": "R1", "startDate": "2030-01-11", "endDate": "2030-03-31"}
      """
    Then the response status is 409
    And the response field "$.code" is "SPRINTS_OUTSIDE_RELEASE"
    When the client calls PUT "/api/v1/projects/{project:KAN}/releases/{release:R1}" with body
      """
      {"name": "R1", "startDate": "2030-01-10", "endDate": "2030-01-23"}
      """
    Then the response status is 200

  Scenario: A done release only changes its name and vision
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state DONE
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/releases/{release:R1}" with body
      """
      {"name": "Shipped", "vision": "Done well", "startDate": "2031-01-01", "endDate": "2031-03-31"}
      """
    Then the response status is 200
    And the response field "$.name" is "Shipped"
    And the response field "$.vision" is "Done well"
    And the response field "$.startDate" is "2030-01-01"
    And the response field "$.endDate" is "2030-03-31"

  Scenario: A release cannot be updated in an archived project
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state WAIT
    And the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/releases/{release:R1}" with body
      """
      {"name": "R1", "startDate": "2030-01-01", "endDate": "2030-03-31"}
      """
    Then the response status is 403

  Scenario Outline: Deleting a release
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state WAIT
    And the client is logged in as "<user>"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/releases/{release:R1}"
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

  Scenario Outline: Only a waiting release can be deleted
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state <state>
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/releases/{release:R1}"
    Then the response status is 409
    And the response field "$.code" is "INVALID_RELEASE_STATE"

    Examples:
      | state       |
      | IN_PROGRESS |
      | DONE        |

  Scenario: Deleting a release renumbers the next ones, unlinks features and returns planned stories to the backlog
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state DONE
    And the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the release "R3" exists in project "KAN" from "2030-07-01" to "2030-09-30" with state WAIT
    And the sprint "S2" exists in the release "R2" from "2030-04-01" to "2030-04-14" with state WAIT
    And the story "Ready" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "P1" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "P2" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "P1" is planned in the sprint "S2"
    And the story "P2" is planned in the sprint "S2"
    And the task "T1" exists in the story "P1" with state TODO and estimation 4
    And the urgent task "U1" exists in the sprint "S2" with state TODO and estimation 2
    And the feature "Epic" exists in project "KAN"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/features/{feature:Epic}" with body
      """
      {"name": "Epic", "releaseId": {release:R2}}
      """
    Then the response status is 200
    And the response field "$.releaseId" is the id "{release:R2}"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/releases/{release:R2}"
    Then the response status is 204
    And the release "R2" does not exist
    And the sprint "S2" does not exist
    And the release "R3" has the order number 2
    And the feature "Epic" has no release
    And the story "P1" has the state ESTIMATED
    And the story "P1" is in no sprint
    And the story "P1" has the rank 1
    And the story "P2" has the state ESTIMATED
    And the story "P2" has the rank 2
    And the story "Ready" has the rank 3
    And the task "T1" has no sprint
    And the task "U1" does not exist

  Scenario Outline: Activating a release
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state <previous>
    And the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R2}/activate"
    Then the response status is <status>

    Examples:
      | previous | user  | status |
      | DONE     | alice | 200    |
      | DONE     | po    | 200    |
      | DONE     | sm    | 200    |
      | DONE     | root  | 200    |
      | DONE     | tm    | 403    |
      | DONE     | sh    | 403    |
      | DONE     | out   | 404    |

  Scenario: Activating a release sets its state and date
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state DONE
    And the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R2}/activate"
    Then the response status is 200
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.inProgressAt" is not null

  Scenario: A release cannot be activated while the previous one is not done
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state WAIT
    And the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R2}/activate"
    Then the response status is 409
    And the response field "$.code" is "INVALID_RELEASE_STATE"

  Scenario: Only one release is in progress at a time
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R2}/activate"
    Then the response status is 409
    And the response field "$.code" is "ANOTHER_RELEASE_IN_PROGRESS"

  Scenario Outline: Only a waiting release can be activated
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state <state>
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/activate"
    Then the response status is 409
    And the response field "$.code" is "INVALID_RELEASE_STATE"

    Examples:
      | state       |
      | IN_PROGRESS |
      | DONE        |

  Scenario Outline: Closing a release
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state DONE
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/close"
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

  Scenario: Closing a release sets its state and date
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/close"
    Then the response status is 200
    And the response field "$.state" is "DONE"
    And the response field "$.doneAt" is not null

  Scenario Outline: A release with an open sprint cannot be closed
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state DONE
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state <state>
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/close"
    Then the response status is 409
    And the response field "$.code" is "RELEASE_HAS_OPEN_SPRINTS"

    Examples:
      | state       |
      | WAIT        |
      | IN_PROGRESS |

  Scenario Outline: Only a release in progress can be closed
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state <state>
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/close"
    Then the response status is 409
    And the response field "$.code" is "INVALID_RELEASE_STATE"

    Examples:
      | state |
      | WAIT  |
      | DONE  |

  Scenario Outline: Reopening a release
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state DONE
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/reopen"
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

  Scenario: Reopening a release clears its done date
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state DONE
    And the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/reopen"
    Then the response status is 200
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.doneAt" is null

  Scenario: A release cannot be reopened when the next one has started
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state DONE
    And the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state DONE
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/reopen"
    Then the response status is 409
    And the response field "$.code" is "INVALID_RELEASE_STATE"

  Scenario: A release cannot be reopened while another is in progress
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state DONE
    And the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state IN_PROGRESS
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/reopen"
    Then the response status is 409
    And the response field "$.code" is "ANOTHER_RELEASE_IN_PROGRESS"

  Scenario: Only a done release can be reopened
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/reopen"
    Then the response status is 409
    And the response field "$.code" is "INVALID_RELEASE_STATE"

  Scenario Outline: State changes are refused in an archived project
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/<action>"
    Then the response status is 403

    Examples:
      | action   |
      | activate |
      | close    |
      | reopen   |

  Scenario: Release statistics aggregate the stories of its sprints
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "C" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "A" has the effort 5
    And the story "A" is done in the sprint "S1"
    And the story "B" is planned in the sprint "S1"
    And the story "C" is planned in the sprint "S2"
    And the feature "Epic" exists in project "KAN"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/features/{feature:Epic}" with body
      """
      {"name": "Epic", "releaseId": {release:R1}}
      """
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R1}"
    Then the response status is 200
    And the response field "$.sprintCount" is the number 2
    And the response field "$.plannedEffort" is the number 11
    And the response field "$.doneEffort" is the number 5
    And the response field "$.featureIds" has 1 items

  Scenario: Each release counts its sprints that are not done
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state DONE
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state IN_PROGRESS
    And the sprint "S3" exists in the release "R1" from "2030-01-29" to "2030-02-11" with state WAIT
    And the sprint "S4" exists in the release "R2" from "2030-04-01" to "2030-04-14" with state DONE
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases"
    Then the response status is 200
    And the response field "$[0].sprintCount" is the number 3
    And the response field "$[0].openSprintCount" is the number 2
    And the response field "$[1].sprintCount" is the number 1
    And the response field "$[1].openSprintCount" is the number 0
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S2}/close"
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R1}"
    Then the response field "$.openSprintCount" is the number 1

  Scenario: A release of another project is not found
    Given the project "OTH" exists with owner "alice"
    And the release "Foreign" exists in project "OTH" from "2030-01-01" to "2030-03-31" with state WAIT
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:OTH/Foreign}"
    Then the response status is 404
    And the response field "$.code" is "RELEASE_NOT_FOUND"
    When the client calls PUT "/api/v1/projects/{project:KAN}/releases/{release:OTH/Foreign}" with body
      """
      {"name": "Foreign", "startDate": "2030-01-01", "endDate": "2030-03-31"}
      """
    Then the response status is 404
    When the client calls DELETE "/api/v1/projects/{project:KAN}/releases/{release:OTH/Foreign}"
    Then the response status is 404
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:OTH/Foreign}/activate"
    Then the response status is 404

  Scenario: A feature cannot be linked to a release of another project
    Given the project "OTH" exists with owner "alice"
    And the release "Foreign" exists in project "OTH" from "2030-01-01" to "2030-03-31" with state WAIT
    And the feature "Epic" exists in project "KAN"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/features/{feature:Epic}" with body
      """
      {"name": "Epic", "releaseId": {release:OTH/Foreign}}
      """
    Then the response status is 404
    And the response field "$.code" is "RELEASE_NOT_FOUND"
