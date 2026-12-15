Feature: Work item attachments API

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
    And the story "Login" exists in project "KAN" created by "tm"
    And the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the feature "Search" exists in project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT

  Scenario: A team member attaches a PDF to a story and downloads the same file
    Given the client is logged in as "tm"
    When the client attaches "a PDF" named "C:\fakepath\spec.pdf" to the story "Login"
    Then the response status is 201
    And the response field "$.name" is "spec.pdf"
    And the response field "$.contentType" is "application/pdf"
    And the response field "$.size" is the number 77
    And the response field "$.targetType" is "STORY"
    And the response field "$.targetId" is the id "{story:Login}"
    And the response field "$.createdBy.username" is "tm"
    And the response field "$.createdAt" is not null
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/attachments"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].name" is "spec.pdf"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}"
    Then the response field "$.attachmentCount" is the number 1
    When the client calls GET "/api/v1/projects/{project:KAN}/attachments/{itemAttachment:spec.pdf}/content"
    Then the response status is 200
    And the response body is the fixture "a PDF"
    And the response header "Content-Type" is "application/pdf"
    And the response header "Content-Disposition" is "attachment; filename=\"spec.pdf\"; filename*=UTF-8''spec.pdf"
    And the response header "X-Content-Type-Options" is "nosniff"
    And the response header "Content-Security-Policy" is "default-src 'none'; sandbox"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/attachments/{itemAttachment:spec.pdf}"
    Then the response status is 204
    And the story "Login" has 0 attached files
    And the project "KAN" has 0 item attachments

  Scenario Outline: Every kind of work item takes attachments and counts them
    Given the client is logged in as "tm"
    When the client attaches "a text file" named "notes.txt" to the <type> "<item>"
    Then the response status is 201
    And the response field "$.targetType" is "<targetType>"
    And the response field "$.contentType" is "text/plain"
    When the client calls GET "/api/v1/projects/{project:KAN}/<path>/attachments"
    Then the response field "$" has 1 items
    When the client calls GET "<read>"
    Then the response field "<count>" is the number 1

    Examples:
      | type    | item       | targetType | path                    | read                                                     | count                  |
      | story   | Login      | STORY      | stories/{story:Login}   | /api/v1/projects/{project:KAN}/stories/{story:Login}     | $.attachmentCount      |
      | task    | Write form | TASK       | tasks/{task:Write form} | /api/v1/projects/{project:KAN}/tasks/{task:Write form}   | $.attachmentCount      |
      | feature | Search     | FEATURE    | features/{feature:Search} | /api/v1/projects/{project:KAN}/features/{feature:Search} | $.attachmentCount    |
      | release | R1         | RELEASE    | releases/{release:R1}   | /api/v1/projects/{project:KAN}/releases/{release:R1}     | $.attachmentCount      |
      | sprint  | S1         | SPRINT     | sprints/{sprint:S1}     | /api/v1/projects/{project:KAN}/sprints/{sprint:S1}       | $.attachmentCount      |

  Scenario Outline: Attaching follows the project roles
    Given the client is logged in as "<user>"
    When the client attaches "a PDF" named "spec.pdf" to the story "Login"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 201    |
      | sm   | 201    |
      | tm   | 201    |
      | root | 201    |
      | sh   | 403    |
      | out  | 404    |

  Scenario Outline: Reading follows the project roles
    Given the file "spec.pdf" is attached to the task "Write form"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/attachments"
    Then the response status is <status>
    When the client calls GET "/api/v1/projects/{project:KAN}/attachments/{itemAttachment:spec.pdf}/content"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | tm   | 200    |
      | sh   | 200    |
      | root | 200    |
      | out  | 404    |

  Scenario: A stakeholder reads and downloads but cannot attach or delete
    Given the file "spec.pdf" is attached to the story "Login"
    And the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/attachments/{itemAttachment:spec.pdf}/content"
    Then the response status is 200
    When the client attaches "a PDF" named "other.pdf" to the story "Login"
    Then the response status is 403
    When the client calls DELETE "/api/v1/projects/{project:KAN}/attachments/{itemAttachment:spec.pdf}"
    Then the response status is 403
    And the story "Login" has 1 attached file

  Scenario: An anonymous client cannot read attachments
    Given the file "spec.pdf" is attached to the story "Login"
    When the client calls GET "/api/v1/projects/{project:KAN}/attachments/{itemAttachment:spec.pdf}/content"
    Then the response status is 401

  Scenario Outline: Files that are empty or too large are refused with a clear code
    Given the client is logged in as "tm"
    When the client attaches "<fixture>" named "file.bin" to the story "Login"
    Then the response status is <status>
    And the response field "$.code" is "<code>"
    And the story "Login" has 0 attached files

    Examples:
      | fixture                   | status | code                 |
      | an empty file             | 400    | ATTACHMENT_EMPTY     |
      | a file of 4 MB and 1 byte | 413    | ATTACHMENT_TOO_LARGE |

  Scenario Outline: A file that a browser could render is never typed as a web page
    Given the client is logged in as "tm"
    When the client attaches "<fixture>" named "<name>" to the story "Login"
    Then the response status is 201
    And the response field "$.contentType" is "text/plain"
    When the client calls GET "/api/v1/projects/{project:KAN}/attachments/{itemAttachment:<name>}/content"
    Then the response header "Content-Type" is "text/plain"
    And the response header "Content-Disposition" is "attachment; filename=\"<name>\"; filename*=UTF-8''<name>"

    Examples:
      | fixture      | name      |
      | an HTML page | page.html |
      | a plain SVG  | image.svg |

  Scenario: A file of exactly 4 MB is accepted
    Given the client is logged in as "tm"
    When the client attaches "a file of 4 MB" named "big.pdf" to the story "Login"
    Then the response status is 201

  Scenario: An item holds at most 200 attachments
    Given the story "Login" holds 200 attachments
    And the client is logged in as "tm"
    When the client attaches "a PDF" named "one-more.pdf" to the story "Login"
    Then the response status is 409
    And the response field "$.code" is "ATTACHMENT_QUOTA_EXCEEDED"

  Scenario: Work item and documentation attachments share the project quota of 500 MB
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" already holds 499 MB of attachments
    And the story "Login" already holds 1 MB of attachments
    And the client is logged in as "tm"
    When the client attaches "a PDF" named "one-more.pdf" to the task "Write form"
    Then the response status is 409
    And the response field "$.code" is "ATTACHMENT_QUOTA_EXCEEDED"
    When the client attaches "a PNG of 100x80" as IMAGE named "shot.png" to the doc page "Guide"
    Then the response status is 409
    And the response field "$.code" is "DOC_QUOTA_EXCEEDED"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/attachments/{itemAttachment:large}"
    Then the response status is 204
    When the client attaches "a PDF" named "one-more.pdf" to the task "Write form"
    Then the response status is 201

  Scenario: An item of another project is not found
    Given the project "OTH" exists with owner "tm"
    And the file "spec.pdf" is attached to the story "Login"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:OTH}/stories/{story:Login}/attachments"
    Then the response status is 404
    And the response field "$.code" is "STORY_NOT_FOUND"
    When the client calls GET "/api/v1/projects/{project:OTH}/attachments/{itemAttachment:spec.pdf}/content"
    Then the response status is 404
    And the response field "$.code" is "ATTACHMENT_NOT_FOUND"
    When the client calls DELETE "/api/v1/projects/{project:OTH}/attachments/{itemAttachment:spec.pdf}"
    Then the response status is 404
    And the story "Login" has 1 attached file

  Scenario: Nobody but an administrator attaches in an archived project, everybody still reads
    Given the file "spec.pdf" is attached to the story "Login"
    And the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/attachments/{itemAttachment:spec.pdf}/content"
    Then the response status is 200
    When the client attaches "a PDF" named "new.pdf" to the story "Login"
    Then the response status is 403
    When the client calls DELETE "/api/v1/projects/{project:KAN}/attachments/{itemAttachment:spec.pdf}"
    Then the response status is 403
    Given the client is logged in as "root"
    When the client attaches "a PDF" named "new.pdf" to the story "Login"
    Then the response status is 201

  Scenario: Deleting an item deletes its attachments
    Given the file "spec.pdf" is attached to the story "Login"
    And the file "form.pdf" is attached to the task "Write form"
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/stories/{story:Login}"
    Then the response status is 204
    And the project "KAN" has 0 item attachments

  Scenario: The readers of the project follow attachments and counters on the event stream
    Given "sh" opens an event stream
    And the client is logged in as "tm"
    When the client attaches "a PDF" named "spec.pdf" to the story "Login"
    Then the response status is 201
    And the event stream of "sh" receives "story.updated" with
      | $.item.attachmentCount | 1 |
    And the event stream of "sh" receives "attachment.created" with
      | $.entity          | attachment                |
      | $.projectId       | {project:KAN}             |
      | $.id              | {itemAttachment:spec.pdf} |
      | $.actorId         | {user:tm}                 |
      | $.item.name       | spec.pdf                  |
      | $.item.targetType | STORY                     |
      | $.item.targetId   | {story:Login}             |
    When the client calls DELETE "/api/v1/projects/{project:KAN}/attachments/{itemAttachment:spec.pdf}"
    Then the response status is 204
    And the event stream of "sh" receives "story.updated" with
      | $.item.attachmentCount | 0 |
    And the event stream of "sh" receives "attachment.deleted" with
      | $.entity | attachment |
      | $.item   | null       |

  Scenario: The files a user added in every project add up to 1 GB at most, on top of the project quota
    Given the project "OPS" exists with owner "alice"
    And the project "LAB" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "OPS"
    And "tm" is TEAM_MEMBER of project "LAB"
    And the story "Deploy" exists in project "OPS" created by "tm"
    And the doc page "Notes" exists in project "LAB"
    And "tm" already added 450 MB of attachments to the story "Login"
    And "tm" already added 450 MB of attachments to the story "Deploy"
    And "tm" already added 124 MB of attachments to the doc page "Notes"
    And "po" already added 10 MB of attachments to the story "Login"
    And the client is logged in as "tm"
    When the client attaches "a PDF" named "one-more.pdf" to the task "Write form"
    Then the response status is 409
    And the response field "$.code" is "ATTACHMENT_QUOTA_EXCEEDED"
    And the response field "$.message" is "The files a user adds, in every project and space, must not exceed 1024 MB"
    When the client attaches "a PNG of 100x80" as IMAGE named "shot.png" to the doc page "Notes"
    Then the response status is 409
    And the response field "$.code" is "DOC_QUOTA_EXCEEDED"
    Given the client is logged in as "po"
    When the client attaches "a PDF" named "one-more.pdf" to the task "Write form"
    Then the response status is 201
    Given the client is logged in as "tm"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/attachments/{itemAttachment:large-tm}"
    Then the response status is 204
    When the client attaches "a PDF" named "one-more.pdf" to the task "Write form"
    Then the response status is 201

  Scenario: The attachment limit per user follows the configuration, a replacement counts against whoever added the file
    Given the limit attachments-per-user is "3MB"
    And the doc page "Guide" exists in project "KAN"
    And "tm" already added 3 MB of attachments to the doc page "Guide"
    And the client is logged in as "tm"
    When the client attaches "a PDF" named "one-more.pdf" to the story "Login"
    Then the response status is 409
    And the response field "$.code" is "ATTACHMENT_QUOTA_EXCEEDED"
    Given the client is logged in as "po"
    When the client replaces the attachment "large-tm" with "a PNG of 100x80"
    Then the response status is 200
    Given the client is logged in as "tm"
    When the client attaches "a PDF" named "one-more.pdf" to the story "Login"
    Then the response status is 201
