Feature: Story API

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

  Scenario Outline: Listing and reading stories
    Given the story "Login" exists in project "KAN" created by "tm"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories"
    Then the response status is <status>
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}"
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

  Scenario: Any user reads the stories of a public project
    Given the project "KAN" is public
    And the story "Login" exists in project "KAN" created by "tm"
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories"
    Then the response status is 200
    And the response field "$" has 1 items

  Scenario: An anonymous client cannot list stories
    When the client calls GET "/api/v1/projects/{project:KAN}/stories"
    Then the response status is 401

  Scenario Outline: Creating a story
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "type": "USER_STORY", "businessValue": 3}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 201    |
      | po    | 201    |
      | sm    | 201    |
      | tm    | 201    |
      | sh    | 201    |
      | root  | 201    |
      | out   | 404    |

  Scenario: A non-member of a public project cannot create a story
    Given the project "KAN" is public
    And the client is logged in as "out"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "type": "USER_STORY", "businessValue": 3}
      """
    Then the response status is 403

  Scenario: A story cannot be created in an archived project
    Given the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "type": "USER_STORY", "businessValue": 3}
      """
    Then the response status is 403

  Scenario: A new story is suggested at the end of the sandbox
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "description": "As a user", "type": "USER_STORY", "businessValue": 3, "origin": "Customer"}
      """
    Then the response status is 201
    And the response field "$.uid" is the number 1
    And the response field "$.rank" is the number 1
    And the response field "$.state" is "SUGGESTED"
    And the response field "$.creator.username" is "tm"
    And the response field "$.testState" is "NO_TEST"
    And the response field "$.acceptanceTestCount" is the number 0
    And the response field "$.acceptanceTestFailedCount" is the number 0
    And the response field "$.taskCount" is the number 0
    And the response field "$.commentCount" is the number 0
    And the response field "$.docCount" is the number 0
    And the response field "$.remainingTime" is the number 0
    And the response field "$.effort" is null
    And the response field "$.featureId" is null
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Logout", "type": "DEFECT", "businessValue": 0}
      """
    Then the response status is 201
    And the response field "$.uid" is the number 2
    And the response field "$.rank" is the number 2
    And the response field "$.type" is "DEFECT"

  Scenario Outline: Invalid story bodies are rejected
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      <body>
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

    Examples:
      | body                                                            |
      | {"name": "", "type": "USER_STORY", "businessValue": 1}          |
      | {"name": "A", "businessValue": 1}                               |
      | {"name": "A", "type": "USER_STORY", "businessValue": -1}        |

  Scenario: Story names are unique per project
    Given the story "Login" exists in project "KAN" created by "tm"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "type": "USER_STORY", "businessValue": 1}
      """
    Then the response status is 409
    And the response field "$.code" is "STORY_NAME_TAKEN"

  Scenario: A story can be linked to a feature and a dependency
    Given the feature "Search" exists in project "KAN"
    And the story "Login" exists in project "KAN" created by "tm"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Logout", "type": "USER_STORY", "businessValue": 1,
       "featureId": {feature:Search}, "dependsOnId": {story:Login}}
      """
    Then the response status is 201
    And the response field "$.featureId" is the id "{feature:Search}"
    And the response field "$.dependsOnId" is the id "{story:Login}"

  Scenario Outline: Links to unknown or foreign resources are rejected
    Given the project "OTH" exists with owner "alice"
    And the feature "Other" exists in project "OTH"
    And the story "Foreign" exists in project "OTH" created by "alice"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "type": "USER_STORY", "businessValue": 1, <link>}
      """
    Then the response status is <status>
    And the response field "$.code" is "<code>"

    Examples:
      | link                          | status | code               |
      | "featureId": {feature:OTH/Other}   | 404    | FEATURE_NOT_FOUND  |
      | "featureId": 999999           | 404    | FEATURE_NOT_FOUND  |
      | "dependsOnId": {story:OTH/Foreign} | 400    | INVALID_DEPENDENCY |
      | "dependsOnId": 999999         | 400    | INVALID_DEPENDENCY |

  Scenario Outline: Updating a story
    Given the story "Login" exists in project "KAN" created by "tm"
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login v2", "type": "DEFECT", "businessValue": 8, "description": "Edited"}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | root  | 200    |
      | tm    | 200    |
      | sm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: A stakeholder edits the story they suggested
    Given the story "Idea" exists in project "KAN" created by "sh"
    And the client is logged in as "sh"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Idea}" with body
      """
      {"name": "Better idea", "type": "USER_STORY", "businessValue": 2}
      """
    Then the response status is 200
    And the response field "$.name" is "Better idea"

  Scenario: The creator can no longer edit an accepted story
    Given the story "Login" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login v2", "type": "USER_STORY", "businessValue": 1}
      """
    Then the response status is 403

  Scenario: The product owner edits an accepted story
    Given the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login v2", "type": "USER_STORY", "businessValue": 1}
      """
    Then the response status is 200
    And the response field "$.state" is "ESTIMATED"
    And the response field "$.effort" is the number 3

  Scenario: A done story cannot be edited
    Given the story "Login" exists in project "KAN" created by "tm" with state DONE
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login v2", "type": "USER_STORY", "businessValue": 1}
      """
    Then the response status is 409
    And the response field "$.code" is "STORY_DONE"

  Scenario: A story cannot be edited in an archived project
    Given the story "Login" exists in project "KAN" created by "tm"
    And the project "KAN" is archived
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login v2", "type": "USER_STORY", "businessValue": 1}
      """
    Then the response status is 403

  Scenario: A story cannot take the name of another story
    Given the story "Login" exists in project "KAN" created by "tm"
    And the story "Logout" exists in project "KAN" created by "tm"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Logout}" with body
      """
      {"name": "Login", "type": "USER_STORY", "businessValue": 1}
      """
    Then the response status is 409
    And the response field "$.code" is "STORY_NAME_TAKEN"

  Scenario: A story cannot be linked to a done feature
    Given the feature "Search" exists in project "KAN"
    And the feature "Search" is done
    And the story "Login" exists in project "KAN" created by "tm"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login", "type": "USER_STORY", "businessValue": 1, "featureId": {feature:Search}}
      """
    Then the response status is 409
    And the response field "$.code" is "FEATURE_DONE"

  Scenario: A story can be moved to another feature and unlinked
    Given the feature "Search" exists in project "KAN"
    And the story "Login" exists in project "KAN" created by "tm"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login", "type": "USER_STORY", "businessValue": 1, "featureId": {feature:Search}}
      """
    Then the response status is 200
    And the response field "$.featureId" is the id "{feature:Search}"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login", "type": "USER_STORY", "businessValue": 1}
      """
    Then the response status is 200
    And the response field "$.featureId" is null

  Scenario: A story cannot depend on itself
    Given the story "Login" exists in project "KAN" created by "tm"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login", "type": "USER_STORY", "businessValue": 1, "dependsOnId": {story:Login}}
      """
    Then the response status is 400
    And the response field "$.code" is "INVALID_DEPENDENCY"

  Scenario: Dependency cycles are rejected
    Given the story "A" exists in project "KAN" created by "tm"
    And the story "B" exists in project "KAN" created by "tm"
    And the story "C" exists in project "KAN" created by "tm"
    And the story "B" depends on the story "A"
    And the story "C" depends on the story "B"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:A}" with body
      """
      {"name": "A", "type": "USER_STORY", "businessValue": 1, "dependsOnId": {story:C}}
      """
    Then the response status is 400
    And the response field "$.code" is "INVALID_DEPENDENCY"

  Scenario: Depending on a story placed later moves the story after its dependency
    Given the story "A" exists in project "KAN" created by "tm"
    And the story "B" exists in project "KAN" created by "tm"
    And the story "C" exists in project "KAN" created by "tm"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:A}" with body
      """
      {"name": "A", "type": "USER_STORY", "businessValue": 1, "dependsOnId": {story:B}}
      """
    Then the response status is 200
    And the story "B" has the rank 1
    And the story "A" has the rank 2
    And the story "C" has the rank 3

  Scenario: An accepted story cannot depend on a suggested story
    Given the story "A" exists in project "KAN" created by "tm"
    And the story "B" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:B}" with body
      """
      {"name": "B", "type": "USER_STORY", "businessValue": 1, "dependsOnId": {story:A}}
      """
    Then the response status is 409
    And the response field "$.code" is "DEPENDENCY_NOT_ACCEPTED"

  Scenario Outline: Deleting a story
    Given the story "Login" exists in project "KAN" created by "tm"
    And the client is logged in as "<user>"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/stories/{story:Login}"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 204    |
      | po    | 204    |
      | root  | 204    |
      | tm    | 204    |
      | sm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: The creator deletes an accepted story
    Given the story "Login" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client is logged in as "tm"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/stories/{story:Login}"
    Then the response status is 204
    And the story "Login" does not exist

  Scenario Outline: A planned story cannot be deleted
    Given the story "Login" exists in project "KAN" created by "tm" with state <state>
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/stories/{story:Login}"
    Then the response status is 409
    And the response field "$.code" is "STORY_ALREADY_PLANNED"

    Examples:
      | state       |
      | PLANNED     |
      | IN_PROGRESS |
      | DONE        |

  Scenario: Deleting a story compacts the ranks and unlinks its dependents
    Given the story "A" exists in project "KAN" created by "tm"
    And the story "B" exists in project "KAN" created by "tm"
    And the story "C" exists in project "KAN" created by "tm"
    And the story "C" depends on the story "A"
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/stories/{story:A}"
    Then the response status is 204
    And the story "B" has the rank 1
    And the story "C" has the rank 2
    And the story "C" depends on nothing

  Scenario: A story cannot be deleted in an archived project
    Given the story "Login" exists in project "KAN" created by "tm"
    And the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/stories/{story:Login}"
    Then the response status is 403

  Scenario Outline: A story of another project is not reachable
    Given the project "OTH" exists with owner "alice"
    And the story "Foreign" exists in project "OTH" created by "alice"
    And the client is logged in as "alice"
    When the client calls <method> "/api/v1/projects/{project:KAN}/stories/{story:OTH/Foreign}<suffix>"
    Then the response status is 404
    And the response field "$.code" is "STORY_NOT_FOUND"

    Examples:
      | method | suffix             |
      | GET    |                    |
      | DELETE |                    |
      | POST   | /accept            |
      | POST   | /return-to-sandbox |

  Scenario Outline: A story of another project cannot be changed through this project
    Given the project "OTH" exists with owner "alice"
    And the story "Foreign" exists in project "OTH" created by "alice"
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:OTH/Foreign}<suffix>" with body
      """
      <body>
      """
    Then the response status is 404
    And the response field "$.code" is "STORY_NOT_FOUND"

    Examples:
      | suffix    | body                                                      |
      |           | {"name": "A", "type": "USER_STORY", "businessValue": 1}   |
      | /estimate | {"effort": 3}                                             |
      | /rank     | {"rank": 1}                                               |

  Scenario: Stories are filtered by bucket, feature and state
    Given the feature "Search" exists in project "KAN"
    And the story "Idea" exists in project "KAN" created by "tm"
    And the story "Ready" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "Sized" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Sized" belongs to the feature "Search"
    And the story "Running" exists in project "KAN" created by "tm" with state IN_PROGRESS
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories?bucket=SANDBOX"
    Then the response field "$" has 1 items
    And the response field "$[0].name" is "Idea"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories?bucket=BACKLOG"
    Then the response field "$" has 2 items
    And the response field "$[0].name" is "Ready"
    And the response field "$[1].name" is "Sized"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories?bucket=BACKLOG&state=ESTIMATED"
    Then the response field "$" has 1 items
    When the client calls GET "/api/v1/projects/{project:KAN}/stories?featureId={feature:Search}"
    Then the response field "$" has 1 items
    And the response field "$[0].name" is "Sized"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories?state=IN_PROGRESS"
    Then the response field "$" has 1 items
    When the client calls GET "/api/v1/projects/{project:KAN}/stories"
    Then the response field "$" has 4 items

  Scenario: An unknown bucket is rejected
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories?bucket=NOWHERE"
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario: The test state follows the acceptance tests
    Given the story "Login" exists in project "KAN" created by "tm"
    And the story "Logout" exists in project "KAN" created by "tm"
    And the story "Profile" exists in project "KAN" created by "tm"
    And the acceptance test "t1" exists for the story "Login"
    And the acceptance test "t2" exists for the story "Login" with state SUCCESS
    And the acceptance test "t3" exists for the story "Logout" with state SUCCESS
    And the acceptance test "t4" exists for the story "Profile" with state FAILED
    And the acceptance test "t5" exists for the story "Profile"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories"
    Then the response field "$[0].testState" is "TO_CHECK"
    And the response field "$[0].acceptanceTestCount" is the number 2
    And the response field "$[0].acceptanceTestFailedCount" is the number 0
    And the response field "$[0].acceptanceTestToCheckCount" is the number 1
    And the response field "$[1].testState" is "SUCCESS"
    And the response field "$[1].acceptanceTestCount" is the number 1
    And the response field "$[2].testState" is "FAILED"
    And the response field "$[2].acceptanceTestCount" is the number 2
    And the response field "$[2].acceptanceTestFailedCount" is the number 1
    And the response field "$[2].acceptanceTestToCheckCount" is the number 1

  Scenario: The comment count follows the comments of the story
    Given the story "Login" exists in project "KAN" created by "tm"
    And the story "Logout" exists in project "KAN" created by "tm"
    And the comment "First" exists on the story "Login" by "tm"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories"
    Then the response field "$[0].commentCount" is the number 1
    And the response field "$[1].commentCount" is the number 0
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments" with body
      """
      {"body": "Second"}
      """
    Then the response status is 201
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}"
    Then the response field "$.commentCount" is the number 2
    When the client calls DELETE "/api/v1/projects/{project:KAN}/comments/{comment:First}"
    Then the response status is 204
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}"
    Then the response field "$.commentCount" is the number 1

  Scenario: An omitted business value defaults to zero
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the response field "$.businessValue" is the number 0
