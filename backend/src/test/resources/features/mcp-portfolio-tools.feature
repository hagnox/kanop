@mcp @portfolios
Feature: MCP portfolio tools

  Background:
    Given the user "alice" exists
    And the user "tm" exists
    And the user "sh" exists
    And the administrator "root" exists
    And the project "KAN" exists with owner "alice"
    And the project "OPS" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KAN"

  Scenario: The portfolio tools are listed and deleting a portfolio is destructive
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_my_portfolios          |
      | list_portfolios             |
      | get_portfolio               |
      | get_portfolio_alignment     |
      | get_portfolio_progress      |
      | check_portfolio_key         |
      | create_portfolio            |
      | update_portfolio            |
      | delete_portfolio            |
      | list_portfolio_members      |
      | set_portfolio_member        |
      | remove_portfolio_member     |
      | list_portfolio_invitations  |
      | create_portfolio_invitation |
      | delete_portfolio_invitation |
    And the MCP tool "delete_portfolio" is marked destructive
    And the MCP tool "remove_portfolio_member" is marked destructive
    And the MCP tool "delete_portfolio_invitation" is marked destructive

  Scenario: A Product Owner creates a portfolio, changes it and deletes it
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "check_portfolio_key" with arguments
      """
      {"key": "PF1"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.available" is "true"
    When the client calls the MCP tool "create_portfolio" with arguments
      """
      {"key": "PF1", "name": "Platform", "projectIds": [{project:KAN}]}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.role" is "BUSINESS_OWNER"
    And the project "KAN" is in the portfolio "PF1"
    When the client calls the MCP tool "update_portfolio" with arguments
      """
      {"portfolioId": {portfolio:PF1}, "name": "Renamed", "framework": "SAFE"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "Renamed"
    And the MCP tool result field "$.fkey" is "PF1"
    And the MCP tool result field "$.framework" is "SAFE"
    And the project "KAN" is in the portfolio "PF1"
    When the client calls the MCP tool "update_portfolio" with arguments
      """
      {"portfolioId": {portfolio:PF1}, "projectIds": [{project:OPS}]}
      """
    Then the MCP tool call succeeds
    And the project "KAN" is in no portfolio
    And the project "OPS" is in the portfolio "PF1"
    When the client calls the MCP tool "list_my_portfolios" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$[0].fkey" is "PF1"
    When the client calls the MCP tool "delete_portfolio" with arguments
      """
      {"portfolioId": {portfolio:PF1}}
      """
    Then the MCP tool call succeeds
    And the project "OPS" is in no portfolio

  Scenario: A team member cannot add the project, a stakeholder cannot change the portfolio
    Given the portfolio "PF1" exists with business owner "alice" and projects ""
    And "sh" is a portfolio stakeholder of "PF1"
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "create_portfolio" with arguments
      """
      {"key": "PF2", "name": "Mine", "projectIds": [{project:KAN}]}
      """
    Then the MCP tool call fails with "PORTFOLIO_PROJECT_NOT_PRODUCT_OWNER"
    Given the client has an MCP token for the user "sh"
    When the client calls the MCP tool "get_portfolio" with arguments
      """
      {"portfolioId": {portfolio:PF1}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.role" is "STAKEHOLDER"
    When the client calls the MCP tool "delete_portfolio" with arguments
      """
      {"portfolioId": {portfolio:PF1}}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: Only administrators list every portfolio
    Given the portfolio "PF1" exists with business owner "alice" and projects ""
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "list_portfolios" with arguments
      """
      {}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "root"
    When the client calls the MCP tool "list_portfolios" with arguments
      """
      {"query": "pf"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.total" is "1"

  Scenario: The business owner manages members and invitations, the last business owner stays
    Given the portfolio "PF1" exists with business owner "alice" and projects "KAN"
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "set_portfolio_member" with arguments
      """
      {"portfolioId": {portfolio:PF1}, "userId": {user:sh}, "role": "STAKEHOLDER"}
      """
    Then the MCP tool call succeeds
    And "sh" holds the portfolio role STAKEHOLDER in "PF1"
    When the client calls the MCP tool "list_portfolio_members" with arguments
      """
      {"portfolioId": {portfolio:PF1}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$[1].user.username" is "sh"
    When the client calls the MCP tool "remove_portfolio_member" with arguments
      """
      {"portfolioId": {portfolio:PF1}, "userId": {user:alice}}
      """
    Then the MCP tool call fails with "PORTFOLIO_LAST_BUSINESS_OWNER"
    When the client calls the MCP tool "create_portfolio_invitation" with arguments
      """
      {"portfolioId": {portfolio:PF1}, "email": "guest@example.org", "role": "BUSINESS_OWNER"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.invitation.role" is "BUSINESS_OWNER"
    When the client calls the MCP tool "list_portfolio_invitations" with arguments
      """
      {"portfolioId": {portfolio:PF1}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$[0].email" is "guest@example.org"
    When the client calls the MCP tool "delete_portfolio_invitation" with arguments
      """
      {"portfolioId": {portfolio:PF1}, "invitationId": {invitation:guest@example.org}}
      """
    Then the MCP tool call succeeds
    And 0 invitations of "guest@example.org" are pending
    When the client calls the MCP tool "remove_portfolio_member" with arguments
      """
      {"portfolioId": {portfolio:PF1}, "userId": {user:sh}}
      """
    Then the MCP tool call succeeds
    And "sh" holds no portfolio role in "PF1"
