Feature: Project member API

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the user "newbie" exists
    And the administrator "root" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"

  Scenario Outline: Listing members
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/members"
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

  Scenario: Members are listed with their roles sorted by username
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/members"
    Then the response field "$" has 5 items
    And the response field "$[0].user.username" is "alice"
    And the response field "$[0].roles" has 2 items
    And the response field "$[1].user.username" is "po"
    And the response field "$[1].roles[0]" is "PRODUCT_OWNER"
    And the response field "$[4].user.username" is "tm"

  Scenario: A non-member does not learn that a private project exists
    Given the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/members"
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"

  Scenario: Any user lists the members of a public project
    Given the project "KAN" is public
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/members"
    Then the response status is 200

  Scenario: An anonymous client cannot list members
    When the client calls GET "/api/v1/projects/{project:KAN}/members"
    Then the response status is 401

  Scenario Outline: Adding a member
    Given the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/members/{user:newbie}" with body
      """
      {"roles": ["TEAM_MEMBER"]}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | sm    | 200    |
      | root  | 200    |
      | po    | 403    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: An added member is returned and listed
    Given the client is logged in as "sm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/members/{user:newbie}" with body
      """
      {"roles": ["TEAM_MEMBER"]}
      """
    Then the response status is 200
    And the response field "$.user.username" is "newbie"
    And the response field "$.roles[0]" is "TEAM_MEMBER"
    When the client calls GET "/api/v1/projects/{project:KAN}/members"
    Then the response field "$" has 6 items

  Scenario: An anonymous client cannot change members
    When the client calls PUT "/api/v1/projects/{project:KAN}/members/{user:newbie}" with body
      """
      {"roles": ["TEAM_MEMBER"]}
      """
    Then the response status is 401

  Scenario: Changing the roles of a member replaces the previous ones
    Given the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:KAN}/members/{user:tm}" with body
      """
      {"roles": ["PRODUCT_OWNER", "SCRUM_MASTER"]}
      """
    Then the response status is 200
    And the response field "$.roles" has 2 items
    When the client calls GET "/api/v1/projects/{project:KAN}/members"
    Then the response field "$" has 5 items
    And the response field "$[4].user.username" is "tm"
    And the response field "$[4].roles" has 2 items

  Scenario: Setting the same roles twice is idempotent
    Given the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:KAN}/members/{user:tm}" with body
      """
      {"roles": ["TEAM_MEMBER"]}
      """
    Then the response status is 200
    And the response field "$.roles" has 1 items

  Scenario Outline: Role sets are validated
    Given the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:KAN}/members/{user:newbie}" with body
      """
      {"roles": <roles>}
      """
    Then the response status is 400
    And the response field "$.code" is "<code>"

    Examples:
      | roles                                            | code             |
      | ["PRODUCT_OWNER", "TEAM_MEMBER"]                 | INVALID_ROLE_SET |
      | ["SCRUM_MASTER", "TEAM_MEMBER"]                  | INVALID_ROLE_SET |
      | ["STAKEHOLDER", "TEAM_MEMBER"]                   | INVALID_ROLE_SET |
      | ["PRODUCT_OWNER", "SCRUM_MASTER", "TEAM_MEMBER"] | INVALID_ROLE_SET |
      | []                                               | VALIDATION_ERROR |
      | null                                             | VALIDATION_ERROR |
      | ["BOSS"]                                         | INVALID_REQUEST  |

  Scenario: A stakeholder can be added on a private project
    Given the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:KAN}/members/{user:newbie}" with body
      """
      {"roles": ["STAKEHOLDER"]}
      """
    Then the response status is 200

  Scenario: A stakeholder cannot be added on a public project
    Given the project "KAN" is public
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:KAN}/members/{user:newbie}" with body
      """
      {"roles": ["STAKEHOLDER"]}
      """
    Then the response status is 400
    And the response field "$.code" is "STAKEHOLDER_ON_PUBLIC_PROJECT"

  Scenario: An unknown user cannot be added
    Given the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:KAN}/members/999999" with body
      """
      {"roles": ["TEAM_MEMBER"]}
      """
    Then the response status is 404
    And the response field "$.code" is "USER_NOT_FOUND"

  Scenario: A disabled user cannot be added
    Given the user "newbie" is disabled
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:KAN}/members/{user:newbie}" with body
      """
      {"roles": ["TEAM_MEMBER"]}
      """
    Then the response status is 404
    And the response field "$.code" is "USER_NOT_FOUND"

  Scenario: The roles of the owner cannot be changed
    Given the client is logged in as "sm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/members/{user:alice}" with body
      """
      {"roles": ["TEAM_MEMBER"]}
      """
    Then the response status is 409
    And the response field "$.code" is "OWNER_NOT_REMOVABLE"

  Scenario: Members cannot be changed on an archived project
    Given the project "KAN" is archived
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:KAN}/members/{user:newbie}" with body
      """
      {"roles": ["TEAM_MEMBER"]}
      """
    Then the response status is 403

  Scenario Outline: Removing a member
    Given the client is logged in as "<user>"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/members/{user:tm}"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 204    |
      | sm    | 204    |
      | root  | 204    |
      | tm    | 204    |
      | po    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: A removed member no longer reads the private project
    Given the client is logged in as "sm"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/members/{user:tm}"
    And the client is logged in as "tm"
    And the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response status is 404

  Scenario: An anonymous client cannot remove a member
    When the client calls DELETE "/api/v1/projects/{project:KAN}/members/{user:tm}"
    Then the response status is 401

  Scenario: A member can leave a project
    Given the client is logged in as "sh"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/members/{user:sh}"
    Then the response status is 204

  Scenario: A member can leave an archived project
    Given the project "KAN" is archived
    And the client is logged in as "tm"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/members/{user:tm}"
    Then the response status is 204

  Scenario: A scrum master cannot remove another member of an archived project
    Given the project "KAN" is archived
    And the client is logged in as "sm"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/members/{user:tm}"
    Then the response status is 403

  Scenario: The owner cannot be removed by a scrum master
    Given the client is logged in as "sm"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/members/{user:alice}"
    Then the response status is 409
    And the response field "$.code" is "OWNER_NOT_REMOVABLE"

  Scenario: The owner cannot leave the project
    Given the client is logged in as "alice"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/members/{user:alice}"
    Then the response status is 409
    And the response field "$.code" is "OWNER_NOT_REMOVABLE"

  Scenario: Removing someone who is not a member is not found
    Given the client is logged in as "alice"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/members/{user:newbie}"
    Then the response status is 404
    And the response field "$.code" is "MEMBER_NOT_FOUND"

  Scenario: A reader of a public project cannot remove members
    Given the project "KAN" is public
    And the client is logged in as "out"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/members/{user:tm}"
    Then the response status is 403
