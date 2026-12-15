@portfolios
Feature: Portfolio API

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "tm" exists
    And the user "bo" exists
    And the user "sh" exists
    And the administrator "root" exists
    And the project "KAN" exists with owner "alice"
    And the project "OPS" exists with owner "alice"
    And the project "WEB" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"

  Scenario: An anonymous client cannot list portfolios
    When the client calls GET "/api/v1/portfolios"
    Then the response status is 401

  Scenario: A Product Owner creates a portfolio of their project and becomes its business owner
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/portfolios" with body
      """
      {"fkey": "PF1", "name": " Platform ", "description": "Every platform project", "projectIds": [{project:KAN}]}
      """
    Then the response status is 201
    And the response field "$.fkey" is "PF1"
    And the response field "$.name" is "Platform"
    And the response field "$.framework" is "DEFAULT"
    And the response field "$.role" is "BUSINESS_OWNER"
    And the response field "$.projects" has 1 items
    And the response field "$.projects[0].pkey" is "KAN"
    And the project "KAN" is in the portfolio "PF1"

  Scenario: The project list says which projects are already in a portfolio, without naming it
    Given the portfolio "OLD" exists with business owner "bo" and projects "KAN"
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects"
    Then the response status is 200
    And the response field "$[0].pkey" is "KAN"
    And the response field "$[0].inPortfolio" is true
    And the response field "$[1].pkey" is "OPS"
    And the response field "$[1].inPortfolio" is false
    And the response field "$[0].portfolio" is absent

  Scenario: A portfolio can start without projects
    Given the client is logged in as "bo"
    When the client calls POST "/api/v1/portfolios" with body
      """
      {"fkey": "EMPTY", "name": "Empty", "framework": "SAFE"}
      """
    Then the response status is 201
    And the response field "$.framework" is "SAFE"
    And the response field "$.projects" has 0 items

  Scenario Outline: The key and the name are checked
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/portfolios" with body
      """
      {"fkey": "<key>", "name": "<name>"}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

    Examples:
      | key         | name |
      | pf          | Ok   |
      | 123         | Ok   |
      | ABCDEFGHIJK | Ok   |
      | P-F         | Ok   |
      | PF          |      |

  Scenario: A key already taken by another portfolio is refused
    Given the portfolio "PF1" exists with business owner "bo" and projects ""
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/portfolios" with body
      """
      {"fkey": "PF1", "name": "Again"}
      """
    Then the response status is 409
    And the response field "$.code" is "PORTFOLIO_KEY_TAKEN"

  Scenario: Only a Product Owner of a project adds it to a portfolio
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/portfolios" with body
      """
      {"fkey": "PF1", "name": "Platform", "projectIds": [{project:KAN}]}
      """
    Then the response status is 403
    And the response field "$.code" is "PORTFOLIO_PROJECT_NOT_PRODUCT_OWNER"
    And the response field "$.params.project" is "KAN"
    And the project "KAN" is in no portfolio

  Scenario: A project the user cannot read is not found
    Given the client is logged in as "bo"
    When the client calls POST "/api/v1/portfolios" with body
      """
      {"fkey": "PF1", "name": "Platform", "projectIds": [{project:KAN}]}
      """
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"

  Scenario: A project already in another portfolio is refused
    Given the portfolio "OLD" exists with business owner "bo" and projects "KAN"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/portfolios" with body
      """
      {"fkey": "PF1", "name": "Platform", "projectIds": [{project:OPS}, {project:KAN}]}
      """
    Then the response status is 409
    And the response field "$.code" is "PORTFOLIO_PROJECT_TAKEN"
    And the project "KAN" is in the portfolio "OLD"
    And the project "OPS" is in no portfolio

  Scenario: A 21st project is refused
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/portfolios" with body
      """
      {"fkey": "PF1", "name": "Platform", "projectIds": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]}
      """
    Then the response status is 400
    And the response field "$.code" is "PORTFOLIO_PROJECT_LIMIT"
    And the response field "$.params.max" is "20"

  Scenario Outline: Portfolio creation kept to administrators
    Given portfolio creation is disabled
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/portfolios" with body
      """
      {"fkey": "PF1", "name": "Platform"}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 403    |
      | root  | 201    |

  Scenario Outline: Reading a portfolio
    Given the portfolio "PF1" exists with business owner "bo" and projects "KAN"
    And "sh" is a portfolio stakeholder of "PF1"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/portfolios/{portfolio:PF1}"
    Then the response status is <status>

    Examples:
      | user  | status |
      | bo    | 200    |
      | sh    | 200    |
      | root  | 200    |
      | alice | 404    |
      | po    | 404    |

  Scenario: The business owner changes the key and the projects; projects left out are kept
    Given the portfolio "PF1" exists with business owner "alice" and projects "KAN,OPS"
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/portfolios/{portfolio:PF1}" with body
      """
      {"fkey": "PF2", "name": "Renamed", "projectIds": [{project:OPS}, {project:WEB}]}
      """
    Then the response status is 200
    And the response field "$.fkey" is "PF2"
    And the response field "$.name" is "Renamed"
    And the response field "$.projects" has 2 items
    And the project "KAN" is in no portfolio
    And the project "WEB" is in the portfolio "PF2"

  Scenario: Without a project list the update keeps the projects
    Given the portfolio "PF1" exists with business owner "alice" and projects "KAN"
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/portfolios/{portfolio:PF1}" with body
      """
      {"fkey": "PF1", "name": "Renamed"}
      """
    Then the response status is 200
    And the project "KAN" is in the portfolio "PF1"

  Scenario Outline: Only a business owner or an administrator changes or deletes a portfolio
    Given the portfolio "PF1" exists with business owner "bo" and projects ""
    And "sh" is a portfolio stakeholder of "PF1"
    And the client is logged in as "<user>"
    When the client calls <method> "/api/v1/portfolios/{portfolio:PF1}" with body
      """
      {"fkey": "PF1", "name": "Renamed"}
      """
    Then the response status is <status>

    Examples:
      | user  | method | status |
      | sh    | PUT    | 403    |
      | alice | PUT    | 404    |
      | root  | PUT    | 200    |
      | sh    | DELETE | 403    |
      | root  | DELETE | 204    |

  Scenario: Deleting a portfolio detaches its projects without deleting them
    Given the portfolio "PF1" exists with business owner "bo" and projects "KAN,OPS"
    And the client is logged in as "bo"
    When the client calls DELETE "/api/v1/portfolios/{portfolio:PF1}"
    Then the response status is 204
    And the project "KAN" is in no portfolio
    And the project "OPS" is in no portfolio
    And no portfolio member rows are left
    When the client is logged in as "alice"
    And the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response status is 200

  Scenario: Each user lists the portfolios they are a member of
    Given the portfolio "PF1" exists with business owner "bo" and projects ""
    And the portfolio "OPS2" exists with business owner "alice" and projects ""
    And "sh" is a portfolio stakeholder of "PF1"
    And "sh" is a portfolio stakeholder of "OPS2"
    And the client is logged in as "sh"
    When the client calls GET "/api/v1/portfolios"
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[0].fkey" is "OPS2"
    And the response field "$[0].role" is "STAKEHOLDER"
    When the client calls GET "/api/v1/portfolios?query=pf1"
    Then the response field "$" has 1 items
    And the response field "$[0].fkey" is "PF1"

  Scenario: Administrators list every portfolio, other users are refused
    Given the portfolio "PF1" exists with business owner "bo" and projects ""
    And the portfolio "OPS2" exists with business owner "alice" and projects ""
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/portfolios?query=ops&size=10"
    Then the response status is 200
    And the response field "$.total" is the number 1
    And the response field "$.items[0].fkey" is "OPS2"
    And the response field "$.items[0].role" is null
    When the client is logged in as "alice"
    And the client calls GET "/api/v1/admin/portfolios"
    Then the response status is 403

  Scenario Outline: Key availability
    Given the portfolio "PF1" exists with business owner "alice" and projects ""
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/portfolios/key-availability?key=<key><edited>"
    Then the response status is 200
    And the response field "$.valid" is <valid>
    And the response field "$.available" is <available>

    Examples:
      | key | edited                       | valid | available |
      | PF2 |                              | true  | true      |
      | PF1 |                              | true  | false     |
      | PF1 | &portfolioId={portfolio:PF1} | true  | true      |
      | pf2 |                              | false | false     |
