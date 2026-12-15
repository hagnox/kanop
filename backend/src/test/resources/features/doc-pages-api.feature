@docs
Feature: Documentation pages API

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

  Scenario Outline: Reading the pages of a project
    Given the doc page "Guide" exists in project "KAN"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages"
    Then the response status is <status>
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | sm   | 200    |
      | tm   | 200    |
      | sh   | 200    |
      | root | 200    |
      | out  | 404    |

  Scenario: A non-member does not learn that a private project has pages
    Given the doc page "Guide" exists in project "KAN"
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"

  Scenario: Any user reads the pages of a public project but cannot write them
    Given the project "KAN" is public
    And the doc page "Guide" exists in project "KAN"
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages"
    Then the response status is 200
    And the response field "$" has 1 items
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response status is 200
    And the response field "$.body" is "Body of Guide"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages" with body
      """
      {"title": "Mine"}
      """
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"

  Scenario: An anonymous client cannot list pages
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages"
    Then the response status is 401

  Scenario Outline: Creating a page
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages" with body
      """
      {"title": "Guide", "body": "# Guide"}
      """
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 201    |
      | sm   | 201    |
      | tm   | 201    |
      | root | 201    |
      | sh   | 403    |
      | out  | 404    |

  Scenario: A created page is version 1 with a per-project number and reference
    Given the doc page "Existing" exists in project "KAN"
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages" with body
      """
      {"title": "Guide"}
      """
    Then the response status is 201
    And the response field "$.uid" is the number 2
    And the response field "$.reference" is "KAN-D2"
    And the response field "$.version" is the number 1
    And the response field "$.body" is ""
    And the response field "$.parentId" is null
    And the response field "$.rank" is the number 2
    And the response field "$.createdBy.username" is "tm"
    And the response field "$.updatedBy.username" is "tm"
    And the response field "$.references" has 0 items
    And the doc page "Guide" has 1 versions

  Scenario: A page is created under a parent at a rank, its siblings are renumbered
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Install" exists under "Guide" in project "KAN"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages" with body
      """
      {"title": "Overview", "parentId": {page:Guide}, "rank": 1}
      """
    Then the response status is 201
    And the response field "$.parentId" is the id "{page:Guide}"
    And the response field "$.rank" is the number 1
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages"
    Then the response status is 200
    And the response body matches
      """
      [{"title": "Guide", "parentId": null, "rank": 1, "reference": "KAN-D1"},
       {"title": "Overview", "parentId": {page:Guide}, "rank": 1, "reference": "KAN-D3"},
       {"title": "Install", "parentId": {page:Guide}, "rank": 2, "reference": "KAN-D2"}]
      """
    And the response field "$[0].body" is absent

  Scenario: A page of another project is not found
    Given the project "OTH" exists with owner "alice"
    And the doc page "Elsewhere" exists in project "OTH"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages" with body
      """
      {"title": "Guide", "parentId": {page:Elsewhere}}
      """
    Then the response status is 404
    And the response field "$.code" is "DOC_PAGE_NOT_FOUND"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Elsewhere}"
    Then the response status is 404
    And the response field "$.code" is "DOC_PAGE_NOT_FOUND"

  Scenario Outline: An invalid page is refused
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages" with body
      """
      <body>
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

    Examples:
      | body                          |
      | {"title": ""}                 |
      | {"title": "Guide", "rank": 0} |
      | {"title": "Guide", "body": "a\u0000b"} |

  Scenario: Saving a page writes the next version, an unchanged save writes nothing
    Given the doc page "Guide" exists in project "KAN"
    And the client is logged in as "sm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "Guide", "body": "New body", "baseVersion": 1}
      """
    Then the response status is 200
    And the response field "$.version" is the number 2
    And the response field "$.body" is "New body"
    And the response field "$.updatedBy.username" is "sm"
    And the doc page "Guide" has 2 versions
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "Guide", "body": "New body", "baseVersion": 2}
      """
    Then the response status is 200
    And the response field "$.version" is the number 2
    And the doc page "Guide" has 2 versions
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "User guide", "body": "New body", "baseVersion": 2}
      """
    Then the response field "$.version" is the number 3
    And the doc page "User guide" has 3 versions

  Scenario: A save based on an older version is a conflict that gives the current version
    Given the doc page "Guide" exists in project "KAN"
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "Guide", "body": "First edit", "baseVersion": 1}
      """
    Then the response status is 200
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "Guide", "body": "Second edit from version 1", "baseVersion": 1}
      """
    Then the response status is 409
    And the response field "$.code" is "DOC_PAGE_CONFLICT"
    And the response field "$.currentVersion" is the number 2
    And the doc page "Guide" has 2 versions
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response field "$.body" is "First edit"

  Scenario: The body is limited to 512 KiB of UTF-8
    Given the doc page "Guide" exists in project "KAN"
    And the client is logged in as "po"
    When the client saves the doc page "Guide" at version 1 with a body of 524289 bytes
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"
    And the response field "$.fields.body" is not null
    When the client saves the doc page "Guide" at version 1 with a body of 524288 bytes
    Then the response status is 200
    And the response field "$.version" is the number 2

  Scenario Outline: Writing pages by role
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Install" exists in project "KAN"
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "Guide", "body": "Edited", "baseVersion": 1}
      """
    Then the response status is <status>
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Install}/move" with body
      """
      {"parentId": {page:Guide}, "rank": 1}
      """
    Then the response status is <status>
    When the client calls DELETE "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response status is <deleted>

    Examples:
      | user | status | deleted |
      | po   | 200    | 204     |
      | sm   | 200    | 204     |
      | tm   | 200    | 204     |
      | root | 200    | 204     |
      | sh   | 403    | 403     |
      | out  | 404    | 404     |

  Scenario: Moving a page under another one and back to the root renumbers both levels
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Install" exists in project "KAN"
    And the doc page "Faq" exists in project "KAN"
    And the doc page "Linux" exists under "Guide" in project "KAN"
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Install}/move" with body
      """
      {"parentId": {page:Guide}, "rank": 1}
      """
    Then the response status is 200
    And the response field "$.parentId" is the id "{page:Guide}"
    And the response field "$.rank" is the number 1
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages"
    Then the response body matches
      """
      [{"title": "Guide", "parentId": null, "rank": 1},
       {"title": "Faq", "parentId": null, "rank": 2},
       {"title": "Install", "parentId": {page:Guide}, "rank": 1},
       {"title": "Linux", "parentId": {page:Guide}, "rank": 2}]
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Linux}/move" with body
      """
      {"parentId": null, "rank": 1}
      """
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages"
    Then the response body matches
      """
      [{"title": "Linux", "parentId": null, "rank": 1},
       {"title": "Guide", "parentId": null, "rank": 2},
       {"title": "Faq", "parentId": null, "rank": 3},
       {"title": "Install", "parentId": {page:Guide}, "rank": 1}]
      """
    And the doc page "Linux" has 1 versions

  Scenario Outline: A page cannot become its own descendant
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Install" exists under "Guide" in project "KAN"
    And the doc page "Linux" exists under "Install" in project "KAN"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/move" with body
      """
      {"parentId": {page:<target>}, "rank": 1}
      """
    Then the response status is 409
    And the response field "$.code" is "DOC_PAGE_CYCLE"

    Examples:
      | target  |
      | Guide   |
      | Install |
      | Linux   |

  Scenario: Deleting a page deletes its subtree and its versions, and renumbers its siblings
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Install" exists under "Guide" in project "KAN"
    And the doc page "Linux" exists under "Install" in project "KAN"
    And the doc page "Faq" exists in project "KAN"
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Linux}" with body
      """
      {"title": "Linux", "body": "apt install", "baseVersion": 1}
      """
    Then the response status is 200
    When the client calls DELETE "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response status is 204
    And the project "KAN" has 1 doc pages
    And the project "KAN" has 1 doc page versions
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages"
    Then the response body matches
      """
      [{"title": "Faq", "parentId": null, "rank": 1}]
      """

  Scenario: An archived project keeps its pages read only, except for administrators
    Given the doc page "Guide" exists in project "KAN"
    And the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages" with body
      """
      {"title": "New"}
      """
    Then the response status is 403
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "Guide", "body": "Edited", "baseVersion": 1}
      """
    Then the response status is 403
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/move" with body
      """
      {"parentId": null, "rank": 1}
      """
    Then the response status is 403
    When the client calls DELETE "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response status is 403
    When the client calls PATCH "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/body" with body
      """
      {"baseVersion": 1, "original": "Body of", "replacement": "Text of"}
      """
    Then the response status is 403
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/sections" with body
      """
      {"baseVersion": 1, "heading": "New", "level": 2}
      """
    Then the response status is 403
    Given the client is logged in as "root"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "Guide", "body": "Edited", "baseVersion": 1}
      """
    Then the response status is 200
    When the client calls PATCH "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/body" with body
      """
      {"baseVersion": 2, "original": "Edited", "replacement": "Edited again"}
      """
    Then the response status is 200
    And the response field "$.version" is the number 3

  Scenario: The readers of the project follow the page changes on the event stream
    Given the doc page "Guide" exists in project "KAN"
    And "sh" opens an event stream
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages" with body
      """
      {"title": "Install", "body": "The event carries the tree node only"}
      """
    Then the response status is 201
    And the event stream of "sh" receives "docPage.created" with
      | $.entity         | docPage        |
      | $.projectId      | {project:KAN}  |
      | $.id             | {page:Install} |
      | $.actorId        | {user:tm}      |
      | $.item.title     | Install        |
      | $.item.reference | KAN-D2         |
      | $.item.rank      | 2              |
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Install}" with body
      """
      {"title": "Installation", "body": "Changed", "baseVersion": 1}
      """
    Then the event stream of "sh" receives "docPage.updated" with
      | $.item.title | Installation |
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Installation}/move" with body
      """
      {"parentId": {page:Guide}, "rank": 1}
      """
    Then the event stream of "sh" receives "docPage.moved" with
      | $.id            | {page:Installation} |
      | $.item.parentId | {page:Guide}        |
    When the client calls DELETE "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response status is 204
    And the event stream of "sh" receives "docPage.deleted" with
      | $.entity | docPage |
      | $.item   | null    |
    And the event stream of "sh" receives "docPage.deleted" with
      | $.entity | docPage |
      | $.item   | null    |

  Scenario: The sections of a page run to the next heading of the same or a higher level, code is not split
    Given the doc page "Guide" exists in project "KAN"
    And the client is logged in as "sh"
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      Intro
      # Guide
      Welcome
      ## Install
      ```bash
      # not a heading
      ```
      ## Install
      Again
      # Annex
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/sections"
    Then the response status is 200
    And the response body matches
      """
      [
        {"heading": "", "level": 0, "anchor": "intro", "text": "Intro\n"},
        {"heading": "Guide", "level": 1, "anchor": "guide",
         "text": "# Guide\nWelcome\n## Install\n```bash\n# not a heading\n```\n## Install\nAgain\n"},
        {"heading": "Install", "level": 2, "anchor": "install", "text": "## Install\n```bash\n# not a heading\n```\n"},
        {"heading": "Install", "level": 2, "anchor": "install-1", "text": "## Install\nAgain\n"},
        {"heading": "Annex", "level": 1, "anchor": "annex", "text": "# Annex"}
      ]
      """
    And the response field "$" has 5 items

  Scenario: A page without heading is one intro section, a page starting with a heading has none
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Notes" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      Just some notes
      ```
      # not a heading
      ```
      """
    And the doc page "Notes" of project "KAN" is saved by "alice" with the body
      """
      # Notes
      Text
      """
    And the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/sections"
    Then the response status is 200
    And the response body matches
      """
      [{"heading": "", "level": 0, "anchor": "intro", "text": "Just some notes\n```\n# not a heading\n```"}]
      """
    And the response field "$" has 1 items
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Notes}/sections"
    Then the response status is 200
    And the response body matches
      """
      [{"heading": "Notes", "level": 1, "anchor": "notes", "text": "# Notes\nText"}]
      """
    And the response field "$" has 1 items

  Scenario: A heading titled Intro keeps the anchor the page view gives it, after the intro section
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      Before
      # Intro
      Inside
      """
    And the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/sections"
    Then the response status is 200
    And the response body matches
      """
      [{"heading": "", "level": 0, "anchor": "intro", "text": "Before\n"},
       {"heading": "Intro", "level": 1, "anchor": "intro", "text": "# Intro\nInside"}]
      """

  Scenario: The intro is replaced as a fragment, the sections after it unchanged
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      Old intro

      # Guide
      Welcome
      """
    And the client is logged in as "tm"
    When the client calls PATCH "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/body" with body
      """
      {"baseVersion": 2, "original": "Old intro\n\n", "replacement": "New intro\nover two lines\n\n"}
      """
    Then the response status is 200
    And the response field "$.version" is the number 3
    And the response body matches
      """
      {"body": "New intro\nover two lines\n\n# Guide\nWelcome"}
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/sections"
    Then the response body matches
      """
      [{"anchor": "intro", "level": 0, "text": "New intro\nover two lines\n\n"}, {"anchor": "guide"}]
      """

  Scenario: Replacing a section on the current version saves the next version, the rest of the page unchanged
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      # Guide
      Welcome
      ## Install
      Run it
      ## Usage
      Use it

      """
    And the client is logged in as "tm"
    When the client calls PATCH "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/body" with body
      """
      {"baseVersion": 2, "original": "## Install\nRun it\n", "replacement": "## Install\nRun make\n"}
      """
    Then the response status is 200
    And the response field "$.version" is the number 3
    And the response field "$.title" is "Guide"
    And the response body matches
      """
      {"body": "# Guide
      Welcome
      ## Install
      Run make
      ## Usage
      Use it
      ", "updatedBy": {"username": "tm"}}
      """
    And the doc page "Guide" has 3 versions
    When the client calls PATCH "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/body" with body
      """
      {"baseVersion": 3, "original": "## Install\nRun make\n", "replacement": "## Install\nRun make\n"}
      """
    Then the response status is 200
    And the response field "$.version" is the number 3
    And the doc page "Guide" has 3 versions

  Scenario: On a stale version a part nobody changed is replaced without conflict
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      # Guide
      ## Install
      Run it
      ## Usage
      Use it

      """
    And the client is logged in as "tm"
    When the client calls PATCH "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/body" with body
      """
      {"baseVersion": 2, "original": "## Usage\nUse it\n", "replacement": "## Usage\nUse it well\n"}
      """
    Then the response status is 200
    And the response field "$.version" is the number 3
    Given the client is logged in as "sm"
    When the client calls PATCH "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/body" with body
      """
      {"baseVersion": 2, "original": "## Install\nRun it\n", "replacement": "## Install\nRun make\n"}
      """
    Then the response status is 200
    And the response field "$.version" is the number 4
    And the response body matches
      """
      {"body": "# Guide\n## Install\nRun make\n## Usage\nUse it well\n"}
      """

  Scenario Outline: On a stale version a changed, absent or repeated part is a conflict
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      # Guide
      Same
      Same
      ## Install
      Run it

      """
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      # Guide
      Same
      Same
      ## Install
      Run make

      """
    And the client is logged in as "tm"
    When the client calls PATCH "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/body" with body
      """
      {"baseVersion": <base>, "original": "<original>", "replacement": "Mine\n"}
      """
    Then the response status is 409
    And the response field "$.code" is "DOC_PAGE_CONFLICT"
    And the response field "$.currentVersion" is the number 3
    And the doc page "Guide" has 3 versions

    Examples:
      | base | original                 |
      | 2    | ## Install\\nRun it\\n |
      | 2    | Nowhere                |
      | 2    | Same\\n              |
      | 3    | Same\\n              |
      | 4    | Run make               |

  Scenario: A replacement that makes the body larger than 512 KiB is refused
    Given the doc page "Guide" exists in project "KAN"
    And the client is logged in as "po"
    When the client saves the doc page "Guide" at version 1 with a body of 524287 bytes
    Then the response status is 200
    When the client replaces "x" by "xyz" in the doc page "Guide" at version 2
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"
    And the response field "$.fields.replacement" is not null
    And the doc page "Guide" has 2 versions

  Scenario: An empty original is refused
    Given the doc page "Guide" exists in project "KAN"
    And the client is logged in as "po"
    When the client calls PATCH "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/body" with body
      """
      {"baseVersion": 1, "original": "", "replacement": "x"}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"
    And the response field "$.fields.original" is not null

  Scenario: A section is added after another one, the rest of the page unchanged
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      Intro
      # Guide
      ## Install
      Run it
      ### Linux
      apt
      ## Usage
      Use it
      """
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/sections" with body
      """
      {"baseVersion": 2, "after": "## Install\nRun it\n### Linux\napt\n", "heading": " Upgrade ", "level": 2,
       "text": "\nRun the new jar\n\n"}
      """
    Then the response status is 200
    And the response field "$.version" is the number 3
    And the response body matches
      """
      {"body": "Intro\n# Guide\n## Install\nRun it\n### Linux\napt\n\n## Upgrade\n\nRun the new jar\n\n## Usage\nUse it",
       "updatedBy": {"username": "tm"}}
      """
    And the doc page "Guide" has 3 versions
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/sections" with body
      """
      {"baseVersion": 3, "after": "Intro\n", "heading": "Scope", "level": 1}
      """
    Then the response status is 200
    And the response body matches
      """
      {"version": 4, "body": "Intro\n\n# Scope\n\n# Guide\n## Install\nRun it\n### Linux\napt\n\n## Upgrade\n\nRun the new jar\n\n## Usage\nUse it"}
      """

  Scenario: A section is added at the end of a page and to an empty page
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Empty" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      # Guide
      Text
      """
    And the doc page "Empty" of project "KAN" is saved by "alice" with the body ""
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/sections" with body
      """
      {"baseVersion": 2, "heading": "Annex", "level": 2, "text": "More"}
      """
    Then the response status is 200
    And the response body matches
      """
      {"version": 3, "body": "# Guide\nText\n\n## Annex\n\nMore\n"}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/sections" with body
      """
      {"baseVersion": 3, "after": "", "heading": "Last", "level": 3, "text": ""}
      """
    Then the response status is 200
    And the response body matches
      """
      {"version": 4, "body": "# Guide\nText\n\n## Annex\n\nMore\n\n### Last\n"}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Empty}/sections" with body
      """
      {"baseVersion": 2, "heading": "First", "level": 1, "text": "Hello"}
      """
    Then the response status is 200
    And the response body matches
      """
      {"version": 3, "body": "# First\n\nHello\n"}
      """

  Scenario: On a stale version a section is added after a section nobody changed
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      # Guide
      ## Install
      Run it
      ## Usage
      Use it
      """
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      # Guide
      ## Install
      Run it
      ## Usage
      Use it well
      """
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/sections" with body
      """
      {"baseVersion": 2, "after": "## Install\nRun it\n", "heading": "Upgrade", "level": 2, "text": "Later"}
      """
    Then the response status is 200
    And the response body matches
      """
      {"version": 4, "body": "# Guide\n## Install\nRun it\n\n## Upgrade\n\nLater\n\n## Usage\nUse it well"}
      """

  Scenario Outline: On a stale version a changed, absent or repeated anchor section is a conflict
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      # Guide
      Same
      ## Install
      Run it
      ## Usage
      Same
      """
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      # Guide
      Same
      ## Install
      Run it
      and then test
      ## Usage
      Same
      """
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/sections" with body
      """
      {"baseVersion": <base>, "after": "<after>", "heading": "New", "level": 2}
      """
    Then the response status is 409
    And the response field "$.code" is "DOC_PAGE_CONFLICT"
    And the response field "$.currentVersion" is the number 3
    And the doc page "Guide" has 3 versions

    Examples:
      | base | after                    |
      | 2    | ## Install\\nRun it\\n   |
      | 2    | Nowhere                  |
      | 3    | Same                     |
      | 3    | Run                      |
      | 4    | ## Usage\\nSame          |

  Scenario: A subsection added since to the anchor section is a conflict
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      ## Install
      Run it
      ## Usage
      """
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body
      """
      ## Install
      Run it
      ### Linux
      apt
      ## Usage
      """
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/sections" with body
      """
      {"baseVersion": 2, "after": "## Install\nRun it\n", "heading": "Upgrade", "level": 2}
      """
    Then the response status is 409
    And the response field "$.code" is "DOC_PAGE_CONFLICT"
    And the doc page "Guide" has 3 versions

  Scenario: A new section never leaves a code block open
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Open" exists in project "KAN"
    And the doc page "Open" of project "KAN" is saved by "alice" with the body
      """
      # Open
      ```bash
      run
      """
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/sections" with body
      """
      {"baseVersion": 1, "heading": "Code", "level": 2, "text": "```bash\nrun"}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"
    And the response field "$.fields.text" is not null
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Open}/sections" with body
      """
      {"baseVersion": 2, "heading": "Next", "level": 2}
      """
    Then the response status is 400
    And the response field "$.fields.after" is not null
    And the doc page "Guide" has 1 versions
    And the doc page "Open" has 2 versions

  Scenario Outline: An invalid new section is refused
    Given the doc page "Guide" exists in project "KAN"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/sections" with body
      """
      {"baseVersion": 1, "heading": <heading>, "level": <level>}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"
    And the response field "$.fields.<field>" is not null
    And the doc page "Guide" has 1 versions

    Examples:
      | heading        | level | field   |
      | null           | 2     | heading |
      | "  "           | 2     | heading |
      | "Two\\nlines"  | 2     | heading |
      | "Fine"         | 0     | level   |
      | "Fine"         | 7     | level   |
      | "Fine"         | null  | level   |

  Scenario: A new section that makes the body larger than 512 KiB is refused
    Given the doc page "Guide" exists in project "KAN"
    And the client is logged in as "po"
    When the client saves the doc page "Guide" at version 1 with a body of 524287 bytes
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/sections" with body
      """
      {"baseVersion": 2, "heading": "More", "level": 2}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"
    And the response field "$.fields.text" is not null
    And the doc page "Guide" has 2 versions

  Scenario Outline: Adding a section by role
    Given the doc page "Guide" exists in project "KAN"
    And the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/sections" with body
      """
      {"baseVersion": 1, "heading": "New", "level": 2, "text": "Text"}
      """
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | sm   | 200    |
      | tm   | 200    |
      | root | 200    |
      | sh   | 403    |
      | out  | 404    |

  Scenario Outline: Reading sections and replacing a fragment by role
    Given the doc page "Guide" exists in project "KAN"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/sections"
    Then the response status is <read>
    When the client calls PATCH "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/body" with body
      """
      {"baseVersion": 1, "original": "Body of", "replacement": "Text of"}
      """
    Then the response status is <write>

    Examples:
      | user | read | write |
      | po   | 200  | 200   |
      | sm   | 200  | 200   |
      | tm   | 200  | 200   |
      | root | 200  | 200   |
      | sh   | 200  | 403   |
      | out  | 404  | 404   |

  Scenario: A project holds at most 2000 pages: one more is refused, a save still works
    Given the doc page "Guide" exists in project "KAN"
    And the project "KAN" already holds 1999 doc pages
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages" with body
      """
      {"title": "One more"}
      """
    Then the response status is 409
    And the response field "$.code" is "DOC_QUOTA_EXCEEDED"
    And the response field "$.message" is "A project or a space holds at most 2000 pages"
    And the project "KAN" has 2000 doc pages
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "Guide", "body": "Still editable", "baseVersion": 1}
      """
    Then the response status is 200
    When the client calls DELETE "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response status is 204
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages" with body
      """
      {"title": "One more"}
      """
    Then the response status is 201

  Scenario: A page keeps its 100 latest versions, the oldest are pruned without an error
    Given the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" already has 100 versions
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "Guide", "body": "Version 101", "baseVersion": 100}
      """
    Then the response status is 200
    And the response field "$.version" is the number 101
    And the doc page "Guide" has 100 versions
    And the versions of the doc page "Guide" go from 2 to 101
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions/1"
    Then the response status is 404
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions/2"
    Then the response status is 200

  Scenario: The page and version limits follow the configuration
    Given the limit doc-pages is "2"
    And the limit doc-versions is "3"
    And the doc page "Guide" exists in project "KAN"
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages" with body
      """
      {"title": "Second"}
      """
    Then the response status is 201
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages" with body
      """
      {"title": "Third"}
      """
    Then the response status is 409
    And the response field "$.message" is "A project or a space holds at most 2 pages"
    When the client saves the doc page "Guide" at version 1 with a body of 10 bytes
    And the client saves the doc page "Guide" at version 2 with a body of 11 bytes
    And the client saves the doc page "Guide" at version 3 with a body of 12 bytes
    Then the response status is 200
    And the versions of the doc page "Guide" go from 2 to 4
