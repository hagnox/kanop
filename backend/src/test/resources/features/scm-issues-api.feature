Feature: Forge issues imported into the sandbox

  The forge APIs are stubbed (ForgeStub). A GitHub connection on a host other than github.com calls
  {base}/api/v3, a GitLab connection {base}/api/v4. GitHub's issues API also returns pull requests,
  which Kanop leaves out.

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And the project "KAN" has the tags "Bug, ui, ux"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-github-secret-0001"
    And the repository "octo-org/backend" is linked to the connection "GitHub"
    And the project "KAN" has a GITLAB connection "GitLab" with the webhook secret "test-only-gitlab-secret-0001"
    And the repository "kanop-group/frontend" is linked to the connection "GitLab"
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend/issues/12" with
      """
      {"id": 9012, "number": 12, "title": "Crash on\tlogin", "body": "Steps:\r\n1. open the app\r\n2. log in",
       "state": "open", "labels": [{"name": "Bug"}, {"name": "ui"}, {"name": "UI"}],
       "user": {"login": "octocat", "id": 501}, "html_url": "{forge}/octo-org/backend/issues/12",
       "created_at": "2026-11-01T10:00:00Z", "updated_at": "2026-11-02T10:00:00Z"}
      """
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend/issues/13" with
      """
      {"id": 9013, "number": 13, "title": "Export the backlog", "body": null, "state": "open", "labels": [],
       "user": {"login": "hubot"}, "html_url": "{forge}/octo-org/backend/issues/13",
       "created_at": "2026-11-03T10:00:00Z", "updated_at": "2026-11-03T10:00:00Z"}
      """
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend/issues/14" with
      """
      {"id": 9014, "number": 14, "title": "Add the export", "state": "open", "labels": [],
       "pull_request": {"url": "https://api.github.com/repos/octo-org/backend/pulls/14"},
       "html_url": "https://github.com/octo-org/backend/pull/14"}
      """

  Scenario: The Product Owner lists the open GitHub issues, pull requests left out
    Given the forge answers 200 to GET "/api/v3/repos/octo-org/backend/issues?state=open&sort=created&direction=desc&per_page=20&page=1" with the header "Link" "<https://api.github.com/repositories/1/issues?page=2>; rel=\"next\"" and
      """
      [{"id": 9014, "number": 14, "title": "Add the export", "state": "open", "labels": [],
        "pull_request": {"url": "https://api.github.com/repos/octo-org/backend/pulls/14"}},
       {"id": 9013, "number": 13, "title": "Export the backlog", "body": "Body", "state": "open",
        "labels": [{"name": "feature"}], "user": {"login": "hubot"},
        "html_url": "{forge}/octo-org/backend/issues/13",
        "created_at": "2026-11-03T10:00:00Z", "updated_at": "2026-11-04T10:00:00Z"},
       {"id": 9012, "number": 12, "title": "Crash on\tlogin", "state": "open", "labels": [{"name": "bug"}],
        "user": {"login": "octocat"}, "html_url": "javascript:alert(1)"},
       {"id": 9011, "number": 11, "title": "Elsewhere", "state": "open", "labels": [],
        "user": {"login": "octocat‮"}, "html_url": "https://evil.example.test/octo-org/backend/issues/11"}]
      """
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues"
    Then the response status is 200
    And the response body matches with the forge address
      """
      {"page": 1, "perPage": 20, "hasMore": true,
       "items": [{"number": 13, "title": "Export the backlog", "state": "OPEN", "labels": ["feature"],
                  "authorName": "hubot", "url": "{forge}/octo-org/backend/issues/13",
                  "createdAt": "2026-11-03T10:00:00Z", "updatedAt": "2026-11-04T10:00:00Z", "story": null},
                 {"number": 12, "title": "Crash on login", "labels": ["bug"], "url": null, "story": null},
                 {"number": 11, "authorName": "octocat", "url": null}]}
      """
    And the response field "$.items" has 3 items
    And the response field "$.items[0].body" is absent

  Scenario: The state, the label and the page are passed to GitHub
    Given the forge answers 200 to GET "/api/v3/repos/octo-org/backend/issues?state=all&sort=created&direction=desc&per_page=5&page=3&labels=good+first+issue" with
      """
      [{"id": 9020, "number": 20, "title": "Closed one", "state": "closed", "labels": [{"name": "good first issue"}],
        "user": {"login": "octocat"}, "html_url": "{forge}/octo-org/backend/issues/20"}]
      """
    And the client is logged in as "sm"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues?state=ALL&label=good first issue&page=3&perPage=5"
    Then the response status is 200
    And the response field "$.hasMore" is false
    And the response field "$.page" is the number 3
    And the response field "$.items[0].state" is "CLOSED"

  Scenario: GitLab issues are listed by iid, closed ones on request
    Given the forge answers 200 to GET "/api/v4/projects/kanop-group%2Ffrontend/issues?order_by=created_at&sort=desc&per_page=20&page=1&state=closed" with the header "X-Next-Page" "" and
      """
      [{"id": 501, "iid": 7, "title": "Dark theme", "description": "Make it dark", "state": "closed",
        "labels": ["ux", "bug"], "author": {"username": "root"},
        "web_url": "{forge}/kanop-group/frontend/-/issues/7",
        "created_at": "2026-10-01T08:00:00.000Z", "updated_at": "2026-10-02T08:00:00.000Z"}]
      """
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories/{repository:kanop-group/frontend}/issues?state=CLOSED"
    Then the response status is 200
    And the response body matches with the forge address
      """
      {"hasMore": false, "items": [{"number": 7, "title": "Dark theme", "state": "CLOSED", "labels": ["ux", "bug"],
        "authorName": "root", "url": "{forge}/kanop-group/frontend/-/issues/7"}]}
      """

  Scenario: Selected GitHub issues become sandbox stories, a second import skips them
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues/import" with body
      """
      {"numbers": [12, 13, 14, 15, 12]}
      """
    Then the response status is 200
    And the response body matches
      """
      [{"number": 12, "status": "IMPORTED", "story": {"uid": 1, "name": "Crash on login"}, "code": null},
       {"number": 13, "status": "IMPORTED", "story": {"uid": 2, "name": "Export the backlog"}, "code": null},
       {"number": 14, "status": "FAILED", "story": null, "code": "SCM_FORGE_ISSUE_NOT_FOUND"},
       {"number": 15, "status": "FAILED", "story": null, "code": "SCM_FORGE_ISSUE_NOT_FOUND"}]
      """
    And the response field "$" has 4 items
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Crash on login}"
    Then the response body matches with the forge address
      """
      {"name": "Crash on login", "type": "DEFECT", "state": "SUGGESTED", "creator": {"username": "po"},
       "description": "Steps:\n1. open the app\n2. log in\n\n{forge}/octo-org/backend/issues/12",
       "tags": ["Bug", "ui"]}
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Export the backlog}"
    Then the response field "$.type" is "USER_STORY"
    And the response field "$.description" is the forge address "/octo-org/backend/issues/13"
    And the response field "$.tags" has 0 items
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Crash on login}/dev-links"
    Then the response body matches with the forge address
      """
      [{"kind": "ISSUE", "externalKey": "12", "title": "Crash on login", "state": null,
        "url": "{forge}/octo-org/backend/issues/12", "authorName": "octocat", "author": null,
        "verified": false, "occurredAt": "2026-11-01T10:00:00Z", "repositoryPath": "octo-org/backend",
        "forge": "GITHUB"}]
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues/import" with body
      """
      {"numbers": [13, 12]}
      """
    Then the response status is 200
    And the response body matches
      """
      [{"number": 13, "status": "SKIPPED", "story": {"uid": 2, "name": "Export the backlog"}},
       {"number": 12, "status": "SKIPPED", "story": {"uid": 1, "name": "Crash on login"}}]
      """
    And the forge received 1 GET "/api/v3/repos/octo-org/backend/issues/12"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories?bucket=SANDBOX"
    Then the response field "$" has 2 items
    Given the forge answers 200 to GET "/api/v3/repos/octo-org/backend/issues" with
      """
      [{"id": 9013, "number": 13, "title": "Export the backlog", "state": "open", "labels": []},
       {"id": 9011, "number": 11, "title": "Not imported", "state": "open", "labels": []}]
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues"
    Then the response body matches
      """
      {"items": [{"number": 13, "story": {"uid": 2, "name": "Export the backlog"}}, {"number": 11, "story": null}]}
      """
    And the response field "$.items[0].story.id" is the id "{story:Export the backlog}"

  Scenario: Deleting the story of an imported issue lets it be imported again
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues/import" with body
      """
      {"numbers": [13]}
      """
    When the client calls DELETE "/api/v1/projects/{project:KAN}/stories/{story:Export the backlog}"
    Then the response status is 204
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues/import" with body
      """
      {"numbers": [13]}
      """
    Then the response field "$[0].status" is "IMPORTED"

  Scenario: A GitLab issue is imported from its iid
    Given the forge answers 200 to GET "/api/v4/projects/kanop-group%2Ffrontend/issues/7" with
      """
      {"id": 501, "iid": 7, "title": "Dark theme", "description": "Make it dark", "state": "opened",
       "labels": ["ux", "bug"], "author": {"username": "root"},
       "web_url": "{forge}/kanop-group/frontend/-/issues/7", "created_at": "2026-10-01T08:00:00.000Z"}
      """
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories/{repository:kanop-group/frontend}/issues/import" with body
      """
      {"numbers": [7]}
      """
    Then the response field "$[0].status" is "IMPORTED"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Dark theme}"
    Then the response body matches with the forge address
      """
      {"type": "DEFECT", "tags": ["Bug", "ux"],
       "description": "Make it dark\n\n{forge}/kanop-group/frontend/-/issues/7"}
      """

  Scenario: Long titles and bodies are cut to the story limits, labels outside the tag catalogue are dropped
    Given the forge has the GitHub issue 30 of "octo-org/backend" with a title of 150 characters, a body of 5000 characters and 25 labels, the first of 60 characters
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues/import" with body
      """
      {"numbers": [30]}
      """
    Then the response field "$[0].status" is "IMPORTED"
    And the response field "$[0].story.name" is a text of 100 characters ending with "TTT…"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories?bucket=SANDBOX"
    Then the response field "$[0].description" is a text of 3000 characters ending with "bbb…\n\n{forge}/octo-org/backend/issues/30"
    And the response field "$[0].tags" has 0 items

  Scenario: A title another story already has gets the issue number
    Given the story "Crash on login" exists in project "KAN" created by "po"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues/import" with body
      """
      {"numbers": [12]}
      """
    Then the response field "$[0].status" is "IMPORTED"
    And the response field "$[0].story.name" is "Crash on login (#12)"

  Scenario Outline: Only the Product Owner and the Scrum Master (and the project owner) list and import issues
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues"
    Then the response status is <status>
    And the response field "$.code" is "<code>"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues/import" with body
      """
      {"numbers": [12]}
      """
    Then the response status is <status>
    And the response field "$.code" is "<code>"
    And the forge received 0 GET "/api/v3/repos/octo-org/backend/issues/12"

    Examples:
      | user  | status | code              |
      | tm    | 403    | FORBIDDEN         |
      | sh    | 403    | FORBIDDEN         |
      | out   | 404    | PROJECT_NOT_FOUND |

  Scenario: An anonymous client is refused
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues"
    Then the response status is 401

  Scenario: A repository linked to another project is not found
    Given the project "OTH" exists with owner "po"
    And the project "OTH" has a GITHUB connection "Other" with the webhook secret "test-only-github-secret-0002"
    And the repository "octo-org/other" is linked to the connection "Other"
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/other}/issues"
    Then the response status is 404
    And the response field "$.code" is "SCM_REPOSITORY_NOT_FOUND"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/other}/issues/import" with body
      """
      {"numbers": [12]}
      """
    Then the response status is 404
    And the response field "$.code" is "SCM_REPOSITORY_NOT_FOUND"

  Scenario: An archived project lists issues but imports none
    Given the project "KAN" is archived
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend/issues" with
      """
      []
      """
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues/import" with body
      """
      {"numbers": [12]}
      """
    Then the response status is 403

  Scenario Outline: Invalid requests are refused
    Given the client is logged in as "po"
    When the client calls <method> "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues<path>" with body
      """
      <body>
      """
    Then the response status is 400
    And the response field "$.code" is "<code>"

    Examples:
      | method | path                | body             | code             |
      | POST   | /import             | {"numbers": []}  | VALIDATION_ERROR |
      | POST   | /import             | {"numbers": [0]} | VALIDATION_ERROR |
      | POST   | /import             | {}               | VALIDATION_ERROR |
      | GET    | ?perPage=51         | {}               | VALIDATION_ERROR |
      | GET    | ?page=0             | {}               | VALIDATION_ERROR |
      | GET    | ?state=OPENED       | {}               | INVALID_REQUEST  |

  Scenario: More than 100 issues in one import are refused
    Given the client is logged in as "po"
    When the client imports the issues 1 to 101 of the repository "octo-org/backend" in the project "KAN"
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario: The batch stops at the first refusal of the forge, the forge body never relayed
    Given the forge answers 403 to GET "/api/v3/repos/octo-org/backend/issues/12" with
      """
      {"message": "secret forge detail"}
      """
    And the forge answers 502 to GET "/api/v3/repos/octo-org/backend/issues/13"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues/import" with body
      """
      {"numbers": [12, 13]}
      """
    Then the response status is 200
    And the response body matches
      """
      [{"number": 12, "status": "FAILED", "code": "SCM_FORGE_ACCESS_DENIED"},
       {"number": 13, "status": "FAILED", "code": "SCM_FORGE_ACCESS_DENIED"}]
      """
    And the forge received 0 GET "/api/v3/repos/octo-org/backend/issues/13"
    And the response field "$[0].story" is null
    Given the forge answers 503 to GET "/api/v3/repos/octo-org/backend/issues" with
      """
      {"message": "secret forge detail"}
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues"
    Then the response status is 502
    And the response field "$.code" is "SCM_FORGE_UNAVAILABLE"

  Scenario: The listing sends the stored API credential
    Given the connection "GitHub" has the API credential "test-only-github-token-0001"
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend/issues" with
      """
      []
      """
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues"
    Then the response status is 200
    And the forge received the header "Authorization" with value "Bearer test-only-github-token-0001"

  Scenario: The issue author is a verified member only through a confirmed forge account
    Given "tm" has the GITHUB account "octocat" with id "501" on the connection "GitHub" confirmed by "po"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues/import" with body
      """
      {"numbers": [12, 13]}
      """
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Crash on login}/dev-links"
    Then the response body matches
      """
      [{"kind": "ISSUE", "authorName": "octocat", "author": {"username": "tm"}, "verified": true}]
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Export the backlog}/dev-links"
    Then the response body matches
      """
      [{"kind": "ISSUE", "authorName": "hubot", "author": null, "verified": false}]
      """

  Scenario: A page too large for the cap is read again with smaller pages
    Given the forge answers 200 to GET "/api/v3/repos/octo-org/backend/issues?state=open&sort=created&direction=desc&per_page=20&page=2" with 20 GitHub issues of 4000 characters each
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend/issues?state=open&sort=created&direction=desc&per_page=5&page=5" with 5 GitHub issues of 4000 characters each
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues?page=2"
    Then the response status is 200
    And the response field "$.page" is the number 5
    And the response field "$.perPage" is the number 5
    And the response field "$.items" has 5 items
    And the response field "$.items[0].body" is absent

  Scenario: A page still too large with one issue per page gives a distinct error
    Given the forge answers 200 to GET "/api/v3/repos/octo-org/backend/issues" with 1 GitHub issues of 40000 characters each
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues"
    Then the response status is 502
    And the response field "$.code" is "SCM_FORGE_RESPONSE_TOO_LARGE"
    And the forge received 1 GET "/api/v3/repos/octo-org/backend/issues?state=open&sort=created&direction=desc&per_page=1&page=1"

  Scenario: An issue too large to read fails alone
    Given the forge has the GitHub issue 30 of "octo-org/backend" with a title of 10 characters, a body of 20000 characters and 1 labels, the first of 3 characters
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues/import" with body
      """
      {"numbers": [30, 13]}
      """
    Then the response body matches
      """
      [{"number": 30, "status": "FAILED", "code": "SCM_FORGE_RESPONSE_TOO_LARGE"},
       {"number": 13, "status": "IMPORTED"}]
      """

  Scenario: An unavailable forge stops the batch
    Given the forge answers 503 to GET "/api/v3/repos/octo-org/backend/issues/12"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues/import" with body
      """
      {"numbers": [12, 13]}
      """
    Then the response body matches
      """
      [{"number": 12, "status": "FAILED", "code": "SCM_FORGE_UNAVAILABLE"},
       {"number": 13, "status": "FAILED", "code": "SCM_FORGE_UNAVAILABLE"}]
      """
    And the forge received 0 GET "/api/v3/repos/octo-org/backend/issues/13"

  Scenario: Issues not reached before the deadline are reported, the others kept
    Given the forge answers 200 to GET "/api/v3/repos/octo-org/backend/issues/12" after 2200 ms with
      """
      {"id": 9012, "number": 12, "title": "Slow issue", "state": "open", "labels": [],
       "user": {"login": "octocat"}, "html_url": "{forge}/octo-org/backend/issues/12"}
      """
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues/import" with body
      """
      {"numbers": [12, 13]}
      """
    Then the response body matches
      """
      [{"number": 12, "status": "IMPORTED"}, {"number": 13, "status": "FAILED", "code": "ISSUE_IMPORT_DEADLINE"}]
      """
    And the forge received 0 GET "/api/v3/repos/octo-org/backend/issues/13"

  Scenario: One import at a time per project
    Given the forge answers 200 to GET "/api/v3/repos/octo-org/backend/issues/12" after 1500 ms with
      """
      {"id": 9012, "number": 12, "title": "Slow issue", "state": "open", "labels": [],
       "user": {"login": "octocat"}, "html_url": "{forge}/octo-org/backend/issues/12"}
      """
    And an import of the issue 12 of "octo-org/backend" in the project "KAN" by "po" is running
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issues/import" with body
      """
      {"numbers": [13]}
      """
    Then the response status is 409
    And the response field "$.code" is "ISSUE_IMPORT_RUNNING"
    And the running import ends with the issue 12 IMPORTED

  Scenario: Two imports of the same issue at the same time create one story
    When "po" imports the issue 12 of "octo-org/backend" in the project "KAN" twice at the same time
    Then one import is IMPORTED and the other SKIPPED with the same story

  Scenario: An issue whose repository was unlinked meanwhile fails without a story
    When "po" imports the issue 12 of "octo-org/backend" in the project "KAN" after the repository was unlinked
    Then the import of the issue is FAILED with "SCM_REPOSITORY_NOT_FOUND"
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories?bucket=SANDBOX"
    Then the response field "$" has 0 items

  Scenario Outline: <type> issues are listed without pull requests, with the stored token
    Given the project "KAN" has a <type> connection "Self-hosted" with the webhook secret "test-only-gitea-secret-0001"
    And the repository "kanop-test/backend" is linked to the connection "Self-hosted"
    And the connection "Self-hosted" has the API credential "test-only-gitea-token-0001"
    And the forge answers 200 to GET "/api/v1/repos/kanop-test/backend/issues?type=issues&state=open&sort=latest&limit=20&page=1" with the header "Link" "<{forge}/api/v1/repos/kanop-test/backend/issues?page=2>; rel=\"next\"" and
      """
      [{"id": 108, "number": 8, "title": "Dark theme", "body": "Make it dark", "state": "open",
        "labels": [{"id": 1, "name": "ux"}], "user": {"login": "kanop-admin", "id": 1},
        "html_url": "{forge}/kanop-test/backend/issues/8", "pull_request": null,
        "created_at": "2026-11-20T10:00:00+01:00", "updated_at": "2026-11-20T11:00:00+01:00"},
       {"id": 105, "number": 5, "title": "A pull request", "state": "open", "labels": [],
        "pull_request": {"merged": false}, "html_url": "{forge}/kanop-test/backend/pulls/5"},
       {"id": 104, "number": 4, "title": "Elsewhere", "state": "closed", "labels": [],
        "user": {"login": "mallory", "id": 9}, "html_url": "https://evil.example.test/kanop-test/backend/issues/4"}]
      """
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories/{repository:kanop-test/backend}/issues"
    Then the response status is 200
    And the response body matches with the forge address
      """
      {"page": 1, "perPage": 20, "hasMore": true,
       "items": [{"number": 8, "title": "Dark theme", "state": "OPEN", "labels": ["ux"], "authorName": "kanop-admin",
                  "url": "{forge}/kanop-test/backend/issues/8", "createdAt": "2026-11-20T09:00:00Z",
                  "updatedAt": "2026-11-20T10:00:00Z", "story": null},
                 {"number": 4, "state": "CLOSED", "url": null}]}
      """
    And the response field "$.items" has 2 items
    And the forge received the header "Authorization" with value "token test-only-gitea-token-0001"

    Examples:
      | type    |
      | GITEA   |
      | FORGEJO |

  Scenario: A Forgejo label filter keeps only the issues carrying the label, even when the forge ignores it
    Given the project "KAN" has a FORGEJO connection "Forgejo" with the webhook secret "test-only-gitea-secret-0001"
    And the repository "kanop-test/backend" is linked to the connection "Forgejo"
    And the forge answers 200 to GET "/api/v1/repos/kanop-test/backend/issues?type=issues&state=all&sort=latest&limit=5&page=2&labels=good+first+issue" with
      """
      [{"id": 108, "number": 8, "title": "Labelled", "state": "open", "labels": [{"name": "Good First Issue"}]},
       {"id": 107, "number": 7, "title": "Not labelled", "state": "open", "labels": [{"name": "ux"}]}]
      """
    And the client is logged in as "sm"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories/{repository:kanop-test/backend}/issues?state=ALL&label=good first issue&page=2&perPage=5"
    Then the response status is 200
    And the response body matches
      """
      {"page": 2, "perPage": 5, "hasMore": false, "items": [{"number": 8, "title": "Labelled"}]}
      """
    And the response field "$.items" has 1 items

  Scenario: Forgejo issues are imported by number, pull requests and missing numbers fail
    Given the project "KAN" has a FORGEJO connection "Forgejo" with the webhook secret "test-only-gitea-secret-0001"
    And the repository "kanop-test/backend" is linked to the connection "Forgejo"
    And the forge answers 200 to GET "/api/v1/repos/kanop-test/backend/issues/8" with
      """
      {"id": 108, "number": 8, "title": "Crash on save", "body": "Steps:\r\n1. save", "state": "open",
       "labels": [{"name": "bug"}, {"name": "ui"}], "user": {"login": "kanop-admin", "id": 1},
       "html_url": "{forge}/kanop-test/backend/issues/8", "pull_request": null,
       "created_at": "2026-11-20T10:00:00+01:00"}
      """
    And the forge answers 200 to GET "/api/v1/repos/kanop-test/backend/issues/5" with
      """
      {"id": 105, "number": 5, "title": "A pull request", "state": "open", "labels": [],
       "pull_request": {"merged": false}, "html_url": "{forge}/kanop-test/backend/pulls/5"}
      """
    And the forge answers 404 to GET "/api/v1/repos/kanop-test/backend/issues/9"
    And "tm" has the FORGEJO account "kanop-admin" with id "1" on the connection "Forgejo" confirmed by "po"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories/{repository:kanop-test/backend}/issues/import" with body
      """
      {"numbers": [8, 5, 9]}
      """
    Then the response status is 200
    And the response body matches
      """
      [{"number": 8, "status": "IMPORTED", "story": {"name": "Crash on save"}},
       {"number": 5, "status": "FAILED", "code": "SCM_FORGE_ISSUE_NOT_FOUND"},
       {"number": 9, "status": "FAILED", "code": "SCM_FORGE_ISSUE_NOT_FOUND"}]
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Crash on save}"
    Then the response body matches with the forge address
      """
      {"type": "DEFECT", "state": "SUGGESTED", "tags": ["Bug", "ui"],
       "description": "Steps:\n1. save\n\n{forge}/kanop-test/backend/issues/8"}
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Crash on save}/dev-links"
    Then the response body matches
      """
      [{"kind": "ISSUE", "externalKey": "8", "authorName": "kanop-admin", "author": {"username": "tm"},
        "verified": true, "forge": "FORGEJO"}]
      """

  Scenario: A Forgejo page too large for the cap is read again with smaller pages
    Given the project "KAN" has a FORGEJO connection "Forgejo" with the webhook secret "test-only-gitea-secret-0001"
    And the repository "kanop-test/backend" is linked to the connection "Forgejo"
    And the forge answers 200 to GET "/api/v1/repos/kanop-test/backend/issues?type=issues&state=open&sort=latest&limit=20&page=1" with 20 GitHub issues of 4000 characters each
    And the forge answers 200 to GET "/api/v1/repos/kanop-test/backend/issues?type=issues&state=open&sort=latest&limit=5&page=1" with 5 GitHub issues of 4000 characters each
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories/{repository:kanop-test/backend}/issues"
    Then the response status is 200
    And the response field "$.perPage" is the number 5
    And the response field "$.items" has 5 items
