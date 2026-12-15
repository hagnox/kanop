Feature: Acceptance test API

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
    And the story "Login" exists in project "KAN" created by "tm"

  Scenario Outline: Listing acceptance tests
    Given the acceptance test "Valid credentials" exists for the story "Login"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests"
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

  Scenario Outline: Reading one acceptance test needs the same rights as the list
    Given the acceptance test "Valid credentials" exists for the story "Login"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests/{test:Valid credentials}"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | tm    | 200    |
      | sh    | 200    |
      | root  | 200    |
      | out   | 404    |

  Scenario: One acceptance test is read by its id within its story
    Given the acceptance test "Valid credentials" exists for the story "Login"
    And the story "Other" exists in project "KAN" created by "tm"
    And the acceptance test "other test" exists for the story "Other"
    And the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests/{test:Valid credentials}"
    Then the response status is 200
    And the response field "$.id" is the id "{test:Valid credentials}"
    And the response field "$.name" is "Valid credentials"
    And the response field "$.state" is "TO_CHECK"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests/{test:other test}"
    Then the response status is 404
    And the response field "$.code" is "ACCEPTANCE_TEST_NOT_FOUND"

  Scenario: Any user lists the acceptance tests of a public project
    Given the project "KAN" is public
    And the acceptance test "Valid credentials" exists for the story "Login"
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests"
    Then the response status is 200
    And the response field "$" has 1 items

  Scenario: An anonymous client cannot list acceptance tests
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests"
    Then the response status is 401

  Scenario Outline: Creating an acceptance test
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests" with body
      """
      {"name": "Valid credentials", "description": "Given a user"}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 201    |
      | po    | 201    |
      | sm    | 201    |
      | tm    | 201    |
      | root  | 201    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: A non-member of a public project cannot create an acceptance test
    Given the project "KAN" is public
    And the client is logged in as "out"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests" with body
      """
      {"name": "Valid credentials"}
      """
    Then the response status is 403

  Scenario: Acceptance tests get a uid, a rank, a state and their creator
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests" with body
      """
      {"name": "Valid credentials"}
      """
    Then the response status is 201
    And the response field "$.uid" is the number 1
    And the response field "$.rank" is the number 1
    And the response field "$.state" is "TO_CHECK"
    And the response field "$.creator.username" is "po"
    And the response field "$.storyId" is the id "{story:Login}"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests" with body
      """
      {"name": "Wrong password"}
      """
    Then the response field "$.uid" is the number 2
    And the response field "$.rank" is the number 2
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests"
    Then the response field "$" has 2 items
    And the response field "$[0].name" is "Valid credentials"

  Scenario Outline: Invalid acceptance test bodies are rejected
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests" with body
      """
      <body>
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

    Examples:
      | body             |
      | {"name": ""}     |
      | {"description": "x"} |

  Scenario: An acceptance test cannot be created in an archived project
    Given the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests" with body
      """
      {"name": "Valid credentials"}
      """
    Then the response status is 403

  Scenario: A done story accepts no acceptance test changes
    Given the story "Shipped" exists in project "KAN" created by "tm" with state DONE
    And the acceptance test "Old" exists for the story "Shipped"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Shipped}/acceptance-tests" with body
      """
      {"name": "New"}
      """
    Then the response status is 409
    And the response field "$.code" is "STORY_DONE"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Shipped}/acceptance-tests/{test:Old}" with body
      """
      {"name": "Edited"}
      """
    Then the response status is 409
    And the response field "$.code" is "STORY_DONE"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/stories/{story:Shipped}/acceptance-tests/{test:Old}"
    Then the response status is 409
    And the response field "$.code" is "STORY_DONE"

  Scenario Outline: Updating an acceptance test
    Given the acceptance test "Valid credentials" exists for the story "Login"
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests/{test:Valid credentials}" with body
      """
      {"name": "Renamed", "description": "Edited"}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | sm    | 200    |
      | tm    | 200    |
      | root  | 200    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: Updating changes the name and description
    Given the acceptance test "Valid credentials" exists for the story "Login"
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests/{test:Valid credentials}" with body
      """
      {"name": "Renamed", "description": "Edited"}
      """
    Then the response field "$.name" is "Renamed"
    And the response field "$.description" is "Edited"

  Scenario Outline: Deleting an acceptance test
    Given the acceptance test "Valid credentials" exists for the story "Login"
    And the client is logged in as "<user>"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests/{test:Valid credentials}"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 204    |
      | po    | 204    |
      | sm    | 204    |
      | tm    | 204    |
      | root  | 204    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: Deleting an acceptance test compacts the ranks
    Given the acceptance test "t1" exists for the story "Login"
    And the acceptance test "t2" exists for the story "Login"
    And the acceptance test "t3" exists for the story "Login"
    And the client is logged in as "tm"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests/{test:t1}"
    Then the response status is 204
    And the acceptance test "t2" has the rank 1
    And the acceptance test "t3" has the rank 2

  Scenario Outline: Changing the state of an acceptance test
    Given the story "Running" exists in project "KAN" created by "tm" with state IN_PROGRESS
    And the acceptance test "t1" exists for the story "Running"
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Running}/acceptance-tests/{test:t1}/state" with body
      """
      {"state": "SUCCESS"}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | sm    | 200    |
      | tm    | 200    |
      | root  | 200    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: The state moves through the three values while the story is in progress
    Given the story "Running" exists in project "KAN" created by "tm" with state IN_PROGRESS
    And the acceptance test "t1" exists for the story "Running"
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Running}/acceptance-tests/{test:t1}/state" with body
      """
      {"state": "FAILED"}
      """
    Then the response status is 200
    And the response field "$.state" is "FAILED"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Running}"
    Then the response field "$.testState" is "FAILED"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Running}/acceptance-tests/{test:t1}/state" with body
      """
      {"state": "SUCCESS"}
      """
    Then the response field "$.state" is "SUCCESS"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Running}"
    Then the response field "$.testState" is "SUCCESS"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Running}/acceptance-tests/{test:t1}/state" with body
      """
      {"state": "TO_CHECK"}
      """
    Then the response field "$.state" is "TO_CHECK"

  Scenario Outline: Failing or passing a test needs a story in progress
    Given the story "Other" exists in project "KAN" created by "tm" with state <storyState>
    And the acceptance test "t1" exists for the story "Other"
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Other}/acceptance-tests/{test:t1}/state" with body
      """
      {"state": "<state>"}
      """
    Then the response status is 409
    And the response field "$.code" is "STORY_NOT_IN_PROGRESS"

    Examples:
      | storyState | state   |
      | SUGGESTED  | FAILED  |
      | ACCEPTED   | SUCCESS |
      | ESTIMATED  | FAILED  |
      | PLANNED    | SUCCESS |
      | DONE       | SUCCESS |

  Scenario: A test goes back to to-check on any story
    Given the story "Other" exists in project "KAN" created by "tm" with state ACCEPTED
    And the acceptance test "t1" exists for the story "Other" with state FAILED
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Other}/acceptance-tests/{test:t1}/state" with body
      """
      {"state": "TO_CHECK"}
      """
    Then the response status is 200

  Scenario: An unknown state is rejected
    Given the acceptance test "t1" exists for the story "Login"
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests/{test:t1}/state" with body
      """
      {"state": "MAYBE"}
      """
    Then the response status is 400

  Scenario Outline: Ranking acceptance tests
    Given the acceptance test "t1" exists for the story "Login"
    And the acceptance test "t2" exists for the story "Login"
    And the acceptance test "t3" exists for the story "Login"
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests/{test:<moved>}/rank" with body
      """
      {"rank": <rank>}
      """
    Then the response status is 200
    And the response field "$[0].name" is "<first>"
    And the response field "$[1].name" is "<second>"
    And the response field "$[2].name" is "<third>"

    Examples:
      | moved | rank | first | second | third |
      | t1    | 3    | t2    | t3     | t1    |
      | t3    | 1    | t3    | t1     | t2    |
      | t1    | 99   | t2    | t3     | t1    |

  Scenario Outline: Ranking acceptance tests is a team and product owner operation
    Given the acceptance test "t1" exists for the story "Login"
    And the acceptance test "t2" exists for the story "Login"
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests/{test:t1}/rank" with body
      """
      {"rank": 2}
      """
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | sm   | 200    |
      | tm   | 200    |
      | sh   | 403    |
      | out  | 404    |

  Scenario: Tests of a story in another project are not reachable
    Given the project "OTH" exists with owner "alice"
    And the story "Foreign" exists in project "OTH" created by "alice"
    And the acceptance test "foreign test" exists for the story "Foreign"
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:OTH/Foreign}/acceptance-tests"
    Then the response status is 404
    And the response field "$.code" is "STORY_NOT_FOUND"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:OTH/Foreign}/acceptance-tests" with body
      """
      {"name": "Intruder"}
      """
    Then the response status is 404
    And the response field "$.code" is "STORY_NOT_FOUND"

  Scenario: A test of another story is not reachable through this story
    Given the story "Other" exists in project "KAN" created by "tm"
    And the acceptance test "other test" exists for the story "Other"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests/{test:other test}" with body
      """
      {"name": "Hijacked"}
      """
    Then the response status is 404
    And the response field "$.code" is "ACCEPTANCE_TEST_NOT_FOUND"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests/{test:other test}"
    Then the response status is 404
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests/{test:other test}/state" with body
      """
      {"state": "TO_CHECK"}
      """
    Then the response status is 404
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/acceptance-tests/{test:other test}/rank" with body
      """
      {"rank": 1}
      """
    Then the response status is 404
