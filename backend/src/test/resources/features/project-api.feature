Feature: Project API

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

  Scenario: A user creates a project and becomes its owner
    Given the client is logged in as "out"
    When the client calls POST "/api/v1/projects" with body
      """
      {"pkey": "NEW1", "name": "  New project ", "description": "About", "startDate": "2026-01-05",
       "privateProject": false, "planningPoker": "INTEGER"}
      """
    Then the response status is 201
    And the response field "$.pkey" is "NEW1"
    And the response field "$.name" is "New project"
    And the response field "$.planningPoker" is "INTEGER"
    And the response field "$.owner.username" is "out"
    And the response field "$.owned" is true
    And the response field "$.archived" is false
    And the response field "$.myRoles" has 2 items

  Scenario: The planning poker type defaults to Fibonacci
    Given the client is logged in as "out"
    When the client calls POST "/api/v1/projects" with body
      """
      {"pkey": "NEW1", "name": "New", "startDate": "2026-01-05", "privateProject": true}
      """
    Then the response status is 201
    And the response field "$.planningPoker" is "FIBONACCI"
    And the response field "$.privateProject" is true

  Scenario: The creator appears in the member list with both roles
    Given the client is logged in as "out"
    When the client calls POST "/api/v1/projects" with body
      """
      {"pkey": "NEW1", "name": "New", "startDate": "2026-01-05", "privateProject": true}
      """
    And the client calls GET "/api/v1/projects/{project:NEW1}/members"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].user.username" is "out"
    And the response field "$[0].roles" has 2 items

  Scenario: A taken project key is refused
    Given the client is logged in as "out"
    When the client calls POST "/api/v1/projects" with body
      """
      {"pkey": "KAN", "name": "Other", "startDate": "2026-01-05", "privateProject": false}
      """
    Then the response status is 409
    And the response field "$.code" is "PROJECT_KEY_TAKEN"

  Scenario Outline: Invalid project creation payloads are refused
    Given the client is logged in as "out"
    When the client calls POST "/api/v1/projects" with body
      """
      <body>
      """
    Then the response status is 400
    And the response field "$.code" is "<code>"

    Examples:
      | body                                                                         | code             |
      | {"pkey": "abc", "name": "N", "startDate": "2026-01-05"}                      | VALIDATION_ERROR |
      | {"pkey": "123", "name": "N", "startDate": "2026-01-05"}                      | VALIDATION_ERROR |
      | {"pkey": "ABCDEFGHIJK", "name": "N", "startDate": "2026-01-05"}              | VALIDATION_ERROR |
      | {"pkey": "", "name": "N", "startDate": "2026-01-05"}                         | VALIDATION_ERROR |
      | {"pkey": "OK", "name": " ", "startDate": "2026-01-05"}                       | VALIDATION_ERROR |
      | {"pkey": "OK", "startDate": "2026-01-05"}                                    | VALIDATION_ERROR |
      | {"pkey": "OK", "name": "N"}                                                  | VALIDATION_ERROR |
      | {"pkey": "OK", "name": "N", "startDate": "2026-01-05", "planningPoker": "X"} | INVALID_REQUEST  |

  Scenario: An anonymous client cannot create a project
    When the client calls POST "/api/v1/projects" with body
      """
      {"pkey": "NEW1", "name": "New", "startDate": "2026-01-05"}
      """
    Then the response status is 401

  Scenario Outline: Reading a private project
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}"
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

  Scenario: A non-member does not learn that a private project exists
    Given the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"

  Scenario: An unknown project is not found
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/999999"
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"

  Scenario: An anonymous client cannot read a project
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response status is 401

  Scenario: A project exposes the roles of the caller
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response status is 200
    And the response field "$.myRoles" has 1 items
    And the response field "$.myRoles[0]" is "TEAM_MEMBER"
    And the response field "$.owned" is false
    And the response field "$.owner.username" is "alice"

  Scenario: Any user reads a public project
    Given the project "KAN" is public
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response status is 200
    And the response field "$.myRoles" has 0 items

  Scenario: A reader of a public project cannot modify it
    Given the project "KAN" is public
    And the client is logged in as "out"
    When the client calls PUT "/api/v1/projects/{project:KAN}" with body
      """
      {"name": "X", "startDate": "2026-01-05", "privateProject": false, "planningPoker": "INTEGER"}
      """
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"

  Scenario Outline: Updating a project
    Given the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}" with body
      """
      {"name": "Renamed", "description": "New text", "startDate": "2026-02-01", "privateProject": true,
       "planningPoker": "INTEGER", "pkey": "HACK"}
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

  Scenario: Updating a project changes its fields but not its key
    Given the client is logged in as "sm"
    When the client calls PUT "/api/v1/projects/{project:KAN}" with body
      """
      {"name": "Renamed", "description": "New text", "startDate": "2026-02-01", "privateProject": true,
       "planningPoker": "INTEGER", "pkey": "HACK"}
      """
    Then the response status is 200
    And the response field "$.pkey" is "KAN"
    And the response field "$.name" is "Renamed"
    And the response field "$.description" is "New text"
    And the response field "$.startDate" is "2026-02-01"
    And the response field "$.planningPoker" is "INTEGER"

  Scenario Outline: Invalid project update payloads are refused
    Given the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:KAN}" with body
      """
      <body>
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

    Examples:
      | body                                                                |
      | {"name": "", "startDate": "2026-01-05", "planningPoker": "INTEGER"} |
      | {"startDate": "2026-01-05", "planningPoker": "INTEGER"}             |
      | {"name": "N", "planningPoker": "INTEGER"}                           |
      | {"name": "N", "startDate": "2026-01-05"}                            |

  Scenario: An anonymous client cannot update a project
    When the client calls PUT "/api/v1/projects/{project:KAN}" with body
      """
      {"name": "X", "startDate": "2026-01-05", "privateProject": true, "planningPoker": "INTEGER"}
      """
    Then the response status is 401

  Scenario Outline: Only the owner or an administrator changes the visibility of a project
    Given the project "KAN" is <from>
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}" with body
      """
      {"name": "KAN", "startDate": "2026-01-05", "privateProject": <privateProject>, "planningPoker": "FIBONACCI"}
      """
    Then the response status is <status>

    Examples:
      | from    | privateProject | user  | status |
      | private | false          | alice | 200    |
      | private | false          | root  | 200    |
      | private | false          | sm    | 403    |
      | private | false          | po    | 403    |
      | public  | true           | alice | 200    |
      | public  | true           | root  | 200    |
      | public  | true           | sm    | 403    |

  Scenario: A refused visibility change leaves the project and its stakeholders as they were
    Given the client is logged in as "sm"
    When the client calls PUT "/api/v1/projects/{project:KAN}" with body
      """
      {"name": "Renamed", "startDate": "2026-01-05", "privateProject": false, "planningPoker": "FIBONACCI"}
      """
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response field "$.name" is "Project KAN"
    And the response field "$.privateProject" is true
    When the client calls GET "/api/v1/projects/{project:KAN}/members"
    Then the response field "$[?(@.user.username=='sh')]" has 1 items

  Scenario: A Scrum Master who is not the owner still edits the other settings
    Given the project "KAN" is public
    And the client is logged in as "sm"
    When the client calls PUT "/api/v1/projects/{project:KAN}" with body
      """
      {"name": "Renamed", "startDate": "2026-01-05", "privateProject": false, "planningPoker": "FIBONACCI"}
      """
    Then the response status is 200
    And the response field "$.name" is "Renamed"
    And the response field "$.privateProject" is false

  Scenario: Making a project public removes its stakeholders
    Given the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:KAN}" with body
      """
      {"name": "KAN", "startDate": "2026-01-05", "privateProject": false, "planningPoker": "FIBONACCI"}
      """
    And the client calls GET "/api/v1/projects/{project:KAN}/members"
    Then the response status is 200
    And the response field "$" has 4 items
    And the response field "$[?(@.user.username=='sh')]" has 0 items

  Scenario Outline: Deleting a project
    Given the client is logged in as "<user>"
    When the client calls DELETE "/api/v1/projects/{project:KAN}"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 204    |
      | root  | 204    |
      | sm    | 403    |
      | po    | 403    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: A deleted project disappears from my projects
    Given the client is logged in as "alice"
    When the client calls DELETE "/api/v1/projects/{project:KAN}"
    And the client calls GET "/api/v1/projects?scope=mine"
    Then the response status is 200
    And the response field "$" has 0 items

  Scenario: An anonymous client cannot delete a project
    When the client calls DELETE "/api/v1/projects/{project:KAN}"
    Then the response status is 401

  Scenario Outline: Archiving a project
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/archive"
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

  Scenario: Archiving sets the archived flag
    Given the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/archive"
    Then the response field "$.archived" is true

  Scenario: An anonymous client cannot archive a project
    When the client calls POST "/api/v1/projects/{project:KAN}/archive"
    Then the response status is 401

  Scenario Outline: Unarchiving a project is reserved to administrators
    Given the project "KAN" is archived
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/unarchive"
    Then the response status is <status>

    Examples:
      | user  | status |
      | root  | 200    |
      | alice | 403    |
      | sm    | 403    |
      | po    | 403    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: Unarchiving clears the archived flag
    Given the project "KAN" is archived
    And the client is logged in as "root"
    When the client calls POST "/api/v1/projects/{project:KAN}/unarchive"
    Then the response field "$.archived" is false

  Scenario: An anonymous client cannot unarchive a project
    When the client calls POST "/api/v1/projects/{project:KAN}/unarchive"
    Then the response status is 401

  Scenario: An archived project stays readable
    Given the project "KAN" is archived
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response status is 200
    And the response field "$.archived" is true

  Scenario Outline: An archived project refuses modifications except from administrators
    Given the project "KAN" is archived
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}" with body
      """
      {"name": "X", "startDate": "2026-01-05", "privateProject": true, "planningPoker": "INTEGER"}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 403    |
      | sm    | 403    |
      | root  | 200    |

  Scenario: An archived project cannot be archived again by its owner
    Given the project "KAN" is archived
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:KAN}/archive"
    Then the response status is 403

  Scenario: The owner can delete an archived project
    Given the project "KAN" is archived
    And the client is logged in as "alice"
    When the client calls DELETE "/api/v1/projects/{project:KAN}"
    Then the response status is 204

  Scenario: Listing my projects
    Given the user "carol" exists
    And the project "ZED" exists with owner "carol"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].pkey" is "KAN"
    And the response field "$[0].myRoles[0]" is "TEAM_MEMBER"

  Scenario: The owner sees owned projects in the explicit mine scope
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/projects?scope=mine"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].myRoles" has 2 items

  Scenario: Projects are sorted by name
    Given the project "AAA" exists with owner "alice"
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects"
    Then the response field "$" has 2 items
    And the response field "$[0].pkey" is "AAA"
    And the response field "$[1].pkey" is "KAN"

  Scenario: Private projects are not listed to non-members
    Given the client is logged in as "out"
    When the client calls GET "/api/v1/projects?scope=public"
    Then the response status is 200
    And the response field "$" has 0 items

  Scenario: Listing public projects excludes the ones I belong to
    Given the project "KAN" is public
    And the user "carol" exists
    And the project "PUB" exists with owner "carol"
    And the project "PUB" is public
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects?scope=public"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].pkey" is "PUB"

  Scenario: A non-member sees public projects
    Given the project "KAN" is public
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects?scope=public"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].pkey" is "KAN"

  Scenario: An anonymous client cannot list projects
    When the client calls GET "/api/v1/projects"
    Then the response status is 401

  Scenario: The owner reads the project even without membership rows
    Given the project "KAN" has no membership rows
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response status is 200
    And the response field "$.owned" is true

  Scenario: The owner lists the project even without membership rows
    Given the project "KAN" has no membership rows
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects"
    Then the response status is 200
    And the response field "$[0].pkey" is "KAN"
    And the response field "$[0].myRoles" has 2 items

  Scenario: An unknown scope is rejected
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/projects?scope=all"
    Then the response status is 400
