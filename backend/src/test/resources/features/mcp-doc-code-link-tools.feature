@mcp @docs @scm
Feature: MCP tools of the documentation pages linked to code

  Background:
    Given the user "alice" exists
    And the user "tm" exists
    And the user "sh" exists
    And the project "KAN" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the doc page "Auth" exists in project "KAN"
    And the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-github-secret-0001"
    And the repository "octo-org/backend" is linked to the connection "GitHub" with default branch "main"
    And the app "doc-code-links" is enabled in the project "KAN"

  Scenario: The tools are listed, only removing a link is destructive
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | get_doc_page_code_link    |
      | set_doc_page_code_link    |
      | delete_doc_page_code_link |
      | mark_doc_page_reviewed    |
      | list_doc_page_reviews     |
    And the MCP tool "delete_doc_page_code_link" is marked destructive
    And the MCP tool "set_doc_page_code_link" is not marked destructive
    And the MCP tool "mark_doc_page_reviewed" is not marked destructive
    And the MCP tool "set_doc_page_code_link" has the parameters "projectId,pageId,repositoryId,paths"
    And the MCP tool "list_doc_page_reviews" has the parameters "projectId"

  Scenario: A team member links a page, sees it to review after a merge and marks it reviewed
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "set_doc_page_code_link" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Auth}, "repositoryId": {repository:octo-org/backend}, "paths": ["src/auth/**"]}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.repositoryPath" is "octo-org/backend"
    And the MCP tool result field "$.toReview" is "false"
    Given the forge answers 200 to GET "/api/v3/repos/octo-org/backend/pulls/12/files?per_page=100&page=1" with
      """
      [{"filename": "src/auth/Login.java", "status": "modified"}]
      """
    When GitHub sends the merged pull request 12 into "main" to the connection "GitHub" as delivery "gh-pr-1"
    And the forge deliveries are processed
    And the client calls the MCP tool "list_doc_page_reviews" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items
    And the MCP tool result field "$[0].reference" is "KAN-D1"
    And the MCP tool result field "$[0].reviews[0].url" is "https://github.com/octo-org/backend/pull/12"
    When the client calls the MCP tool "get_doc_page_code_link" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Auth}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.toReview" is "true"
    When the client calls the MCP tool "mark_doc_page_reviewed" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Auth}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.toReview" is "false"
    When the client calls the MCP tool "delete_doc_page_code_link" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Auth}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "get_doc_page_code_link" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Auth}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.repositoryId" is "null"

  Scenario: A stakeholder reads but does not write, and a disabled app refuses new links
    Given the page "Auth" of project "KAN" is linked by "tm" to "octo-org/backend" and the paths "src"
    And the client has an MCP token for the user "sh"
    When the client calls the MCP tool "get_doc_page_code_link" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Auth}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "mark_doc_page_reviewed" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Auth}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the app "doc-code-links" is disabled in the project "KAN"
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "set_doc_page_code_link" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Auth}, "repositoryId": {repository:octo-org/backend}, "paths": ["docs"]}
      """
    Then the MCP tool call fails with "APP_DISABLED"
    When the client calls the MCP tool "set_doc_page_code_link" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Auth}, "repositoryId": {repository:octo-org/backend}, "paths": []}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario: An unauthenticated call is rejected
    When the client calls the MCP tool "list_doc_page_reviews" with arguments
      """
      {"projectId": 1}
      """
    Then the response status is 401
