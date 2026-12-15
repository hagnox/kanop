Feature: Story workflow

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

  Scenario Outline: Accepting a story
    Given the story "Login" exists in project "KAN" created by "tm"
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/accept"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | root  | 200    |
      | sm    | 403    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: A non-member of a public project cannot accept a story
    Given the project "KAN" is public
    And the story "Login" exists in project "KAN" created by "tm"
    And the client is logged in as "out"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/accept"
    Then the response status is 403

  Scenario: An anonymous client cannot accept a story
    Given the story "Login" exists in project "KAN" created by "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/accept"
    Then the response status is 401

  Scenario: Accepting moves the story to the end of the backlog and compacts the sandbox
    Given the story "A" exists in project "KAN" created by "tm"
    And the story "B" exists in project "KAN" created by "tm"
    And the story "C" exists in project "KAN" created by "tm"
    And the story "Ready" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "Sized" exists in project "KAN" created by "tm" with state ESTIMATED
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:B}/accept"
    Then the response status is 200
    And the response field "$.state" is "ACCEPTED"
    And the response field "$.rank" is the number 3
    And the response field "$.acceptedAt" is not null
    And the story "A" has the rank 1
    And the story "C" has the rank 2
    And the story "Ready" has the rank 1
    And the story "Sized" has the rank 2

  Scenario Outline: Only a suggested story can be accepted
    Given the story "Login" exists in project "KAN" created by "tm" with state <state>
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/accept"
    Then the response status is 409
    And the response field "$.code" is "INVALID_STORY_STATE"

    Examples:
      | state       |
      | ACCEPTED    |
      | ESTIMATED   |
      | PLANNED     |
      | IN_PROGRESS |
      | DONE        |

  Scenario: A story cannot be accepted before its dependency
    Given the story "A" exists in project "KAN" created by "tm"
    And the story "B" exists in project "KAN" created by "tm"
    And the story "B" depends on the story "A"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:B}/accept"
    Then the response status is 409
    And the response field "$.code" is "DEPENDENCY_NOT_ACCEPTED"
    And the response field "$.params.story" is "A"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/accept"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:B}/accept"
    Then the response status is 200

  Scenario: A story cannot be accepted in an archived project
    Given the story "Login" exists in project "KAN" created by "tm"
    And the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/accept"
    Then the response status is 403

  Scenario Outline: Estimating a story
    Given the story "Login" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/estimate" with body
      """
      {"effort": 5}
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

  Scenario: Setting an effort estimates the story and clearing it goes back to accepted
    Given the story "Login" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/estimate" with body
      """
      {"effort": 5.5}
      """
    Then the response status is 200
    And the response field "$.state" is "ESTIMATED"
    And the response field "$.effort" is the number 5.5
    And the response field "$.estimatedAt" is not null
    And the story "Login" has the rank 1
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/estimate" with body
      """
      {"effort": 8}
      """
    Then the response field "$.state" is "ESTIMATED"
    And the response field "$.effort" is the number 8
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/estimate" with body
      """
      {"effort": null}
      """
    Then the response status is 200
    And the response field "$.state" is "ACCEPTED"
    And the response field "$.effort" is null
    And the response field "$.estimatedAt" is null

  Scenario: Zero is a valid estimate
    Given the story "Login" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/estimate" with body
      """
      {"effort": 0}
      """
    Then the response status is 200
    And the response field "$.state" is "ESTIMATED"

  Scenario Outline: Invalid efforts are rejected
    Given the story "Login" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/estimate" with body
      """
      {"effort": <effort>}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

    Examples:
      | effort |
      | -1     |
      | 1000   |
      | 1.234  |

  Scenario Outline: Only accepted or estimated stories can be estimated
    Given the story "Login" exists in project "KAN" created by "tm" with state <state>
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/estimate" with body
      """
      {"effort": 3}
      """
    Then the response status is 409
    And the response field "$.code" is "INVALID_STORY_STATE"

    Examples:
      | state       |
      | SUGGESTED   |
      | PLANNED     |
      | IN_PROGRESS |
      | DONE        |

  Scenario: A story cannot be estimated in an archived project
    Given the story "Login" exists in project "KAN" created by "tm" with state ACCEPTED
    And the project "KAN" is archived
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/estimate" with body
      """
      {"effort": 3}
      """
    Then the response status is 403

  Scenario Outline: Returning a story to the sandbox
    Given the story "Login" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/return-to-sandbox"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | root  | 200    |
      | sm    | 403    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: Returning to the sandbox clears the estimate and ranks the story first
    Given the story "Idea" exists in project "KAN" created by "tm"
    And the story "Other" exists in project "KAN" created by "tm"
    And the story "Ready" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "Sized" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Last" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Sized}/return-to-sandbox"
    Then the response status is 200
    And the response field "$.state" is "SUGGESTED"
    And the response field "$.effort" is null
    And the response field "$.rank" is the number 1
    And the response field "$.acceptedAt" is null
    And the story "Idea" has the rank 2
    And the story "Other" has the rank 3
    And the story "Ready" has the rank 1
    And the story "Last" has the rank 2
    And the story "Sized" has no effort

  Scenario Outline: Only accepted or estimated stories return to the sandbox
    Given the story "Login" exists in project "KAN" created by "tm" with state <state>
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/return-to-sandbox"
    Then the response status is 409
    And the response field "$.code" is "INVALID_STORY_STATE"

    Examples:
      | state       |
      | SUGGESTED   |
      | PLANNED     |
      | IN_PROGRESS |
      | DONE        |

  Scenario: A story with an accepted dependent cannot return to the sandbox
    Given the story "A" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "B" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "B" depends on the story "A"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/return-to-sandbox"
    Then the response status is 409
    And the response field "$.code" is "DEPENDENT_STORY_ACCEPTED"
    And the story "A" has the state ACCEPTED

  Scenario: A story with a suggested dependent can return to the sandbox
    Given the story "A" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "B" exists in project "KAN" created by "tm"
    And the story "B" depends on the story "A"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/return-to-sandbox"
    Then the response status is 200

  Scenario Outline: Ranking a story in the backlog
    Given the story "A" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "C" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "Idea" exists in project "KAN" created by "tm"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:<moved>}/rank" with body
      """
      {"rank": <rank>}
      """
    Then the response status is 200
    And the response field "$" has 3 items
    And the response field "$[0].name" is "<first>"
    And the response field "$[1].name" is "<second>"
    And the response field "$[2].name" is "<third>"
    And the response field "$[0].rank" is the number 1
    And the response field "$[2].rank" is the number 3
    And the story "Idea" has the rank 1

    Examples:
      | moved | rank | first | second | third |
      | A     | 3    | B     | C      | A     |
      | C     | 1    | C     | A      | B     |
      | A     | 99   | B     | C      | A     |
      | B     | 2    | A     | B      | C     |

  Scenario: Ranking a story in the sandbox
    Given the story "A" exists in project "KAN" created by "tm"
    And the story "B" exists in project "KAN" created by "tm"
    And the story "Ready" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:B}/rank" with body
      """
      {"rank": 1}
      """
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[0].name" is "B"
    And the story "A" has the rank 2
    And the story "Ready" has the rank 1

  Scenario Outline: Only the product owner ranks stories
    Given the story "A" exists in project "KAN" created by "tm"
    And the story "B" exists in project "KAN" created by "tm"
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:A}/rank" with body
      """
      {"rank": 2}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | root  | 200    |
      | sm    | 403    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: A rank below one is rejected
    Given the story "A" exists in project "KAN" created by "tm"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:A}/rank" with body
      """
      {"rank": 0}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario: A story cannot be ranked before its dependency
    Given the story "A" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "B" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "B" depends on the story "A"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:B}/rank" with body
      """
      {"rank": 1}
      """
    Then the response status is 409
    And the response field "$.code" is "RANK_BREAKS_DEPENDENCY"
    And the response field "$.params.story" is "A"
    And the story "A" has the rank 1
    And the story "B" has the rank 2

  Scenario: A story cannot be ranked after its dependent
    Given the story "A" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "B" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "C" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "B" depends on the story "A"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:A}/rank" with body
      """
      {"rank": 3}
      """
    Then the response status is 409
    And the response field "$.code" is "RANK_BREAKS_DEPENDENCY"

  Scenario: A story can move between its dependency and another story
    Given the story "A" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "B" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "C" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "C" depends on the story "A"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:C}/rank" with body
      """
      {"rank": 2}
      """
    Then the response status is 200
    And the response field "$[0].name" is "A"
    And the response field "$[1].name" is "C"
    And the response field "$[2].name" is "B"

  Scenario: A done story cannot be ranked
    Given the story "Running" exists in project "KAN" created by "tm" with state DONE
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Running}/rank" with body
      """
      {"rank": 1}
      """
    Then the response status is 409
    And the response field "$.code" is "INVALID_STORY_STATE"

  Scenario: A story cannot be ranked in an archived project
    Given the story "A" exists in project "KAN" created by "tm"
    And the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:A}/rank" with body
      """
      {"rank": 1}
      """
    Then the response status is 403

  Scenario: A dependency change cannot move a story after its own dependent
    Given the story "A" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "B" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "C" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "B" depends on the story "A"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:A}" with body
      """
      {"name": "A", "type": "USER_STORY", "businessValue": 1, "dependsOnId": {story:C}}
      """
    Then the response status is 409
    And the response field "$.code" is "RANK_BREAKS_DEPENDENCY"
    And the story "A" has the rank 1
