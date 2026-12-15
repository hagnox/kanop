@apps @docs
Feature: Diagrams app (draw.io editor of the documentation pages)

  Creating and editing draw.io diagrams is the doc-diagrams app. The rest of the documentation space works
  without it. While the app is disabled in a project diagram writes are refused; the stored diagrams are kept and
  still read.

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "tm" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And the doc page "Guide" exists in project "KAN"
    And draw.io is enabled on the running application

  Scenario: The app is in the catalogue, off until a project enables it
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/apps/doc-diagrams"
    Then the response status is 200
    And the response field "$.name" is "draw.io diagrams"
    And the response field "$.docsPath" is "user-guide/apps/"
    And the response field "$.enabled" is false

  Scenario: With the app enabled, diagrams are created and edited
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/apps/doc-diagrams/enable"
    Then the response status is 200
    And the app "doc-diagrams" is active in the project "KAN"
    Given the client is logged in as "tm"
    When the client attaches "a draw.io diagram" as DRAWIO named "flow.drawio.svg" to the doc page "Guide"
    Then the response status is 201
    And the response field "$.kind" is "DRAWIO"
    When the client replaces the attachment "flow.drawio.svg" with "a draw.io diagram"
    Then the response status is 200
    And the response field "$.name" is "flow.drawio.svg"

  Scenario: With the app disabled, diagram writes are refused
    Given the app "doc-diagrams" is not active in the project "KAN"
    And the diagram "flow.drawio.svg" is attached to the doc page "Guide"
    And the client is logged in as "tm"
    When the client attaches "a draw.io diagram" as DRAWIO named "new.drawio.svg" to the doc page "Guide"
    Then the response status is 409
    And the response field "$.code" is "APP_DISABLED"
    When the client replaces the attachment "flow.drawio.svg" with "a draw.io diagram"
    Then the response status is 409
    And the response field "$.code" is "APP_DISABLED"
    And the doc page "Guide" has 1 attachment
    When the client attaches "a PNG of 100x80" as IMAGE named "shot.png" to the doc page "Guide"
    Then the response status is 201

  Scenario: The MCP tools refuse diagram writes while the app is off
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "add_doc_attachment" with the file "a draw.io diagram" and arguments
      """
      {"projectId": {project:KAN}, "pageId": {page:Guide}, "kind": "DRAWIO", "content": "{file}"}
      """
    Then the MCP tool call fails with "APP_DISABLED"

  Scenario: Existing diagrams are kept and still shown while the app is disabled
    Given the app "doc-diagrams" is enabled in the project "KAN"
    And the client is logged in as "tm"
    When the client attaches "a draw.io diagram" as DRAWIO named "flow.drawio.svg" to the doc page "Guide"
    Then the response status is 201
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/apps/doc-diagrams/disable"
    Then the response status is 200
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/attachments"
    Then the response status is 200
    And the response field "$[0].name" is "flow.drawio.svg"
    And the response field "$[0].kind" is "DRAWIO"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/attachments/{attachment:flow.drawio.svg}/content"
    Then the response status is 200
    And the response header "Content-Type" is "image/svg+xml"
    And the response body is the stored content of the attachment "flow.drawio.svg"
    When the client replaces the attachment "flow.drawio.svg" with "a draw.io diagram"
    Then the response status is 409
    And the response field "$.code" is "APP_DISABLED"
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/apps/doc-diagrams/enable"
    Then the response status is 200
    Given the client is logged in as "tm"
    When the client replaces the attachment "flow.drawio.svg" with "a draw.io diagram"
    Then the response status is 200
