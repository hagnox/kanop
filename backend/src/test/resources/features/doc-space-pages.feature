@docs @doc-spaces
Feature: Pages of a documentation space have the functions of project pages
  The pages of a space have a version history, sections, attachments and comments like the pages of a project,
  under the space's paths and with the space's rules: members read, writers and managers write, every member
  comments, managers moderate the comments. Outsiders get 404.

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

  Scenario: A writer compares and restores versions, a reader only reads them
    Given the client is logged in as "will"
    When the client calls PUT "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}" with body
      """
      {"title": "Overview", "body": "Line one\nLine two", "baseVersion": 1}
      """
    Then the response status is 200
    And the response field "$.version" is the number 2
    Given the client is logged in as "rita"
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}/versions/1"
    Then the response status is 200
    And the response field "$.body" is "Body of Overview"
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}/diff?from=1&to=2"
    Then the response status is 200
    And the response field "$.lines[0].kind" is "REMOVED"
    And the response field "$.lines[1].kind" is "ADDED"
    When the client calls POST "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}/versions/1/restore" with body
      """
      {"baseVersion": 2}
      """
    Then the response status is 403
    Given the client is logged in as "will"
    When the client calls POST "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}/versions/1/restore" with body
      """
      {"baseVersion": 2}
      """
    Then the response status is 200
    And the response field "$.version" is the number 3
    And the response field "$.body" is "Body of Overview"
    Given the client is logged in as "out"
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}/diff?from=1&to=2"
    Then the response status is 404
    And the response field "$.code" is "DOC_SPACE_NOT_FOUND"

  Scenario: A writer edits a page by section and by fragment
    Given the client is logged in as "will"
    When the client calls PUT "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}" with body
      """
      {"title": "Overview", "body": "Intro\n\n## Setup\n\nInstall it.", "baseVersion": 1}
      """
    Then the response status is 200
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}/sections"
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[1].anchor" is "setup"
    When the client calls PATCH "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}/body" with body
      """
      {"baseVersion": 2, "original": "Install it.", "replacement": "Install it twice."}
      """
    Then the response status is 200
    And the response field "$.version" is the number 3
    When the client calls POST "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}/sections" with body
      """
      {"baseVersion": 3, "heading": "Usage", "level": 2, "text": "Run it."}
      """
    Then the response status is 200
    And the response field "$.version" is the number 4
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}/sections"
    Then the response field "$" has 3 items
    And the response field "$[2].anchor" is "usage"
    Given the client is logged in as "rita"
    When the client calls PATCH "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}/body" with body
      """
      {"baseVersion": 4, "original": "Run it.", "replacement": "Walk."}
      """
    Then the response status is 403

  Scenario: A writer attaches an image, the readers see it under the space, outsiders do not
    Given the client is logged in as "will"
    When the client attaches "a PNG of 100x80" as IMAGE named "plan.png" to the doc page "Overview"
    Then the response status is 201
    And the response field "$.contentUrl" is the content URL of the attachment "plan.png"
    Given the client is logged in as "rita"
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}/attachments"
    Then the response status is 200
    And the response field "$" has 1 items
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/attachments/{attachment:plan.png}/content"
    Then the response status is 200
    And the response body is the stored content of the attachment "plan.png"
    When the client attaches "a PNG of 100x80" as IMAGE named "mine.png" to the doc page "Overview"
    Then the response status is 403
    When the client calls DELETE "/api/v1/doc-spaces/{space:ARCH}/attachments/{attachment:plan.png}"
    Then the response status is 403
    Given the client is logged in as "out"
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/attachments/{attachment:plan.png}/content"
    Then the response status is 404
    Given the client is logged in as "will"
    When the client replaces the attachment "plan.png" with "a JPEG of 400x200"
    Then the response status is 200
    When the client calls DELETE "/api/v1/doc-spaces/{space:ARCH}/attachments/{attachment:plan.png}"
    Then the response status is 204
    And the doc page "Overview" has 0 attachments

  Scenario: An attachment of a space is not reached through a project, nor one of a project through a space
    Given the user "alice" exists
    And the project "KAN" exists with owner "alice"
    And the doc page "Guide" exists in project "KAN"
    And the image "guide.png" is attached to the doc page "Guide"
    And the image "arch.png" is attached to the doc page "Overview"
    And the client is logged in as "root"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/attachments/{attachment:arch.png}/content"
    Then the response status is 404
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/attachments/{attachment:guide.png}/content"
    Then the response status is 404
    And the response field "$.code" is "DOC_ATTACHMENT_NOT_FOUND"

  Scenario: A space takes draw.io diagrams and images, without any app
    Given draw.io is enabled on the running application
    And the diagram "flow.drawio.svg" is attached to the doc page "Overview"
    And the client is logged in as "will"
    When the client attaches "a draw.io diagram" as DRAWIO named "new.drawio.svg" to the doc page "Overview"
    Then the response status is 201
    When the client replaces the attachment "flow.drawio.svg" with "a draw.io diagram"
    Then the response status is 200
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/attachments/{attachment:flow.drawio.svg}/content"
    Then the response status is 200
    When the client attaches "a PNG of 100x80" as IMAGE named "plan.png" to the doc page "Overview"
    Then the response status is 201

  Scenario: Every member comments, the author edits, a manager moderates, the members follow live
    Given "will" opens an event stream
    And the client is logged in as "rita"
    When the client calls POST "/api/v1/doc-spaces/{space:ARCH}/doc-pages/{page:Overview}/comments" with body
      """
      {"body": "Which version is this?"}
      """
    Then the response status is 201
    And the response field "$.targetType" is "DOC_PAGE"
    And the response field "$.canEdit" is true
    And the event stream of "will" receives "comment.created" with
      | $.spaceId        | {space:ARCH}   |
      | $.projectId      | null           |
      | $.item.body      | Which version is this? |
      | $.item.canEdit   | false          |
      | $.item.canDelete | false          |
    When the client calls PUT "/api/v1/doc-spaces/{space:ARCH}/comments/{comment:Which version is this?}" with body
      """
      {"body": "Which version is it?"}
      """
    Then the response status is 200
    And the response field "$.editedAt" is not null
    Given the client is logged in as "will"
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/doc-pages/{page:Overview}/comments"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].canEdit" is false
    And the response field "$[0].canDelete" is false
    When the client calls DELETE "/api/v1/doc-spaces/{space:ARCH}/comments/{comment:Which version is it?}"
    Then the response status is 403
    Given the client is logged in as "mona"
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/doc-pages/{page:Overview}/comments"
    Then the response field "$[0].canDelete" is true
    When the client calls DELETE "/api/v1/doc-spaces/{space:ARCH}/comments/{comment:Which version is it?}"
    Then the response status is 204
    And the comment "Which version is it?" does not exist

  Scenario: Outsiders and project routes do not reach the comments of a space page
    Given the user "alice" exists
    And the project "KAN" exists with owner "alice"
    And the comment "Looks good" exists on the page "Overview" by "rita"
    And the client is logged in as "out"
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/doc-pages/{page:Overview}/comments"
    Then the response status is 404
    When the client calls POST "/api/v1/doc-spaces/{space:ARCH}/doc-pages/{page:Overview}/comments" with body
      """
      {"body": "Hello"}
      """
    Then the response status is 404
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}/doc-pages/{page:Overview}/comments"
    Then the response status is 404
    When the client calls DELETE "/api/v1/projects/{project:KAN}/comments/{comment:Looks good}"
    Then the response status is 404

  Scenario: An administrator who is not a member is told when a space is deleted
    Given "root" opens an event stream
    And the client is logged in as "mona"
    When the client calls DELETE "/api/v1/doc-spaces/{space:ARCH}"
    Then the response status is 204
    And the event stream of "root" receives "docSpace.deleted" with
      | $.entity | docSpace |
      | $.item   | null     |

  Scenario: A space holds at most as many pages as a project
    Given the limit doc-pages is "1"
    And the client is logged in as "will"
    When the client calls POST "/api/v1/doc-spaces/{space:ARCH}/pages" with body
      """
      {"title": "One more"}
      """
    Then the response status is 409
    And the response field "$.code" is "DOC_QUOTA_EXCEEDED"
