@mcp @docs @doc-spaces
Feature: MCP tools of the documentation spaces
  The space tools manage the spaces and their members; the page, history, attachment, reference and comment tools
  take spaceId instead of projectId for the pages of a space. A non-member gets DOC_SPACE_NOT_FOUND.

  Background:
    Given the user "rita" exists
    And the user "will" exists
    And the user "mona" exists
    And the user "out" exists
    And the administrator "root" exists
    And the documentation space "ARCH" exists
    And "rita" is READER of documentation space "ARCH"
    And "will" is WRITER of documentation space "ARCH"
    And "mona" is MANAGER of documentation space "ARCH"
    And the doc page "Overview" exists in documentation space "ARCH"

  Scenario: The space tools are listed, deleting a space and removing a member are destructive
    Given the client has an MCP token for the user "rita"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_doc_spaces         |
      | get_doc_space           |
      | create_doc_space        |
      | update_doc_space        |
      | delete_doc_space        |
      | list_doc_space_members  |
      | set_doc_space_member    |
      | remove_doc_space_member |
    And the MCP tool "delete_doc_space" is marked destructive
    And the MCP tool "remove_doc_space_member" is marked destructive
    And the MCP tool "set_doc_space_member" is not marked destructive
    And the MCP tool "list_doc_pages" has the parameters "projectId,spaceId"
    And the MCP tool "get_doc_page" has the parameters "projectId,spaceId,pageId"

  Scenario: list_doc_pages with a space gives its tree to a member and DOC_SPACE_NOT_FOUND to the others
    Given the client has an MCP token for the user "rita"
    When the client calls the MCP tool "list_doc_pages" with arguments
      """
      {"spaceId": {space:ARCH}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items
    And the MCP tool result field "$[0].reference" is "ARCH-D1"
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_doc_pages" with arguments
      """
      {"spaceId": {space:ARCH}}
      """
    Then the MCP tool call fails with "DOC_SPACE_NOT_FOUND"
    When the client calls the MCP tool "list_doc_spaces" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 0 items

  Scenario: A page call takes exactly one of projectId and spaceId
    Given the user "alice" exists
    And the project "KAN" exists with owner "alice"
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "list_doc_pages" with arguments
      """
      {"projectId": {project:KAN}, "spaceId": {space:ARCH}}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"
    When the client calls the MCP tool "list_doc_pages" with arguments
      """
      {}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario: A writer edits a space page, a reader reads its history and comments it
    Given the client has an MCP token for the user "will"
    When the client calls the MCP tool "update_doc_page" with arguments
      """
      {"spaceId": {space:ARCH}, "pageId": {page:Overview}, "baseVersion": 1, "body": "Intro\n\n## Setup\n\nInstall it."}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "replace_doc_page_fragment" with arguments
      """
      {"spaceId": {space:ARCH}, "pageId": {page:Overview}, "baseVersion": 2, "original": "Install it.", "replacement": "Install it twice."}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.version" is "3"
    Given the client has an MCP token for the user "rita"
    When the client calls the MCP tool "compare_doc_page_versions" with arguments
      """
      {"spaceId": {space:ARCH}, "pageId": {page:Overview}, "from": 2, "to": 3}
      """
    Then the MCP tool call succeeds
    And the MCP tool result text contains "+Install it twice."
    When the client calls the MCP tool "get_doc_page_section" with arguments
      """
      {"spaceId": {space:ARCH}, "pageId": {page:Overview}, "heading": "setup"}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "restore_doc_page_version" with arguments
      """
      {"spaceId": {space:ARCH}, "pageId": {page:Overview}, "number": 1, "baseVersion": 3}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "add_comment" with arguments
      """
      {"spaceId": {space:ARCH}, "targetType": "DOC_PAGE", "targetId": {page:Overview}, "body": "Clear now"}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "list_comments" with arguments
      """
      {"spaceId": {space:ARCH}, "targetType": "DOC_PAGE", "targetId": {page:Overview}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items
    And the MCP tool result field "$[0].body" is "Clear now"
    When the client calls the MCP tool "add_comment" with arguments
      """
      {"spaceId": {space:ARCH}, "targetType": "STORY", "targetId": {page:Overview}, "body": "Wrong"}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario: A writer attaches an image to a space page through MCP
    Given the client has an MCP token for the user "will"
    When the client calls the MCP tool "add_doc_attachment" with the file "a PNG of 100x80" and arguments
      """
      {"spaceId": {space:ARCH}, "pageId": {page:Overview}, "kind": "IMAGE", "name": "plan.png", "content": "{file}"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.kind" is "IMAGE"
    When the client calls the MCP tool "list_doc_attachments" with arguments
      """
      {"spaceId": {space:ARCH}, "pageId": {page:Overview}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items

  Scenario: A manager manages the members, an administrator creates and deletes a space
    Given the client has an MCP token for the user "mona"
    When the client calls the MCP tool "set_doc_space_member" with arguments
      """
      {"spaceId": {space:ARCH}, "userId": {user:out}, "role": "READER"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.role" is "READER"
    When the client calls the MCP tool "list_doc_space_members" with arguments
      """
      {"spaceId": {space:ARCH}}
      """
    Then the MCP tool result has 4 items
    When the client calls the MCP tool "remove_doc_space_member" with arguments
      """
      {"spaceId": {space:ARCH}, "userId": {user:mona}}
      """
    Then the MCP tool call fails with "DOC_SPACE_LAST_MANAGER"
    When the client calls the MCP tool "update_doc_space" with arguments
      """
      {"spaceId": {space:ARCH}, "name": "Architecture"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "Architecture"
    When the client calls the MCP tool "create_doc_space" with arguments
      """
      {"key": "HR", "name": "People"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "rita"
    When the client calls the MCP tool "set_doc_space_member" with arguments
      """
      {"spaceId": {space:ARCH}, "userId": {user:out}, "role": "WRITER"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "root"
    When the client calls the MCP tool "create_doc_space" with arguments
      """
      {"key": "HR", "name": "People"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.key" is "HR"
    And the MCP tool result field "$.role" is "MANAGER"
    When the client calls the MCP tool "delete_doc_space" with arguments
      """
      {"spaceId": {space:ARCH}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "list_doc_spaces" with arguments
      """
      {}
      """
    Then the MCP tool result has 1 items
    And the MCP tool result field "$[0].key" is "HR"
