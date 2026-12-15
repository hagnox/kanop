@portfolios
Feature: Portfolio members, invitations and rights on the projects of a portfolio

  Background:
    Given the user "alice" exists
    And the user "bo" exists
    And the user "bo2" exists
    And the user "sh" exists
    And the user "out" exists
    And the administrator "root" exists
    And the project "KAN" exists with owner "alice"
    And the project "KAN" is private
    And the project "OPS" exists with owner "alice"
    And the project "OPS" is private
    And the portfolio "PF1" exists with business owner "bo" and projects "KAN"
    And "sh" is a portfolio stakeholder of "PF1"

  Scenario Outline: Members and administrators see the members, others do not find the portfolio
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/portfolios/{portfolio:PF1}/members"
    Then the response status is <status>

    Examples:
      | user | status |
      | bo   | 200    |
      | sh   | 200    |
      | root | 200    |
      | out  | 404    |

  Scenario: The business owner adds a member and changes their role, one role per user
    Given the client is logged in as "bo"
    When the client calls PUT "/api/v1/portfolios/{portfolio:PF1}/members/{user:out}" with body
      """
      {"role": "STAKEHOLDER"}
      """
    Then the response status is 200
    And the response field "$" has 3 items
    And "out" holds the portfolio role STAKEHOLDER in "PF1"
    When the client calls PUT "/api/v1/portfolios/{portfolio:PF1}/members/{user:out}" with body
      """
      {"role": "BUSINESS_OWNER"}
      """
    Then the response status is 200
    And the response field "$" has 3 items
    And "out" holds the portfolio role BUSINESS_OWNER in "PF1"
    When the client calls GET "/api/v1/portfolios/{portfolio:PF1}/members"
    Then the response field "$[0].role" is "BUSINESS_OWNER"
    And the response field "$[2].role" is "STAKEHOLDER"
    And the response field "$[2].user.username" is "sh"

  Scenario Outline: Only a business owner or an administrator manages the members
    Given the client is logged in as "<user>"
    When the client calls PUT "/api/v1/portfolios/{portfolio:PF1}/members/{user:out}" with body
      """
      {"role": "STAKEHOLDER"}
      """
    Then the response status is <set>
    When the client calls DELETE "/api/v1/portfolios/{portfolio:PF1}/members/{user:sh}"
    Then the response status is <remove>

    Examples:
      | user | set | remove |
      | root | 200 | 204    |
      | out  | 404 | 404    |

  Scenario: A stakeholder may leave but not remove someone else
    Given the client is logged in as "sh"
    When the client calls PUT "/api/v1/portfolios/{portfolio:PF1}/members/{user:out}" with body
      """
      {"role": "STAKEHOLDER"}
      """
    Then the response status is 403
    When the client calls DELETE "/api/v1/portfolios/{portfolio:PF1}/members/{user:bo}"
    Then the response status is 403
    When the client calls DELETE "/api/v1/portfolios/{portfolio:PF1}/members/{user:sh}"
    Then the response status is 204
    And "sh" holds no portfolio role in "PF1"

  Scenario: The last business owner can neither leave nor become a stakeholder
    Given the client is logged in as "bo"
    When the client calls DELETE "/api/v1/portfolios/{portfolio:PF1}/members/{user:bo}"
    Then the response status is 409
    And the response field "$.code" is "PORTFOLIO_LAST_BUSINESS_OWNER"
    When the client calls PUT "/api/v1/portfolios/{portfolio:PF1}/members/{user:bo}" with body
      """
      {"role": "STAKEHOLDER"}
      """
    Then the response status is 409
    And the response field "$.code" is "PORTFOLIO_LAST_BUSINESS_OWNER"
    And "bo" holds the portfolio role BUSINESS_OWNER in "PF1"
    When the client calls PUT "/api/v1/portfolios/{portfolio:PF1}/members/{user:bo2}" with body
      """
      {"role": "BUSINESS_OWNER"}
      """
    Then the response status is 200
    When the client calls DELETE "/api/v1/portfolios/{portfolio:PF1}/members/{user:bo}"
    Then the response status is 204
    And "bo" holds no portfolio role in "PF1"

  Scenario: Only an active account becomes a member
    Given the user "out" is disabled
    And the client is logged in as "bo"
    When the client calls PUT "/api/v1/portfolios/{portfolio:PF1}/members/{user:out}" with body
      """
      {"role": "STAKEHOLDER"}
      """
    Then the response status is 409
    And the response field "$.code" is "ACCOUNT_NOT_ACTIVE"
    When the client calls PUT "/api/v1/portfolios/{portfolio:PF1}/members/999999" with body
      """
      {"role": "STAKEHOLDER"}
      """
    Then the response status is 404
    And the response field "$.code" is "USER_NOT_FOUND"
    When the client calls DELETE "/api/v1/portfolios/{portfolio:PF1}/members/{user:out}"
    Then the response status is 404
    And the response field "$.code" is "MEMBER_NOT_FOUND"

  Scenario: A portfolio stakeholder reads the private projects of the portfolio but cannot change them
    Given the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response status is 200
    And the response field "$.myRoles" has 1 items
    And the response field "$.myRoles[0]" is "STAKEHOLDER"
    When the client calls GET "/api/v1/projects"
    Then the response field "$" has 1 items
    And the response field "$[0].pkey" is "KAN"
    When the client calls POST "/api/v1/projects/{project:KAN}/features" with body
      """
      {"name": "Search", "type": "FUNCTIONAL"}
      """
    Then the response status is 403
    When the client calls GET "/api/v1/projects/{project:OPS}"
    Then the response status is 404

  Scenario: A business owner acts as Product Owner of the projects of the portfolio
    Given the client is logged in as "bo"
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response status is 200
    And the response field "$.myRoles[0]" is "PRODUCT_OWNER"
    When the client calls POST "/api/v1/projects/{project:KAN}/features" with body
      """
      {"name": "Search", "type": "FUNCTIONAL"}
      """
    Then the response status is 201
    When the client calls PUT "/api/v1/portfolios/{portfolio:PF1}" with body
      """
      {"fkey": "PF1", "name": "Platform", "projectIds": []}
      """
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response status is 404

  Scenario Outline: Only a business owner or an administrator sees and sends the invitations of a portfolio
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/portfolios/{portfolio:PF1}/invitations"
    Then the response status is <list>
    When the client calls POST "/api/v1/portfolios/{portfolio:PF1}/invitations" with body
      """
      {"email": "guest@example.org", "role": "STAKEHOLDER"}
      """
    Then the response status is <invite>

    Examples:
      | user | list | invite |
      | bo   | 200  | 201    |
      | root | 200  | 201    |
      | sh   | 403  | 403    |
      | out  | 404  | 404    |

  Scenario: An invited address gets one role, the last one sent, when it registers
    Given the client is logged in as "bo"
    When the client calls POST "/api/v1/portfolios/{portfolio:PF1}/invitations" with body
      """
      {"email": "guest@example.org", "role": "STAKEHOLDER"}
      """
    Then the response status is 201
    And the response field "$.invitation.role" is "STAKEHOLDER"
    And the response field "$.invitation.portfolioId" is the id "{portfolio:PF1}"
    And the email to the address "guest@example.org" has the subject "[Kanop] You are invited to join a portfolio"
    When the client calls POST "/api/v1/portfolios/{portfolio:PF1}/invitations" with body
      """
      {"email": "guest@example.org", "role": "BUSINESS_OWNER"}
      """
    Then the response status is 201
    And 1 invitation of "guest@example.org" is pending
    When the client calls GET "/api/v1/portfolios/{portfolio:PF1}/invitations"
    Then the response field "$" has 1 items
    And the response field "$[0].role" is "BUSINESS_OWNER"
    And the client keeps the invitation link mailed to "guest@example.org"
    Given the client drops its credentials
    When the client looks up the kept invitation link
    Then the response status is 200
    And the response field "$.targetType" is "PORTFOLIO"
    And the response field "$.targetName" is "Portfolio PF1"
    And the response field "$.role" is "BUSINESS_OWNER"
    When the client registers "guest" with the address "guest@example.org" and the kept invitation link
    Then the response status is 202
    And "guest" holds the portfolio role BUSINESS_OWNER in "PF1"
    And 0 invitations of "guest@example.org" are pending

  Scenario: A member invited again keeps their role and the invitation is used up
    Given the client is logged in as "bo"
    And the client calls POST "/api/v1/portfolios/{portfolio:PF1}/invitations" with body
      """
      {"email": "sh@example.org", "role": "BUSINESS_OWNER"}
      """
    And the client drops its credentials
    When the client logs in as "sh" with password "correct-horse-battery"
    Then the response status is 200
    And "sh" holds the portfolio role STAKEHOLDER in "PF1"
    And 0 invitations of "sh@example.org" are pending

  Scenario: A revoked invitation gives no access, deleting the portfolio removes the others
    Given the client is logged in as "bo"
    And the client calls POST "/api/v1/portfolios/{portfolio:PF1}/invitations" with body
      """
      {"email": "guest@example.org", "role": "STAKEHOLDER"}
      """
    And the client keeps the invitation link mailed to "guest@example.org"
    When the client calls DELETE "/api/v1/portfolios/{portfolio:PF1}/invitations/{invitation:guest@example.org}"
    Then the response status is 204
    And 0 invitations of "guest@example.org" are pending
    When the client calls DELETE "/api/v1/portfolios/{portfolio:PF1}/invitations/999999"
    Then the response status is 404
    And the response field "$.code" is "INVITATION_NOT_FOUND"
    When the client calls POST "/api/v1/portfolios/{portfolio:PF1}/invitations" with body
      """
      {"email": "other@example.org", "role": "STAKEHOLDER"}
      """
    And the client calls DELETE "/api/v1/portfolios/{portfolio:PF1}"
    Then the response status is 204
    And 0 invitations of "other@example.org" are pending
