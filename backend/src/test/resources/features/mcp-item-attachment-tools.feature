@mcp
Feature: MCP work item attachment tools

  Background:
    Given the user "alice" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the story "Login" exists in project "KAN" created by "tm"
    And the task "Write form" exists in the story "Login" with state TODO and estimation 3

  Scenario: The attachment tools are listed, only the deletion is destructive
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_attachments  |
      | get_attachment    |
      | add_attachment    |
      | delete_attachment |
    And the MCP tool "delete_attachment" is marked destructive
    And the MCP tool "add_attachment" is not marked destructive
    And the MCP tool "add_attachment" has the parameters "projectId,targetType,targetId,content,name"
    And the MCP tool "list_attachments" has the parameters "projectId,targetType,targetId"

  Scenario: A team member lists, attaches, reads and deletes an attachment of a task
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "add_attachment" with the file "a PDF" and arguments
      """
      {"projectId": {project:KAN}, "targetType": "TASK", "targetId": {task:Write form}, "name": "spec.pdf", "content": "{file}"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "spec.pdf"
    And the MCP tool result field "$.contentType" is "application/pdf"
    And the MCP tool result field "$.targetType" is "TASK"
    When the client calls the MCP tool "list_attachments" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "TASK", "targetId": {task:Write form}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items
    And the MCP tool result item 0 field "$.name" is "spec.pdf"
    When the client calls the MCP tool "get_attachment" with arguments
      """
      {"projectId": {project:KAN}, "attachmentId": {itemAttachment:spec.pdf}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.attachment.name" is "spec.pdf"
    And the MCP tool result field "$.content" is the base64 of the fixture "a PDF"
    When the client calls the MCP tool "delete_attachment" with arguments
      """
      {"projectId": {project:KAN}, "attachmentId": {itemAttachment:spec.pdf}}
      """
    Then the MCP tool call succeeds
    And the task "Write form" has 0 attached files

  Scenario: Wrong or oversized content is refused
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "add_attachment" with the file "a file of 4 MB and 1 byte" and arguments
      """
      {"projectId": {project:KAN}, "targetType": "STORY", "targetId": {story:Login}, "content": "{file}"}
      """
    Then the MCP tool call fails with "ATTACHMENT_TOO_LARGE"
    When the client calls the MCP tool "add_attachment" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "STORY", "targetId": {story:Login}, "content": "not base64!"}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"
    When the client calls the MCP tool "list_attachments" with arguments
      """
      {"projectId": {project:KAN}, "targetId": {story:Login}}
      """
    Then the MCP tool call fails with "Tool (list_attachments) input validation failed"
    When the client calls the MCP tool "get_attachment" with arguments
      """
      {"projectId": {project:KAN}, "attachmentId": 999999}
      """
    Then the MCP tool call fails with "ATTACHMENT_NOT_FOUND"

  Scenario: A stakeholder reads the attachments but cannot write them, an outsider sees nothing
    Given the file "spec.pdf" is attached to the story "Login"
    And the client has an MCP token for the user "sh"
    When the client calls the MCP tool "get_attachment" with arguments
      """
      {"projectId": {project:KAN}, "attachmentId": {itemAttachment:spec.pdf}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "add_attachment" with the file "a PDF" and arguments
      """
      {"projectId": {project:KAN}, "targetType": "STORY", "targetId": {story:Login}, "content": "{file}"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "delete_attachment" with arguments
      """
      {"projectId": {project:KAN}, "attachmentId": {itemAttachment:spec.pdf}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_attachments" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "STORY", "targetId": {story:Login}}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"
