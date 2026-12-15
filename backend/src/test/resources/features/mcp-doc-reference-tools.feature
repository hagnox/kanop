@mcp @docs
Feature: MCP documentation reference tools

  Background:
    Given the user "alice" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the user "bob" exists
    And the project "KAN" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the project "SEC" exists with owner "bob"
    And the story "Secret" exists in project "SEC" created by "bob"
    And the story "Login" exists in project "KAN" created by "alice"
    And the task "Write tests" exists in the story "Login" with state TODO and estimation 2
    And the feature "Auth" exists in project "KAN"
    And the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "tm" with the body "KAN-1, KAN-T1, `KAN-F1` and SEC-1"

  Scenario: The reference tools are listed, read only
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | resolve_doc_references |
      | list_item_doc_pages    |
    And the MCP tool "resolve_doc_references" is not marked destructive
    And the MCP tool "resolve_doc_references" has the parameters "projectId,spaceId,references"
    And the MCP tool "list_item_doc_pages" has the parameters "projectId,targetType,targetId"

  Scenario: A stakeholder resolves references and lists the pages citing an item
    Given the client has an MCP token for the user "sh"
    When the client calls the MCP tool "resolve_doc_references" with arguments
      """
      {"projectId": {project:KAN}, "references": ["KAN-T1", "KAN-F1", "SEC-1", "KAN-9", "KAN-D1"]}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 3 items
    And the MCP tool result item 0 field "$.name" is "Write tests"
    And the MCP tool result item 1 field "$.type" is "FEATURE"
    And the MCP tool result item 2 field "$.name" is "Guide"
    When the client calls the MCP tool "list_item_doc_pages" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "TASK", "targetId": {task:Write tests}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items
    And the MCP tool result item 0 field "$.reference" is "KAN-D1"
    And the MCP tool result item 0 field "$.projectKey" is "KAN"
    When the client calls the MCP tool "list_item_doc_pages" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "FEATURE", "targetId": {feature:Auth}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 0 items

  Scenario: The domain errors reach the client
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "list_item_doc_pages" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "STORY", "targetId": {story:Secret}}
      """
    Then the MCP tool call fails with "STORY_NOT_FOUND"
    When the client calls the MCP tool "list_item_doc_pages" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "FEATURE", "targetId": 999999}
      """
    Then the MCP tool call fails with "FEATURE_NOT_FOUND"

  Scenario: An outsider learns nothing about the project
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "resolve_doc_references" with arguments
      """
      {"projectId": {project:KAN}, "references": ["KAN-1"]}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"
    When the client calls the MCP tool "list_item_doc_pages" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "STORY", "targetId": {story:Login}}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"

  Scenario: An archived project is still read
    Given the project "KAN" is archived
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "list_item_doc_pages" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "STORY", "targetId": {story:Login}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items

  Scenario: An unauthenticated call is rejected
    When the client calls the MCP tool "resolve_doc_references" with arguments
      """
      {"projectId": 1, "references": ["KAN-1"]}
      """
    Then the response status is 401
