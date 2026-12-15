@mcp @docs
Feature: MCP documentation page tools

  Background:
    Given the user "alice" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"

  Scenario: The page tools are listed, only the deletion is destructive
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_doc_pages  |
      | get_doc_page    |
      | create_doc_page |
      | update_doc_page |
      | move_doc_page   |
      | delete_doc_page |
    And the MCP tool "delete_doc_page" is marked destructive
    And the MCP tool "move_doc_page" is not marked destructive
    And the MCP tool "update_doc_page" is not marked destructive
    And the MCP tool "create_doc_page" has the parameters "projectId,spaceId,title,parentId,rank,body"
    And the MCP tool "update_doc_page" has the parameters "projectId,spaceId,pageId,baseVersion,title,body"
    And the MCP tool "move_doc_page" has the parameters "projectId,spaceId,pageId,rank,parentId"

  Scenario: A team member writes a tree of pages
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "create_doc_page" with arguments
      """
      {"projectId": {project:KAN}, "title": "Guide", "body": "# Guide"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.reference" is "KAN-D1"
    And the MCP tool result field "$.version" is "1"
    When the client calls the MCP tool "create_doc_page" with arguments
      """
      {"projectId": {project:KAN}, "title": "Install", "parentId": {page:Guide}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.parentId" is "{page:Guide}"
    When the client calls the MCP tool "update_doc_page" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "baseVersion": 1, "body": "```mermaid\ngraph TD; A-->B\n```"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.title" is "Guide"
    And the MCP tool result field "$.version" is "2"
    When the client calls the MCP tool "get_doc_page" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result text contains "graph TD; A-->B"
    When the client calls the MCP tool "move_doc_page" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Install}, "rank": 1}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.parentId" is "null"
    And the MCP tool result field "$.rank" is "1"
    When the client calls the MCP tool "list_doc_pages" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 2 items
    And the MCP tool result item 0 field "$.title" is "Install"
    When the client calls the MCP tool "delete_doc_page" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}}
      """
    Then the MCP tool call succeeds
    And the project "KAN" has 1 doc pages

  Scenario: The domain errors reach the client
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Install" exists under "Guide" in project "KAN"
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "update_doc_page" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "baseVersion": 1, "body": "First"}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "update_doc_page" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "baseVersion": 1, "body": "Second"}
      """
    Then the MCP tool call fails with "DOC_PAGE_CONFLICT"
    And the MCP tool result text contains "the current version is 2"
    When the client calls the MCP tool "move_doc_page" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "parentId": {page:Install}, "rank": 1}
      """
    Then the MCP tool call fails with "DOC_PAGE_CYCLE"
    When the client calls the MCP tool "get_doc_page" with arguments
      """
      {"projectId": {project:KAN}, "pageId": 999999}
      """
    Then the MCP tool call fails with "DOC_PAGE_NOT_FOUND"
    When the client calls the MCP tool "create_doc_page" with arguments
      """
      {"projectId": {project:KAN}, "title": ""}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario: A stakeholder reads the pages but cannot write them, an outsider sees nothing
    Given the doc page "Guide" exists in project "KAN"
    And the client has an MCP token for the user "sh"
    When the client calls the MCP tool "get_doc_page" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "update_doc_page" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "baseVersion": 1, "body": "Edited"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "delete_doc_page" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_doc_pages" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"

  Scenario: An archived project refuses every write
    Given the doc page "Guide" exists in project "KAN"
    And the project "KAN" is archived
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "list_doc_pages" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "create_doc_page" with arguments
      """
      {"projectId": {project:KAN}, "title": "New"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "move_doc_page" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "rank": 1}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: An unauthenticated call is rejected
    When the client calls the MCP tool "list_doc_pages" with arguments
      """
      {"projectId": 1}
      """
    Then the response status is 401

  Scenario: A section is read by its heading and replaced as a fragment
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      # Guide
      ## Architecture
      ```mermaid
      graph TD; A-->B
      ```
      ## Setup
      Run it
      """
    And the client has an MCP token for the user "tm"
    When the client calls the MCP method "tools/list"
    Then the MCP tool "get_doc_page_section" has the parameters "projectId,spaceId,pageId,heading"
    And the MCP tool "replace_doc_page_fragment" has the parameters "projectId,spaceId,pageId,baseVersion,original,replacement"
    And the MCP tool "replace_doc_page_fragment" is not marked destructive
    When the client calls the MCP tool "get_doc_page_section" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "heading": "architecture"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.version" is "2"
    And the MCP tool result field "$.level" is "2"
    And the MCP tool result field "$.anchor" is "architecture"
    And the MCP tool result text contains "graph TD; A-->B"
    When the client calls the MCP tool "replace_doc_page_fragment" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "baseVersion": 2, "original": "graph TD; A-->B", "replacement": "graph TD; A-->C"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.version" is "3"
    And the MCP tool result text contains "graph TD; A-->C"
    And the MCP tool result text contains "Run it"
    When the client calls the MCP tool "replace_doc_page_fragment" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "baseVersion": 2, "original": "graph TD; A-->B", "replacement": "graph TD; A-->D"}
      """
    Then the MCP tool call fails with "DOC_PAGE_CONFLICT"
    And the MCP tool result text contains "the current version is 3"
    When the client calls the MCP tool "get_doc_page_section" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "heading": "Deploy"}
      """
    Then the MCP tool call fails with "DOC_PAGE_NOT_FOUND"

  Scenario: The intro before the first heading is read by the anchor intro
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      What this guide covers
      # Intro
      A heading named Intro
      """
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "get_doc_page_section" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "heading": "intro"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.level" is "0"
    And the MCP tool result field "$.anchor" is "intro"
    And the MCP tool result text contains "What this guide covers"
    When the client calls the MCP tool "get_doc_page_section" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "heading": "kn-md-intro"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.level" is "1"
    And the MCP tool result text contains "A heading named Intro"
    When the client calls the MCP tool "get_doc_page_section" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "heading": "Intro"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.level" is "1"
    And the MCP tool result field "$.anchor" is "intro"

  Scenario: A section is added after another one, and a stakeholder cannot add one
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      # Guide
      ## Setup
      Run it
      ## Usage
      Use it
      """
    And the client has an MCP token for the user "tm"
    When the client calls the MCP method "tools/list"
    Then the MCP tool "add_doc_page_section" has the parameters "projectId,spaceId,pageId,baseVersion,heading,level,text,after"
    And the MCP tool "add_doc_page_section" is not marked destructive
    When the client calls the MCP tool "add_doc_page_section" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "baseVersion": 2, "after": "## Setup\nRun it\n", "heading": "Upgrade", "level": 2, "text": "Replace the jar"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.version" is "3"
    And the MCP tool result text contains "## Upgrade"
    And the MCP tool result text contains "Replace the jar"
    When the client calls the MCP tool "add_doc_page_section" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "baseVersion": 3, "heading": "Annex", "level": 1}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.version" is "4"
    And the MCP tool result text contains "# Annex"
    When the client calls the MCP tool "add_doc_page_section" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "baseVersion": 2, "after": "## Usage\nUse it", "heading": "Late", "level": 2}
      """
    Then the MCP tool call fails with "DOC_PAGE_CONFLICT"
    And the MCP tool result text contains "the current version is 4"
    Given the client has an MCP token for the user "sh"
    When the client calls the MCP tool "add_doc_page_section" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "baseVersion": 4, "heading": "Mine", "level": 2}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: The outline of a page lists its sections, for a stakeholder too but not an outsider
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      # Guide
      ## Architecture
      Boxes
      ## Setup
      Run it
      """
    And the client has an MCP token for the user "sh"
    When the client calls the MCP method "tools/list"
    Then the MCP tool "get_doc_page_outline" has the parameters "projectId,spaceId,pageId"
    And the MCP tool "get_doc_page_outline" is not marked destructive
    When the client calls the MCP tool "get_doc_page_outline" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 3 items
    And the MCP tool result field "$[0].anchor" is "guide"
    And the MCP tool result field "$[1].anchor" is "architecture"
    And the MCP tool result field "$[1].level" is "2"
    And the MCP tool result field "$[2].heading" is "Setup"
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "get_doc_page_outline" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"

  Scenario: A stakeholder reads a section but cannot replace a fragment
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      # Guide
      Text
      """
    And the client has an MCP token for the user "sh"
    When the client calls the MCP tool "get_doc_page_section" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "heading": "Guide"}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "replace_doc_page_fragment" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "baseVersion": 2, "original": "Text", "replacement": "Mine"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
