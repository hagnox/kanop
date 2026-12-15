@mcp @docs
Feature: MCP documentation attachment tools

  Background:
    Given the user "alice" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the doc page "Guide" exists in project "KAN"

  Scenario: The attachment tools are listed, only the deletion is destructive
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_doc_attachments   |
      | get_doc_attachment     |
      | add_doc_attachment     |
      | replace_doc_attachment |
      | delete_doc_attachment  |
    And the MCP tool "delete_doc_attachment" is marked destructive
    And the MCP tool "replace_doc_attachment" is not marked destructive
    And the MCP tool "add_doc_attachment" is not marked destructive
    And the MCP tool "add_doc_attachment" has the parameters "projectId,spaceId,pageId,kind,content,name"
    And the MCP tool "replace_doc_attachment" has the parameters "projectId,spaceId,attachmentId,content"

  Scenario: A team member attaches, reads, replaces and deletes an image
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "add_doc_attachment" with the file "a PNG of 100x80" and arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "kind": "IMAGE", "name": "shot.png", "content": "{file}"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.kind" is "IMAGE"
    And the MCP tool result field "$.contentType" is "image/png"
    And the MCP tool result field "$.pageId" is "{page:Guide}"
    When the client calls the MCP tool "list_doc_attachments" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items
    And the MCP tool result item 0 field "$.name" is "shot.png"
    When the client calls the MCP tool "get_doc_attachment" with arguments
      """
      {"projectId": {project:KAN}, "attachmentId": {attachment:shot.png}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.attachment.name" is "shot.png"
    And the MCP tool result field "$.content" is the stored content of the attachment "shot.png"
    When the client calls the MCP tool "replace_doc_attachment" with the file "a JPEG of 400x200" and arguments
      """
      {"projectId": {project:KAN}, "attachmentId": {attachment:shot.png}, "content": "{file}"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.contentType" is "image/jpeg"
    When the client calls the MCP tool "delete_doc_attachment" with arguments
      """
      {"projectId": {project:KAN}, "attachmentId": {attachment:shot.png}}
      """
    Then the MCP tool call succeeds
    And the doc page "Guide" has 0 attachments

  Scenario: A draw.io diagram is uploaded as base64 once draw.io is enabled
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "add_doc_attachment" with the file "a draw.io diagram" and arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "kind": "DRAWIO", "content": "{file}"}
      """
    Then the MCP tool call fails with "DOC_DRAWIO_DISABLED"
    Given draw.io is enabled on the running application
    And the app "doc-diagrams" is enabled in the project "KAN"
    When the client calls the MCP tool "add_doc_attachment" with the file "a draw.io diagram with scripts" and arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "kind": "DRAWIO", "content": "{file}"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "diagram.drawio.svg"
    And the MCP tool result field "$.contentType" is "image/svg+xml"
    And the stored attachment "diagram.drawio.svg" keeps the draw.io diagram source
    And the stored attachment "diagram.drawio.svg" does not contain "script"

  Scenario: The domain errors reach the client
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "add_doc_attachment" with the file "an SVG image" and arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "kind": "IMAGE", "content": "{file}"}
      """
    Then the MCP tool call fails with "DOC_ATTACHMENT_TYPE"
    When the client calls the MCP tool "add_doc_attachment" with the file "a damaged PNG" and arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "kind": "IMAGE", "content": "{file}"}
      """
    Then the MCP tool call fails with "DOC_ATTACHMENT_INVALID"
    When the client calls the MCP tool "add_doc_attachment" with the file "a file of 4 MB and 1 byte" and arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "kind": "IMAGE", "content": "{file}"}
      """
    Then the MCP tool call fails with "DOC_ATTACHMENT_TOO_LARGE"
    When the client calls the MCP tool "add_doc_attachment" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "kind": "IMAGE", "content": "not base64!"}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"
    When the client calls the MCP tool "get_doc_attachment" with arguments
      """
      {"projectId": {project:KAN}, "attachmentId": 999999}
      """
    Then the MCP tool call fails with "DOC_ATTACHMENT_NOT_FOUND"
    Given the doc page "Guide" holds 200 attachments
    When the client calls the MCP tool "add_doc_attachment" with the file "a PNG of 100x80" and arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "kind": "IMAGE", "content": "{file}"}
      """
    Then the MCP tool call fails with "DOC_QUOTA_EXCEEDED"

  Scenario: A stakeholder reads the attachments but cannot write them, an outsider sees nothing
    Given the image "shot.png" is attached to the doc page "Guide"
    And the client has an MCP token for the user "sh"
    When the client calls the MCP tool "get_doc_attachment" with arguments
      """
      {"projectId": {project:KAN}, "attachmentId": {attachment:shot.png}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "add_doc_attachment" with the file "a PNG of 100x80" and arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "kind": "IMAGE", "content": "{file}"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "delete_doc_attachment" with arguments
      """
      {"projectId": {project:KAN}, "attachmentId": {attachment:shot.png}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_doc_attachments" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"

  Scenario: An archived project refuses every write
    Given the image "shot.png" is attached to the doc page "Guide"
    And the project "KAN" is archived
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "list_doc_attachments" with arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "replace_doc_attachment" with the file "a PNG of 100x80" and arguments
      """
      {"projectId": {project:KAN}, "attachmentId": {attachment:shot.png}, "content": "{file}"}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: An unauthenticated call is rejected
    When the client calls the MCP tool "list_doc_attachments" with arguments
      """
      {"projectId": 1, "pageId": 1}
      """
    Then the response status is 401
