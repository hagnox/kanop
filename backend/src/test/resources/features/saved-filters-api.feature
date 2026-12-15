Feature: Saved backlog filters API

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "tm2" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "tm2" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the feature "Search" exists in project "KAN"
    And the actor "Customer" exists in project "KAN"
    And the story "Login" exists in project "KAN" created by "tm" with state ACCEPTED

  Scenario: A member saves a private filter with every criterion
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/saved-filters" with body
      """
      {"name": " My defects ", "search": "login", "featureId": {feature:Search}, "storyType": "DEFECT",
       "tag": "mobile", "creatorIds": [{user:tm}, {user:po}], "actorId": {actor:Customer}}
      """
    Then the response status is 201
    And the response field "$.name" is "My defects"
    And the response field "$.shared" is false
    And the response field "$.mine" is true
    And the response field "$.editable" is true
    And the response field "$.ownerId" is the id "{user:tm}"
    And the response field "$.search" is "login"
    And the response field "$.featureId" is the id "{feature:Search}"
    And the response field "$.storyType" is "DEFECT"
    And the response field "$.tag" is "mobile"
    And the response field "$.creatorIds" has 2 items
    And the response field "$.actorId" is the id "{actor:Customer}"

  Scenario: A private filter is seen by its owner only
    Given the client is logged in as "tm"
    And the client calls POST "/api/v1/projects/{project:KAN}/saved-filters" with body
      """
      {"name": "Mine", "search": "login"}
      """
    And the client is logged in as "tm2"
    When the client calls GET "/api/v1/projects/{project:KAN}/saved-filters"
    Then the response status is 200
    And the response field "$" has 0 items
    When the client calls GET "/api/v1/projects/{project:KAN}/saved-filters/{filter:Mine}"
    Then the response status is 404
    And the response field "$.code" is "SAVED_FILTER_NOT_FOUND"
    Given the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/saved-filters/{filter:Mine}"
    Then the response status is 404

  Scenario: A filter shared by the Product Owner is seen by every reader with the same criteria
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/saved-filters" with body
      """
      {"name": "Search defects", "shared": true, "featureId": {feature:Search}, "storyType": "DEFECT"}
      """
    And the response status is 201
    And the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/saved-filters"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].name" is "Search defects"
    And the response field "$[0].shared" is true
    And the response field "$[0].mine" is false
    And the response field "$[0].editable" is false
    And the response field "$[0].featureId" is the id "{feature:Search}"
    And the response field "$[0].storyType" is "DEFECT"

  Scenario Outline: Only the Product Owner and the Scrum Master share a filter
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/saved-filters" with body
      """
      {"name": "Team view", "shared": true}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | po    | 201    |
      | sm    | 201    |
      | alice | 201    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: A team member cannot share their filter afterwards, the Scrum Master can unshare a shared one
    Given the client is logged in as "tm"
    And the client calls POST "/api/v1/projects/{project:KAN}/saved-filters" with body
      """
      {"name": "Mine"}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/saved-filters/{filter:Mine}" with body
      """
      {"name": "Mine", "shared": true}
      """
    Then the response status is 403
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/saved-filters" with body
      """
      {"name": "Shared", "shared": true}
      """
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/saved-filters/{filter:Shared}" with body
      """
      {"name": "Renamed", "shared": true}
      """
    Then the response status is 403
    Given the client is logged in as "sm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/saved-filters/{filter:Shared}" with body
      """
      {"name": "Shared", "shared": false}
      """
    Then the response status is 200
    And the response field "$.shared" is false

  Scenario: A team member cannot delete a shared filter, the Scrum Master deletes the Product Owner's one
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/saved-filters" with body
      """
      {"name": "Shared", "shared": true}
      """
    And the client is logged in as "tm"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/saved-filters/{filter:Shared}"
    Then the response status is 403
    Given the client is logged in as "sm"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/saved-filters/{filter:Shared}"
    Then the response status is 204
    When the client calls GET "/api/v1/projects/{project:KAN}/saved-filters"
    Then the response status is 200
    And the response field "$" has 0 items

  Scenario: The owner renames and deletes their filter, and the stories stay
    Given the client is logged in as "tm"
    And the client calls POST "/api/v1/projects/{project:KAN}/saved-filters" with body
      """
      {"name": "Mine", "search": "login", "creatorIds": [{user:tm}]}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/saved-filters/{filter:Mine}" with body
      """
      {"name": "Logins", "search": "login"}
      """
    Then the response status is 200
    And the response field "$.name" is "Logins"
    And the response field "$.creatorIds" has 0 items
    When the client calls DELETE "/api/v1/projects/{project:KAN}/saved-filters/{filter:Logins}"
    Then the response status is 204
    When the client calls GET "/api/v1/projects/{project:KAN}/saved-filters"
    Then the response field "$" has 0 items
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}"
    Then the response status is 200

  Scenario: A name already seen in the project is refused, another member's private name is not
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/saved-filters" with body
      """
      {"name": "Defects", "shared": true}
      """
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/saved-filters" with body
      """
      {"name": "defects"}
      """
    Then the response status is 409
    And the response field "$.code" is "SAVED_FILTER_NAME_TAKEN"
    When the client calls POST "/api/v1/projects/{project:KAN}/saved-filters" with body
      """
      {"name": "Mine"}
      """
    Then the response status is 201
    Given the client is logged in as "tm2"
    When the client calls POST "/api/v1/projects/{project:KAN}/saved-filters" with body
      """
      {"name": "Mine"}
      """
    Then the response status is 201

  Scenario Outline: Invalid filters are refused
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/saved-filters" with body
      """
      <body>
      """
    Then the response status is 400

    Examples:
      | body                                       |
      | {"name": ""}                               |
      | {"name": "x", "featureId": 999999}         |
      | {"name": "x", "creatorIds": [999999]}      |
      | {"name": "x", "actorId": 999999}           |
      | {"name": "x", "storyType": "EPIC"}         |

  Scenario: A filter cannot keep an actor of another project
    Given the project "OTHER" exists with owner "alice"
    And the actor "Partner" exists in project "OTHER"
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/saved-filters" with body
      """
      {"name": "x", "actorId": {actor:Partner}}
      """
    Then the response status is 400

  Scenario: Deleting an actor keeps the filters that used it, without the actor
    Given the client is logged in as "tm"
    And the client calls POST "/api/v1/projects/{project:KAN}/saved-filters" with body
      """
      {"name": "Mine", "tag": "mobile", "actorId": {actor:Customer}}
      """
    And the client is logged in as "po"
    And the client calls DELETE "/api/v1/projects/{project:KAN}/actors/{actor:Customer}"
    And the response status is 204
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/saved-filters/{filter:Mine}"
    Then the response status is 200
    And the response field "$.actorId" is null
    And the response field "$.tag" is "mobile"

  Scenario: A filter of an archived project is read but not saved
    Given the client is logged in as "tm"
    And the client calls POST "/api/v1/projects/{project:KAN}/saved-filters" with body
      """
      {"name": "Mine"}
      """
    And the project "KAN" is archived
    When the client calls GET "/api/v1/projects/{project:KAN}/saved-filters"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/saved-filters" with body
      """
      {"name": "Other"}
      """
    Then the response status is 403

  Scenario: An anonymous client cannot read the filters
    When the client calls GET "/api/v1/projects/{project:KAN}/saved-filters"
    Then the response status is 401
