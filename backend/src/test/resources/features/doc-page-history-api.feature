@docs
Feature: Documentation page history API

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

  Scenario Outline: Reading the history of a page
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions"
    Then the response status is <status>
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions/1"
    Then the response status is <status>
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/diff?from=1&to=1"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | sm   | 200    |
      | tm   | 200    |
      | sh   | 200    |
      | root | 200    |
      | out  | 404    |

  Scenario: A non-member does not learn that a private project has page versions
    Given the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions"
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"

  Scenario: Any user reads the history of a public project but cannot restore
    Given the project "KAN" is public
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions"
    Then the response status is 200
    And the response field "$" has 1 items
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions/1/restore" with body
      """
      {"baseVersion": 1}
      """
    Then the response status is 403

  Scenario: An anonymous client cannot read the history
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions"
    Then the response status is 401

  Scenario: The versions are listed newest first without their bodies, one version is read in full
    Given the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "User guide", "body": "Second body", "baseVersion": 1}
      """
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:User guide}/versions"
    Then the response status is 200
    And the response body matches
      """
      [{"number": 2, "title": "User guide", "author": {"username": "tm"}},
       {"number": 1, "title": "Guide", "author": null}]
      """
    And the response field "$[0].number" is the number 2
    And the response field "$[0].body" is absent
    And the response field "$[0].createdAt" is not null
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:User guide}/versions/1"
    Then the response status is 200
    And the response body matches
      """
      {"number": 1, "title": "Guide", "body": "Body of Guide", "author": null}
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:User guide}/versions/2"
    Then the response field "$.body" is "Second body"
    And the response field "$.author.username" is "tm"

  Scenario: Comparing two versions gives the added and removed lines and folds the long unchanged runs
    Given the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "Guide", "body": "l1\nl2\nl3\nl4\nl5\nl6\nl7\nl8\nl9\nl10\nl11\nl12", "baseVersion": 1}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "Guide", "body": "l1\nl2\nl3\nl4\nl5\nl6\nl7\nl8\nl9\nchanged\nl11\nl12\nnew", "baseVersion": 2}
      """
    And the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/diff?from=2&to=3"
    Then the response status is 200
    And the response body matches
      """
      {"from": 2, "to": 3, "titleChanged": false, "lines": [
        {"kind": "SKIPPED", "oldNumber": null, "newNumber": null, "count": 6},
        {"kind": "SAME", "oldNumber": 7, "newNumber": 7, "text": "l7", "count": null},
        {"kind": "SAME", "oldNumber": 8, "newNumber": 8, "text": "l8"},
        {"kind": "SAME", "oldNumber": 9, "newNumber": 9, "text": "l9"},
        {"kind": "REMOVED", "oldNumber": 10, "newNumber": null, "text": "l10"},
        {"kind": "ADDED", "oldNumber": null, "newNumber": 10, "text": "changed"},
        {"kind": "SAME", "oldNumber": 11, "newNumber": 11, "text": "l11"},
        {"kind": "SAME", "oldNumber": 12, "newNumber": 12, "text": "l12"},
        {"kind": "ADDED", "oldNumber": null, "newNumber": 13, "text": "new"}
      ]}
      """
    And the response field "$.lines" has 9 items
    And the response field "$.lines[0].kind" is "SKIPPED"
    And the response field "$.lines[4].kind" is "REMOVED"
    And the response field "$.lines[8].text" is "new"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/diff?from=3&to=2"
    Then the response field "$.lines[4].kind" is "REMOVED"
    And the response field "$.lines[4].text" is "changed"
    And the response field "$.lines[5].text" is "l10"
    And the response field "$.lines[8].kind" is "REMOVED"
    And the response field "$.lines[8].text" is "new"

  Scenario: A diff of two large versions stops at 5000 lines and counts the lines left out
    Given the client is logged in as "tm"
    When the client saves the doc page "Guide" at version 1 with 30000 lines starting with "old"
    And the client saves the doc page "Guide" at version 2 with 30000 lines starting with "new"
    And the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/diff?from=2&to=3"
    Then the response status is 200
    And the response field "$.lines" has 5001 items
    And the response field "$.lines[0].kind" is "REMOVED"
    And the response field "$.lines[0].text" is "old 1"
    And the response field "$.lines[4999].text" is "old 5000"
    And the response field "$.lines[5000].kind" is "OMITTED"
    And the response field "$.lines[5000].count" is "55000"

  Scenario: A title-only change is reported with an unchanged body
    Given the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "Handbook", "body": "Body of Guide", "baseVersion": 1}
      """
    And the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Handbook}/diff?from=1&to=2"
    Then the response status is 200
    And the response body matches
      """
      {"from": 1, "to": 2, "titleChanged": true, "lines": [
        {"kind": "SAME", "oldNumber": 1, "newNumber": 1, "text": "Body of Guide"}
      ]}
      """

  Scenario: Restoring version n saves its content as a new version and keeps the history
    Given the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "Handbook", "body": "Rewritten", "baseVersion": 1}
      """
    And the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Handbook}/versions/1/restore" with body
      """
      {"baseVersion": 2}
      """
    Then the response status is 200
    And the response body matches
      """
      {"title": "Guide", "body": "Body of Guide", "version": 3, "updatedBy": {"username": "tm"}}
      """
    And the doc page "Guide" has 3 versions
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions"
    Then the response body matches
      """
      [{"number": 3, "title": "Guide"}, {"number": 2, "title": "Handbook"}, {"number": 1, "title": "Guide"}]
      """
    And the response field "$[0].number" is the number 3
    And the response field "$[2].number" is the number 1
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions/2"
    Then the response field "$.body" is "Rewritten"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions/3/restore" with body
      """
      {"baseVersion": 3}
      """
    Then the response status is 200
    And the response field "$.version" is the number 3
    And the doc page "Guide" has 3 versions

  Scenario: A restore based on an older version is a conflict that gives the current version
    Given the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "Guide", "body": "Second", "baseVersion": 1}
      """
    And the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions/1/restore" with body
      """
      {"baseVersion": 1}
      """
    Then the response status is 409
    And the response field "$.code" is "DOC_PAGE_CONFLICT"
    And the response field "$.currentVersion" is the number 2
    And the doc page "Guide" has 2 versions

  Scenario Outline: Restoring by role
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions/1/restore" with body
      """
      {"baseVersion": 1}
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

  Scenario: An unknown version or page is not found, an invalid restore is refused
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions/2"
    Then the response status is 404
    And the response field "$.code" is "DOC_PAGE_NOT_FOUND"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/diff?from=1&to=9"
    Then the response status is 404
    And the response field "$.code" is "DOC_PAGE_NOT_FOUND"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions/7/restore" with body
      """
      {"baseVersion": 1}
      """
    Then the response status is 404
    And the response field "$.code" is "DOC_PAGE_NOT_FOUND"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/diff?from=1"
    Then the response status is 400
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/999999/versions"
    Then the response status is 404
    And the response field "$.code" is "DOC_PAGE_NOT_FOUND"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions/1/restore" with body
      """
      {}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario Outline: A missing or malformed request parameter gets the common error body
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/diff<query>"
    Then the response status is 400
    And the response field "$.code" is "INVALID_REQUEST"
    And the response field "$.message" is "<message>"
    And the response field "$" has exactly the keys "code,message"

    Examples:
      | query           | message                 |
      | ?from=1         | Missing parameter to    |
      |                 | Missing parameter from  |
      | ?from=x&to=1    | Malformed parameter from |
      | ?from=1&to=2.5  | Malformed parameter to  |

  Scenario: The versions of a page of another project are not found
    Given the project "OTH" exists with owner "tm"
    And the doc page "Other" exists in project "OTH"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Other}/versions"
    Then the response status is 404
    And the response field "$.code" is "DOC_PAGE_NOT_FOUND"

  Scenario: An archived project keeps its history readable but refuses restores, except for administrators
    Given the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions/1/restore" with body
      """
      {"baseVersion": 1}
      """
    Then the response status is 403
    Given the client is logged in as "root"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions/1/restore" with body
      """
      {"baseVersion": 1}
      """
    Then the response status is 200

  Scenario: A restore reaches the readers on the event stream as a page update
    Given the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "Handbook", "body": "Rewritten", "baseVersion": 1}
      """
    And "sh" opens an event stream
    And the client is logged in as "tm"
    And the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Handbook}/versions/1/restore" with body
      """
      {"baseVersion": 2}
      """
    Then the response status is 200
    And the event stream of "sh" receives "docPage.updated" with
      | $.id         | {page:Guide} |
      | $.item.title | Guide        |
