Feature: Feature API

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

  Scenario Outline: Listing and reading features
    Given the feature "Search" exists in project "KAN"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/features"
    Then the response status is <status>
    When the client calls GET "/api/v1/projects/{project:KAN}/features/{feature:Search}"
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

  Scenario: Any user reads the features of a public project
    Given the project "KAN" is public
    And the feature "Search" exists in project "KAN"
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/features"
    Then the response status is 200
    And the response field "$" has 1 items

  Scenario: A non-member does not learn that a private project exists
    Given the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/features"
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"

  Scenario: An anonymous client cannot list features
    When the client calls GET "/api/v1/projects/{project:KAN}/features"
    Then the response status is 401

  Scenario Outline: Creating a feature
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/features" with body
      """
      {"name": "Search", "type": "FUNCTIONAL"}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 201    |
      | po    | 201    |
      | root  | 201    |
      | sm    | 403    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: A non-member of a public project cannot create a feature
    Given the project "KAN" is public
    And the client is logged in as "out"
    When the client calls POST "/api/v1/projects/{project:KAN}/features" with body
      """
      {"name": "Search", "type": "FUNCTIONAL"}
      """
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"

  Scenario: A feature cannot be created in an archived project
    Given the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/features" with body
      """
      {"name": "Search", "type": "FUNCTIONAL"}
      """
    Then the response status is 403

  Scenario: A new feature gets defaults, a uid and the last rank
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/features" with body
      """
      {"name": "Search", "description": "Find things", "color": "#ff0000", "businessValue": 5, "type": "ENABLER"}
      """
    Then the response status is 201
    And the response field "$.uid" is the number 1
    And the response field "$.rank" is the number 1
    And the response field "$.color" is "#ff0000"
    And the response field "$.type" is "ENABLER"
    And the response field "$.state" is "TODO"
    And the response field "$.storyCount" is the number 0
    And the response field "$.doneStoryCount" is the number 0
    And the response field "$.totalEffort" is the number 0
    And the response field "$.createdAt" is not null
    When the client calls POST "/api/v1/projects/{project:KAN}/features" with body
      """
      {"name": "Export"}
      """
    Then the response status is 201
    And the response field "$.uid" is the number 2
    And the response field "$.rank" is the number 2
    And the response field "$.color" is "#0067e8"
    And the response field "$.type" is "FUNCTIONAL"

  Scenario Outline: Invalid feature bodies are rejected
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/features" with body
      """
      <body>
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

    Examples:
      | body                               |
      | {"name": ""}                       |
      | {"name": "A", "color": "red"}      |
      | {"name": "A", "businessValue": -1} |

  Scenario: Feature names are unique per project
    Given the feature "Search" exists in project "KAN"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/features" with body
      """
      {"name": "Search"}
      """
    Then the response status is 409
    And the response field "$.code" is "FEATURE_NAME_TAKEN"

  Scenario Outline: Updating a feature
    Given the feature "Search" exists in project "KAN"
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/features/{feature:Search}" with body
      """
      {"name": "Search v2", "color": "#00ff00", "type": "ENABLER"}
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

  Scenario: Updating a feature changes its fields
    Given the feature "Search" exists in project "KAN"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/features/{feature:Search}" with body
      """
      {"name": "Search v2", "color": "#00ff00", "type": "ENABLER", "businessValue": 8}
      """
    Then the response status is 200
    And the response field "$.name" is "Search v2"
    And the response field "$.color" is "#00ff00"
    And the response field "$.businessValue" is the number 8

  Scenario: A feature cannot take the name of another feature
    Given the feature "Search" exists in project "KAN"
    And the feature "Export" exists in project "KAN"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/features/{feature:Export}" with body
      """
      {"name": "Search"}
      """
    Then the response status is 409
    And the response field "$.code" is "FEATURE_NAME_TAKEN"

  Scenario: A feature can be saved with its own name
    Given the feature "Search" exists in project "KAN"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/features/{feature:Search}" with body
      """
      {"name": "Search", "description": "Same name"}
      """
    Then the response status is 200

  Scenario Outline: A feature of another project is not reachable
    Given the project "OTH" exists with owner "alice"
    And the feature "Other" exists in project "OTH"
    And the client is logged in as "alice"
    When the client calls <method> "/api/v1/projects/{project:KAN}/features/{feature:OTH/Other}<suffix>"
    Then the response status is 404
    And the response field "$.code" is "FEATURE_NOT_FOUND"

    Examples:
      | method | suffix  |
      | GET    |         |
      | DELETE |         |
      | POST   | /done   |
      | POST   | /reopen |

  Scenario: Updating or ranking a feature of another project is not reachable
    Given the project "OTH" exists with owner "alice"
    And the feature "Other" exists in project "OTH"
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:KAN}/features/{feature:OTH/Other}" with body
      """
      {"name": "Other"}
      """
    Then the response status is 404
    When the client calls PUT "/api/v1/projects/{project:KAN}/features/{feature:OTH/Other}/rank" with body
      """
      {"rank": 1}
      """
    Then the response status is 404

  Scenario Outline: Deleting a feature
    Given the feature "Search" exists in project "KAN"
    And the client is logged in as "<user>"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/features/{feature:Search}"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 204    |
      | po    | 204    |
      | root  | 204    |
      | sm    | 403    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: Deleting a feature unlinks its stories and compacts the ranks
    Given the feature "A" exists in project "KAN"
    And the feature "B" exists in project "KAN"
    And the feature "C" exists in project "KAN"
    And the story "Login" exists in project "KAN" created by "tm"
    And the story "Login" belongs to the feature "B"
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/features/{feature:B}"
    Then the response status is 204
    And the story "Login" has no feature
    And the feature "A" has the rank 1
    And the feature "C" has the rank 2

  Scenario Outline: Ranking features
    Given the feature "A" exists in project "KAN"
    And the feature "B" exists in project "KAN"
    And the feature "C" exists in project "KAN"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/features/{feature:<moved>}/rank" with body
      """
      {"rank": <rank>}
      """
    Then the response status is 200
    And the response field "$[0].name" is "<first>"
    And the response field "$[1].name" is "<second>"
    And the response field "$[2].name" is "<third>"
    And the response field "$[0].rank" is the number 1
    And the response field "$[2].rank" is the number 3

    Examples:
      | moved | rank | first | second | third |
      | A     | 3    | B     | C      | A     |
      | C     | 1    | C     | A      | B     |
      | A     | 99   | B     | C      | A     |
      | B     | 2    | A     | B      | C     |

  Scenario Outline: Only the product owner ranks features
    Given the feature "A" exists in project "KAN"
    And the feature "B" exists in project "KAN"
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/features/{feature:A}/rank" with body
      """
      {"rank": 2}
      """
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | sm   | 403    |
      | tm   | 403    |
      | sh   | 403    |
      | out  | 404    |

  Scenario: A rank below one is rejected
    Given the feature "A" exists in project "KAN"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/features/{feature:A}/rank" with body
      """
      {"rank": 0}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario: Computed fields follow the linked stories
    Given the feature "Search" exists in project "KAN"
    And the story "One" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Two" exists in project "KAN" created by "tm" with state IN_PROGRESS
    And the story "Three" exists in project "KAN" created by "tm" with state DONE
    And the story "One" belongs to the feature "Search"
    And the story "Two" belongs to the feature "Search"
    And the story "Three" belongs to the feature "Search"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/features/{feature:Search}"
    Then the response status is 200
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.storyCount" is the number 3
    And the response field "$.doneStoryCount" is the number 1
    And the response field "$.totalEffort" is the number 3
    When the client calls GET "/api/v1/projects/{project:KAN}/features"
    Then the response field "$[0].storyCount" is the number 3

  Scenario Outline: Marking a feature done and reopening it
    Given the feature "Search" exists in project "KAN"
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/features/{feature:Search}/done"
    Then the response status is <status>
    When the client calls POST "/api/v1/projects/{project:KAN}/features/{feature:Search}/reopen"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | root | 200    |
      | sm   | 403    |
      | tm   | 403    |
      | sh   | 403    |
      | out  | 404    |

  Scenario: A feature with only finished stories can be marked done
    Given the feature "Search" exists in project "KAN"
    And the story "Login" exists in project "KAN" created by "tm" with state DONE
    And the story "Login" belongs to the feature "Search"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/features/{feature:Search}/done"
    Then the response status is 200
    And the response field "$.state" is "DONE"
    When the client calls POST "/api/v1/projects/{project:KAN}/features/{feature:Search}/reopen"
    Then the response status is 200
    And the response field "$.state" is "IN_PROGRESS"
    And the response field "$.doneAt" is null

  Scenario: A feature with open stories cannot be marked done
    Given the feature "Search" exists in project "KAN"
    And the story "Login" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "Login" belongs to the feature "Search"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/features/{feature:Search}/done"
    Then the response status is 409
    And the response field "$.code" is "FEATURE_HAS_OPEN_STORIES"

  Scenario: A done feature does not accept new stories
    Given the feature "Search" exists in project "KAN"
    And the feature "Search" is done
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "type": "USER_STORY", "businessValue": 1, "featureId": {feature:Search}}
      """
    Then the response status is 409
    And the response field "$.code" is "FEATURE_DONE"
