@docs
Feature: Documentation page attachments API

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the administrator "root" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the doc page "Guide" exists in project "KAN"

  Scenario Outline: Attaching an image to a page
    Given the client is logged in as "<user>"
    When the client attaches "a PNG of 100x80" as IMAGE named "shot.png" to the doc page "Guide"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 201    |
      | sm   | 201    |
      | tm   | 201    |
      | root | 201    |
      | sh   | 403    |
      | out  | 404    |

  Scenario Outline: Reading the attachments of a page
    Given the image "shot.png" is attached to the doc page "Guide"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/attachments"
    Then the response status is <status>
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/attachments/{attachment:shot.png}/content"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | sm   | 200    |
      | tm   | 200    |
      | sh   | 200    |
      | root | 200    |
      | out  | 404    |

  Scenario: A stakeholder reads an attachment but cannot replace or delete it
    Given the image "shot.png" is attached to the doc page "Guide"
    And the client is logged in as "sh"
    When the client replaces the attachment "shot.png" with "a PNG of 100x80"
    Then the response status is 403
    When the client calls DELETE "/api/v1/projects/{project:KAN}/docs/attachments/{attachment:shot.png}"
    Then the response status is 403
    And the doc page "Guide" has 1 attachment

  Scenario: An anonymous client cannot read attachments
    Given the image "shot.png" is attached to the doc page "Guide"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/attachments/{attachment:shot.png}/content"
    Then the response status is 401

  Scenario: A team member attaches, replaces and deletes an image
    Given the client is logged in as "tm"
    When the client attaches "a PNG with a text comment" as IMAGE named "C:\fakepath\shot.png" to the doc page "Guide"
    Then the response status is 201
    And the response field "$.kind" is "IMAGE"
    And the response field "$.name" is "shot.png"
    And the response field "$.contentType" is "image/png"
    And the response field "$.pageId" is the id "{page:Guide}"
    And the response field "$.updatedBy.username" is "tm"
    And the response field "$.contentUrl" is the content URL of the attachment "shot.png"
    And the stored attachment "shot.png" holds no metadata
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/attachments"
    Then the response status is 200
    And the response field "$" has 1 items
    When the client replaces the attachment "shot.png" with "a JPEG of 400x200"
    Then the response status is 200
    And the response field "$.kind" is "IMAGE"
    And the response field "$.name" is "shot.png"
    And the response field "$.contentType" is "image/jpeg"
    And the response field "$.contentUrl" is the content URL of the attachment "shot.png"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/docs/attachments/{attachment:shot.png}"
    Then the response status is 204
    And the doc page "Guide" has 0 attachments
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/attachments/{attachment:shot.png}/content"
    Then the response status is 404
    And the response field "$.code" is "DOC_ATTACHMENT_NOT_FOUND"

  Scenario: The content is served inert, with the type read from the bytes
    Given the image "shot.png" is attached to the doc page "Guide"
    And the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/attachments/{attachment:shot.png}/content"
    Then the response status is 200
    And the response header "Content-Type" is "image/png"
    And the response header "Content-Security-Policy" is "default-src 'none'; style-src 'unsafe-inline'; sandbox"
    And the response header "X-Content-Type-Options" is "nosniff"
    And the response header "Content-Disposition" is "inline"
    And the response header "ETag" is not null
    And the response header "Cache-Control" contains "private"
    And the response body is the stored content of the attachment "shot.png"

  Scenario: An image name loses its path and invisible characters, a missing name gets a default one
    Given the client is logged in as "tm"
    When the client attaches "a PNG of 100x80" as IMAGE named "../a‮gnp.exe" to the doc page "Guide"
    Then the response status is 201
    And the response field "$.name" is "agnp.exe"
    When the client attaches "a PNG of 100x80" as IMAGE named "" to the doc page "Guide"
    Then the response status is 201
    And the response field "$.name" is "image"

  Scenario Outline: The type is read from the bytes, never from the declared type or the name
    Given draw.io is enabled on the running application
    And the app "doc-diagrams" is enabled in the project "KAN"
    And the client is logged in as "tm"
    When the client attaches "<file>" as <kind> named "file.png" to the doc page "Guide"
    Then the response status is <status>
    And the response field "$.code" is "<code>"
    And the doc page "Guide" has 0 attachments

    Examples:
      | file                        | kind   | status | code                     |
      | an SVG image                | IMAGE  | 415    | DOC_ATTACHMENT_TYPE      |
      | a GIF image                 | IMAGE  | 415    | DOC_ATTACHMENT_TYPE      |
      | an HTML page                | IMAGE  | 415    | DOC_ATTACHMENT_TYPE      |
      | a simple WebP               | IMAGE  | 415    | DOC_ATTACHMENT_TYPE      |
      | a draw.io diagram           | IMAGE  | 415    | DOC_ATTACHMENT_TYPE      |
      | a PNG of 100x80             | DRAWIO | 415    | DOC_ATTACHMENT_TYPE      |
      | a plain SVG                 | DRAWIO | 415    | DOC_ATTACHMENT_TYPE      |
      | an HTML page                | DRAWIO | 415    | DOC_ATTACHMENT_TYPE      |
      | a damaged PNG               | IMAGE  | 400    | DOC_ATTACHMENT_INVALID   |
      | a PNG of 5000x10            | IMAGE  | 400    | DOC_ATTACHMENT_INVALID   |
      | an empty file               | IMAGE  | 400    | DOC_ATTACHMENT_INVALID   |
      | a draw.io diagram in XML 1.1 | DRAWIO | 400    | DOC_ATTACHMENT_INVALID   |
      | a file of 4 MB and 1 byte   | IMAGE  | 413    | DOC_ATTACHMENT_TOO_LARGE |

  Scenario: An unknown kind is refused
    Given the client is logged in as "tm"
    When the client attaches "a PNG of 100x80" as PDF named "a.pdf" to the doc page "Guide"
    Then the response status is 400

  Scenario: A page holds at most 200 attachments
    Given the doc page "Guide" holds 200 attachments
    And the client is logged in as "tm"
    When the client attaches "a PNG of 100x80" as IMAGE named "one-more.png" to the doc page "Guide"
    Then the response status is 409
    And the response field "$.code" is "DOC_QUOTA_EXCEEDED"
    And the doc page "Guide" has 200 attachments

  Scenario: The attachments of a project add up to 500 MB at most, a replacement counts its own size once
    Given the doc page "Guide" already holds 500 MB of attachments
    And the client is logged in as "tm"
    When the client attaches "a PNG of 100x80" as IMAGE named "one-more.png" to the doc page "Guide"
    Then the response status is 409
    And the response field "$.code" is "DOC_QUOTA_EXCEEDED"
    When the client replaces the attachment "large" with "a PNG of 100x80"
    Then the response status is 200
    When the client attaches "a PNG of 100x80" as IMAGE named "one-more.png" to the doc page "Guide"
    Then the response status is 201

  Scenario: A draw.io diagram is refused while draw.io is off
    Given the client is logged in as "tm"
    When the client attaches "a draw.io diagram" as DRAWIO named "flow.drawio.svg" to the doc page "Guide"
    Then the response status is 409
    And the response field "$.code" is "DOC_DRAWIO_DISABLED"

  Scenario: A draw.io diagram is rebuilt without its scripts, keeping its source
    Given draw.io is enabled on the running application
    And the app "doc-diagrams" is enabled in the project "KAN"
    And the client is logged in as "tm"
    When the client attaches "a draw.io diagram with scripts" as DRAWIO named "flow.drawio.svg" to the doc page "Guide"
    Then the response status is 201
    And the response field "$.kind" is "DRAWIO"
    And the response field "$.contentType" is "image/svg+xml"
    And the stored attachment "flow.drawio.svg" keeps the draw.io diagram source
    And the stored attachment "flow.drawio.svg" does not contain "script"
    And the stored attachment "flow.drawio.svg" does not contain "onclick"
    And the stored attachment "flow.drawio.svg" does not contain "foreignObject"
    And the stored attachment "flow.drawio.svg" does not contain "javascript"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/attachments/{attachment:flow.drawio.svg}/content"
    Then the response status is 200
    And the response header "Content-Type" is "image/svg+xml"
    And the response header "Content-Security-Policy" is "default-src 'none'; style-src 'unsafe-inline'; sandbox"

  Scenario: A diagram is replaced by a diagram only
    Given draw.io is enabled on the running application
    And the app "doc-diagrams" is enabled in the project "KAN"
    And the diagram "flow.drawio.svg" is attached to the doc page "Guide"
    And the client is logged in as "tm"
    When the client replaces the attachment "flow.drawio.svg" with "a PNG of 100x80"
    Then the response status is 415
    And the response field "$.code" is "DOC_ATTACHMENT_TYPE"
    When the client replaces the attachment "flow.drawio.svg" with "a draw.io diagram"
    Then the response status is 200
    And the response field "$.kind" is "DRAWIO"
    And the response field "$.name" is "flow.drawio.svg"

  Scenario: An attachment is reached through its own project only
    Given the project "OTH" exists with owner "tm"
    And the image "shot.png" is attached to the doc page "Guide"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:OTH}/docs/attachments/{attachment:shot.png}/content"
    Then the response status is 404
    And the response field "$.code" is "DOC_ATTACHMENT_NOT_FOUND"
    When the client calls DELETE "/api/v1/projects/{project:OTH}/docs/attachments/{attachment:shot.png}"
    Then the response status is 404
    And the doc page "Guide" has 1 attachment

  Scenario: An archived project keeps its attachments read only, except for administrators
    Given the image "shot.png" is attached to the doc page "Guide"
    And the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/attachments/{attachment:shot.png}/content"
    Then the response status is 200
    When the client attaches "a PNG of 100x80" as IMAGE named "new.png" to the doc page "Guide"
    Then the response status is 403
    When the client replaces the attachment "shot.png" with "a PNG of 100x80"
    Then the response status is 403
    When the client calls DELETE "/api/v1/projects/{project:KAN}/docs/attachments/{attachment:shot.png}"
    Then the response status is 403
    Given the client is logged in as "root"
    When the client attaches "a PNG of 100x80" as IMAGE named "new.png" to the doc page "Guide"
    Then the response status is 201

  Scenario: Deleting a page deletes its attachments and those of its subpages
    Given the doc page "Install" exists under "Guide" in project "KAN"
    And the image "shot.png" is attached to the doc page "Guide"
    And the image "step.png" is attached to the doc page "Install"
    And the client is logged in as "tm"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response status is 204
    And the project "KAN" has 0 attachments

  Scenario: The readers of the project follow the attachment changes on the event stream
    Given "sh" opens an event stream
    And the client is logged in as "tm"
    When the client attaches "a PNG of 100x80" as IMAGE named "shot.png" to the doc page "Guide"
    Then the response status is 201
    And the event stream of "sh" receives "docAttachment.created" with
      | $.entity        | docAttachment         |
      | $.projectId     | {project:KAN}         |
      | $.id            | {attachment:shot.png} |
      | $.actorId       | {user:tm}             |
      | $.item.name     | shot.png              |
      | $.item.pageId   | {page:Guide}          |
      | $.item.kind     | IMAGE                 |
    When the client replaces the attachment "shot.png" with "a JPEG of 400x200"
    Then the event stream of "sh" receives "docAttachment.updated" with
      | $.item.contentType | image/jpeg |
    When the client calls DELETE "/api/v1/projects/{project:KAN}/docs/attachments/{attachment:shot.png}"
    Then the response status is 204
    And the event stream of "sh" receives "docAttachment.deleted" with
      | $.entity | docAttachment |
      | $.item   | null          |
