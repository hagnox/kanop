Feature: Actor API

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"

  Scenario Outline: Only the Product Owner and the Scrum Master write actors, every member reads them
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/actors" with body
      """
      {"name": "Customer"}
      """
    Then the response status is <create>
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/actors" with body
      """
      {"name": "Admin"}
      """
    And the client calls POST "/api/v1/projects/{project:KAN}/actors" with body
      """
      {"name": "Visitor"}
      """
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/actors"
    Then the response status is <read>
    When the client calls PUT "/api/v1/projects/{project:KAN}/actors/{actor:Admin}" with body
      """
      {"name": "Administrator"}
      """
    Then the response status is <create_ok>
    When the client calls DELETE "/api/v1/projects/{project:KAN}/actors/{actor:Visitor}"
    Then the response status is <delete>

    Examples:
      | user | create | read | create_ok | delete |
      | po   | 201    | 200  | 200       | 204    |
      | sm   | 201    | 200  | 200       | 204    |
      | tm   | 403    | 200  | 403       | 403    |
      | sh   | 403    | 200  | 403       | 403    |
      | out  | 404    | 404  | 404       | 404    |

  Scenario: A new actor gets a uid, a trimmed name and no story
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/actors" with body
      """
      {"name": "  Customer  "}
      """
    Then the response status is 201
    And the response field "$.name" is "Customer"
    And the response field "$.uid" is the number 1
    And the response field "$.storyCount" is the number 0

  Scenario: An actor name is unique in the project, ignoring case
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/actors" with body
      """
      {"name": "Customer"}
      """
    And the client calls POST "/api/v1/projects/{project:KAN}/actors" with body
      """
      {"name": "customer"}
      """
    Then the response status is 409
    And the response field "$.code" is "ACTOR_NAME_TAKEN"
    When the client calls POST "/api/v1/projects/{project:KAN}/actors" with body
      """
      {"name": "Visitor"}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/actors/{actor:Visitor}" with body
      """
      {"name": "CUSTOMER"}
      """
    Then the response status is 409
    And the response field "$.code" is "ACTOR_NAME_TAKEN"

  Scenario Outline: Invalid actor names are rejected
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/actors" with body
      """
      <body>
      """
    Then the response status is 400

    Examples:
      | body                |
      | {}                  |
      | {"name": "   "}     |

  Scenario: Actors are listed by name, ignoring case
    Given the actor "visitor" exists in project "KAN"
    And the actor "Admin" exists in project "KAN"
    And the actor "buyer" exists in project "KAN"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/actors"
    Then the response status is 200
    And the response field "$[0].name" is "Admin"
    And the response field "$[1].name" is "buyer"
    And the response field "$[2].name" is "visitor"

  Scenario: A story is linked to its actors, and the backlog filters by actor
    Given the story "Login" exists in project "KAN" created by "po"
    And the story "Search" exists in project "KAN" created by "po"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/actors" with body
      """
      {"name": "Customer"}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login", "type": "USER_STORY", "description": "As Customer, I want to sign in", "actorIds": [{actor:Customer}]}
      """
    Then the response status is 200
    And the response field "$.actorIds" has 1 items
    And the response field "$.actorIds[0]" is the id "{actor:Customer}"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login", "type": "USER_STORY", "description": "As Customer, I want to sign in"}
      """
    Then the response field "$.actorIds" has 1 items
    When the client calls GET "/api/v1/projects/{project:KAN}/stories?actorId={actor:Customer}"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].name" is "Login"
    When the client calls GET "/api/v1/projects/{project:KAN}/actors/{actor:Customer}"
    Then the response field "$.storyCount" is the number 1

  Scenario: A story cannot be linked to an actor of another project
    Given the project "OTHER" exists with owner "po"
    And the story "Login" exists in project "KAN" created by "po"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:OTHER}/actors" with body
      """
      {"name": "Stranger"}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login", "type": "USER_STORY", "actorIds": [{actor:Stranger}]}
      """
    Then the response status is 404
    And the response field "$.code" is "ACTOR_NOT_FOUND"

  Scenario: Deleting an actor keeps its stories and unlinks them
    Given the story "Login" exists in project "KAN" created by "po"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/actors" with body
      """
      {"name": "Customer"}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login", "type": "USER_STORY", "actorIds": [{actor:Customer}]}
      """
    And the client calls DELETE "/api/v1/projects/{project:KAN}/actors/{actor:Customer}"
    Then the response status is 204
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}"
    Then the response status is 200
    And the response field "$.actorIds" has 0 items

  Scenario: A copied story keeps its actors
    Given the story "Login" exists in project "KAN" created by "po"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/actors" with body
      """
      {"name": "Customer"}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login", "type": "USER_STORY", "actorIds": [{actor:Customer}]}
      """
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/copy"
    Then the response status is 201
    And the response field "$.actorIds" has 1 items

  Scenario Outline: A story refuses actor ids that cannot exist
    Given the story "Login" exists in project "KAN" created by "po"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login", "type": "USER_STORY", "actorIds": <ids>}
      """
    Then the response status is 400

    Examples:
      | ids    |
      | [null] |
      | [-1]   |
      | [0]    |
