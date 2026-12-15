@mcp @docs
Feature: MCP documentation page history tools

  Background:
    Given the user "alice" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the doc page "Guide" exists in project "KAN"

  Scenario: The history tools are listed, none is destructive
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_doc_page_versions    |
      | get_doc_page_version      |
      | compare_doc_page_versions |
      | restore_doc_page_version  |
    And the MCP tool "restore_doc_page_version" is not marked destructive
    And the MCP tool "get_doc_page_version" has the parameters "projectId,spaceId,pageId,number"
    And the MCP tool "compare_doc_page_versions" has the parameters "projectId,spaceId,pageId,from,to"
    And the MCP tool "restore_doc_page_version" has the parameters "projectId,spaceId,pageId,number,baseVersion"

  Scenario: A team member reads, compares and restores versions
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "update_doc_page" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "baseVersion": 1, "title": "Handbook", "body": "Body of Guide\nA new line"}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "list_doc_page_versions" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Handbook}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 2 items
    And the MCP tool result item 0 field "$.number" is "2"
    And the MCP tool result item 1 field "$.title" is "Guide"
    When the client calls the MCP tool "get_doc_page_version" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Handbook}, "number": 1}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.body" is "Body of Guide"
    When the client calls the MCP tool "compare_doc_page_versions" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Handbook}, "from": 1, "to": 2}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.titleChanged" is "true"
    And the MCP tool result field "$.fromTitle" is "Guide"
    And the MCP tool result field "$.toTitle" is "Handbook"
    And the MCP tool result text contains "--- KAN-D1 version 1\n+++ KAN-D1 version 2\n Body of Guide\n+A new line\n"
    When the client calls the MCP tool "restore_doc_page_version" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Handbook}, "number": 1, "baseVersion": 2}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.title" is "Guide"
    And the MCP tool result field "$.version" is "3"
    And the doc page "Guide" has 3 versions

  Scenario: A diff of two large versions stops at 5000 lines and counts the lines left out
    Given the client is logged in as "tm"
    And the client saves the doc page "Guide" at version 1 with 30000 lines starting with "old"
    And the client saves the doc page "Guide" at version 2 with 30000 lines starting with "new"
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "compare_doc_page_versions" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "from": 2, "to": 3}
      """
    Then the MCP tool call succeeds
    And the MCP tool result text contains "--- KAN-D1 version 2\n+++ KAN-D1 version 3\n-old 1\n-old 2\n"
    And the MCP tool result text contains "\n-old 5000\n@@ 55000 more lines not shown @@\n"

  Scenario: The domain errors reach the client
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "get_doc_page_version" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "number": 5}
      """
    Then the MCP tool call fails with "DOC_PAGE_NOT_FOUND"
    And the MCP tool result text contains "Version 5 of the page does not exist"
    When the client calls the MCP tool "compare_doc_page_versions" with arguments
      """
      {"projectId": {project:KAN}, "pageId": 999999, "from": 1, "to": 1}
      """
    Then the MCP tool call fails with "DOC_PAGE_NOT_FOUND"
    When the client calls the MCP tool "update_doc_page" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "baseVersion": 1, "body": "Second"}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "restore_doc_page_version" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "number": 1, "baseVersion": 1}
      """
    Then the MCP tool call fails with "DOC_PAGE_CONFLICT"
    And the MCP tool result text contains "the current version is 2"

  Scenario: A stakeholder reads the history but cannot restore, an outsider sees nothing
    Given the client has an MCP token for the user "sh"
    When the client calls the MCP tool "list_doc_page_versions" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "restore_doc_page_version" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "number": 1, "baseVersion": 1}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "compare_doc_page_versions" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "from": 1, "to": 1}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"

  Scenario: An archived project refuses restores
    Given the project "KAN" is archived
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "get_doc_page_version" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "number": 1}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "restore_doc_page_version" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "number": 1, "baseVersion": 1}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: An unauthenticated call is rejected
    When the client calls the MCP tool "list_doc_page_versions" with arguments
      """
      {"projectId": 1, "pageId": 1}
      """
    Then the response status is 401
