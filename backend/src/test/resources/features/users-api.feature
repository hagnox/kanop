Feature: User search API

  The directory lists the people the caller shares a team or a project with. Anyone else is found only
  by their exact username, so that they can be invited. Administrators search every account.

  Background:
    Given the user "alice" exists with first name "Alice" and last name "Martin"
    And the user "bob" exists with first name "Bob" and last name "Durand"
    And the user "carol" exists with first name "Carol" and last name "Durand"
    And the project "KAN" exists with owner "alice"
    And "bob" is TEAM_MEMBER of project "KAN"

  Scenario: A user finds the people of their projects only
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/users?query=dur"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].username" is "bob"
    And the response field "$[0].email" is absent

  Scenario: A team member finds the owner and the other members of the team
    Given the client is logged in as "bob"
    When the client calls GET "/api/v1/users?query=mart"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].username" is "alice"

  Scenario: A project role outside the team is enough to find the people of the project
    Given the user "paul" exists
    And "paul" is PRODUCT_OWNER of project "KAN"
    And the client is logged in as "paul"
    When the client calls GET "/api/v1/users?query=dur"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].username" is "bob"

  Scenario: The members of a team without projects find each other
    Given the user "dan" exists
    And the team "Ops" exists with owner "carol"
    And "dan" is TEAM_MEMBER of team "Ops"
    And the client is logged in as "dan"
    When the client calls GET "/api/v1/users?query=durand"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].username" is "carol"

  Scenario: A stranger is found by their exact username only, whatever the case
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/users?query=caro"
    Then the response status is 200
    And the response field "$" has 0 items
    When the client calls GET "/api/v1/users?query=Carol"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].username" is "carol"
    And the response field "$[0].email" is absent

  Scenario: The exact username comes first, before the people of the projects
    Given the user "durand" exists
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/users?query=durand"
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[0].username" is "durand"
    And the response field "$[1].username" is "bob"

  Scenario: Managing a team does not widen the search
    Given the team "Web" exists with owner "alice"
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/users?query=durand"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].username" is "bob"

  Scenario: Reading a public project does not list its members
    Given the project "KAN" is public
    And the client is logged in as "carol"
    When the client calls GET "/api/v1/users?query=mart"
    Then the response status is 200
    And the response field "$" has 0 items

  Scenario: An administrator finds every user
    Given the administrator "root" exists
    And the client is logged in as "root"
    When the client calls GET "/api/v1/users?query=dur"
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[0].username" is "bob"
    And the response field "$[1].username" is "carol"

  Scenario: A missing query is rejected
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/users"
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario: A one-character query is rejected
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/users?query=a"
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario: Disabled users are not listed, even by their exact username
    Given the user "bob" is disabled
    And the user "carol" is disabled
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/users?query=dur"
    Then the response status is 200
    And the response field "$" has 0 items
    When the client calls GET "/api/v1/users?query=carol"
    Then the response status is 200
    And the response field "$" has 0 items

  Scenario: Wildcard characters in the query are literal
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/users?query=%25%25"
    Then the response status is 200
    And the response field "$" has 0 items

  Scenario: An anonymous client cannot search users
    When the client calls GET "/api/v1/users?query=al"
    Then the response status is 401
