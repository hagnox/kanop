@docs @scm @apps
Feature: Documentation pages linked to code

  A project page is linked to a repository of the project and to up to 20 paths. When a pull or merge request
  merged into the repository's default branch changes one of them, the page is to review with a link to the
  request, until a member marks it reviewed. The changed files come from the forge API (stubbed by ForgeStub), read
  in the delivery processing; a forge failure flags nothing and never fails the delivery. This is the
  doc-code-links app: the background enables it in the project.

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the doc page "Auth" exists in project "KAN"
    And the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-github-secret-0001"
    And the repository "octo-org/backend" is linked to the connection "GitHub" with default branch "main"
    And the app "doc-code-links" is enabled in the project "KAN"

  Scenario: The app is in the catalogue
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/apps/doc-code-links"
    Then the response status is 200
    And the response field "$.name" is "Pages linked to code"
    And the response field "$.active" is true

  Scenario: A page without link answers an empty link
    Given the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/code-link"
    Then the response status is 200
    And the response field "$.pageId" is the id "{page:Auth}"
    And the response field "$.repositoryId" is null
    And the response field "$.paths" has 0 items
    And the response field "$.toReview" is false
    And the response field "$.reviews" has 0 items

  Scenario: A team member links a page to a repository and paths, written in a canonical form
    Given the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/code-link" with body
      """
      {"repositoryId": {repository:octo-org/backend}, "paths": ["./src/auth/", "src\\auth", "/docs//auth.md", "**/*.sql"]}
      """
    Then the response status is 200
    And the response field "$.repositoryId" is the id "{repository:octo-org/backend}"
    And the response field "$.repositoryPath" is "octo-org/backend"
    And the response field "$.paths" has 3 items
    And the response field "$.paths[0]" is "src/auth"
    And the response field "$.paths[1]" is "docs/auth.md"
    And the response field "$.paths[2]" is "**/*.sql"
    And the response field "$.updatedBy.username" is "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/code-link"
    Then the response status is 200
    And the response field "$.paths[0]" is "src/auth"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/code-link"
    Then the response status is 204
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/code-link"
    Then the response field "$.repositoryId" is null

  Scenario Outline: Invalid links are refused
    Given the project "OTHER" exists with owner "alice"
    And the project "OTHER" has a GITHUB connection "Other" with the webhook secret "test-only-github-secret-0002"
    And the repository "octo-org/other" is linked to the connection "Other"
    And the project "KAN" has a BITBUCKET_CLOUD connection "Bitbucket" with the webhook secret "test-only-bitbucket-secret-1"
    And the repository "octo-org/bucket" is linked to the connection "Bitbucket"
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/code-link" with body
      """
      <body>
      """
    Then the response status is <status>
    And the response field "$.code" is "<code>"

    Examples:
      | body                                                                                                                                                              | status | code                          |
      | {"repositoryId": {repository:octo-org/backend}, "paths": []}                                                                                                      | 400    | VALIDATION_ERROR              |
      | {"repositoryId": {repository:octo-org/backend}, "paths": ["src/../secrets"]}                                                                                      | 400    | VALIDATION_ERROR              |
      | {"repositoryId": {repository:octo-org/backend}, "paths": ["./"]}                                                                                                  | 400    | VALIDATION_ERROR              |
      | {"repositoryId": {repository:octo-org/backend}, "paths": ["a1","a2","a3","a4","a5","a6","a7","a8","a9","a10","a11","a12","a13","a14","a15","a16","a17","a18","a19","a20","a21"]} | 400    | VALIDATION_ERROR              |
      | {"paths": ["src"]}                                                                                                                                                | 400    | VALIDATION_ERROR              |
      | {"repositoryId": {repository:octo-org/other}, "paths": ["src"]}                                                                                                   | 404    | SCM_REPOSITORY_NOT_FOUND      |
      | {"repositoryId": {repository:octo-org/bucket}, "paths": ["src"]}                                                                                                  | 409    | SCM_CHANGED_FILES_UNSUPPORTED |

  Scenario: Stakeholders read links, outsiders do not see them, an archived project keeps them read only
    Given the page "Auth" of project "KAN" is linked by "tm" to "octo-org/backend" and the paths "src/auth/**"
    And the client is logged in as "sh"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/code-link" with body
      """
      {"repositoryId": {repository:octo-org/backend}, "paths": ["src"]}
      """
    Then the response status is 403
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/reviewed"
    Then the response status is 403
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/reviews"
    Then the response status is 200
    Given the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/code-link"
    Then the response status is 404
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/reviews"
    Then the response status is 404
    Given the project "KAN" is archived
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/code-link"
    Then the response status is 200
    And the response field "$.paths[0]" is "src/auth/**"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/code-link"
    Then the response status is 403

  Scenario: A merged pull request touching the paths flags the page with its link until it is marked reviewed
    Given the page "Auth" of project "KAN" is linked by "tm" to "octo-org/backend" and the paths "src/auth/**"
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend/pulls/12/files?per_page=100&page=1" with
      """
      [{"filename": "README.md", "status": "modified"},
       {"filename": "src/auth/Login.java", "status": "modified"}]
      """
    When GitHub sends the "pull_request" event to the connection "GitHub" as delivery "gh-pr-1" with the body
      """
      {"action": "closed", "number": 12,
       "pull_request": {"number": 12, "state": "closed", "merged": true, "title": "Rework the login",
        "html_url": "https://github.com/octo-org/backend/pull/12", "updated_at": "2026-11-10T12:00:00Z",
        "user": {"login": "dev", "id": 1}, "head": {"ref": "work"}, "base": {"ref": "main"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "dev", "id": 1}}
      """
    And the forge deliveries are processed
    Then every delivery of the connection "GitHub" is DONE without payload
    Given the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/code-link"
    Then the response status is 200
    And the response field "$.toReview" is true
    And the response field "$.reviews" has 1 items
    And the response field "$.reviews[0].number" is the number 12
    And the response field "$.reviews[0].title" is "Rework the login"
    And the response field "$.reviews[0].url" is "https://github.com/octo-org/backend/pull/12"
    And the response field "$.reviews[0].mergedAt" is "2026-11-10T12:00:00Z"
    And the response field "$.reviews[0].flaggedAt" is not null
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/reviews"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].pageId" is the id "{page:Auth}"
    And the response field "$[0].reference" is "KAN-D1"
    And the response field "$[0].title" is "Auth"
    And the response field "$[0].repositoryPath" is "octo-org/backend"
    And the response field "$[0].repositoryWebUrl" is "https://forge.example.test/octo-org/backend"
    And the response field "$[0].reviews[0].number" is the number 12
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/reviewed"
    Then the response status is 200
    And the response field "$.toReview" is false
    And the response field "$.reviews" has 0 items
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/reviews"
    Then the response field "$" has 0 items

  Scenario: A merged merge request on GitLab flags the page, a renamed file counts under its old path
    Given the project "KAN" has a GITLAB connection "GitLab" with the webhook secret "whsec_dGVzdC1vbmx5LWdpdGxhYi1zaWduaW5nLWtleS0wMDAx"
    And the repository "kanop-group/frontend" is linked to the connection "GitLab" with default branch "main"
    And the page "Auth" of project "KAN" is linked by "tm" to "kanop-group/frontend" and the paths "src/auth"
    And the forge answers 200 to GET "/api/v4/projects/kanop-group%2Ffrontend/merge_requests/3/diffs?per_page=50&page=1" with
      """
      [{"old_path": "src/auth/login.ts", "new_path": "src/session/login.ts", "renamed_file": true, "diff": "@@ -1 +1 @@"}]
      """
    When GitLab sends "merge_request_merged.json" to the connection "GitLab" as delivery "gl-mr-1" signed with its signing token
    And the forge deliveries are processed
    Then the page "Auth" of project "KAN" has 1 review to do, the review 3

  Scenario: A merged pull request on Forgejo flags the page
    Given the project "KAN" has a FORGEJO connection "Forgejo" with the webhook secret "test-only-forgejo-secret-01"
    And the repository "kanop-test/backend" is linked to the connection "Forgejo" with default branch "main"
    And the page "Auth" of project "KAN" is linked by "tm" to "kanop-test/backend" and the paths "*.md"
    And the forge answers 200 to GET "/api/v1/repos/kanop-test/backend/pulls/4/files?limit=50&page=1" with
      """
      [{"filename": "README.md", "status": "changed", "additions": 1, "deletions": 0}]
      """
    When Forgejo sends the "pull_request" event "forgejo/pull_request_merged.json" to the connection "Forgejo"
    And the forge deliveries are processed
    Then the page "Auth" of project "KAN" has 1 review to do, the review 4

  Scenario: Every page of the file list is read
    Given the page "Auth" of project "KAN" is linked by "tm" to "octo-org/backend" and the paths "src/auth/**"
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend/pulls/12/files?per_page=100&page=1" with 100 files under "lib"
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend/pulls/12/files?per_page=100&page=2" with
      """
      [{"filename": "src/auth/Token.java", "status": "added"}]
      """
    When GitHub sends the merged pull request 12 into "main" to the connection "GitHub" as delivery "gh-pr-1"
    And the forge deliveries are processed
    Then the page "Auth" of project "KAN" has 1 review to do, the review 12
    And the forge received 2 GET "/api/v3/repos/octo-org/backend/pulls/12/files"

  Scenario Outline: A merged change outside the paths, an open request or another target branch flags nothing
    Given the page "Auth" of project "KAN" is linked by "tm" to "octo-org/backend" and the paths "src/auth/**"
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend/pulls/12/files?per_page=100&page=1" with
      """
      [{"filename": "<file>", "status": "modified"}]
      """
    When GitHub sends the "pull_request" event to the connection "GitHub" as delivery "gh-pr-1" with the body
      """
      {"action": "<action>", "number": 12,
       "pull_request": {"number": 12, "state": "<state>", "merged": <merged>, "title": "Change",
        "html_url": "https://github.com/octo-org/backend/pull/12", "updated_at": "2026-11-10T12:00:00Z",
        "user": {"login": "dev", "id": 1}, "head": {"ref": "work"}, "base": {"ref": "<target>"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "dev", "id": 1}}
      """
    And the forge deliveries are processed
    Then the page "Auth" of project "KAN" has no review to do
    And the forge received <calls> GET "/api/v3/repos/octo-org/backend/pulls/12/files"
    And every delivery of the connection "GitHub" is DONE without payload

    Examples:
      | file                   | action | state  | merged | target  | calls |
      | src/authz/Policy.java  | closed | closed | true   | main    | 1     |
      | docs/src/auth/notes.md | closed | closed | true   | main    | 1     |
      | src/auth/Login.java    | closed | closed | true   | develop | 0     |
      | src/auth/Login.java    | opened | open   | false  | main    | 0     |
      | src/auth/Login.java    | closed | closed | false  | main    | 0     |

  Scenario: The same merged pull request delivered again flags the page once, even after it was reviewed
    Given the page "Auth" of project "KAN" is linked by "tm" to "octo-org/backend" and the paths "src/auth/**"
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend/pulls/12/files?per_page=100&page=1" with
      """
      [{"filename": "src/auth/Login.java", "status": "modified"}]
      """
    When GitHub sends the merged pull request 12 into "main" to the connection "GitHub" as delivery "gh-pr-1"
    And GitHub sends the merged pull request 12 into "main" to the connection "GitHub" as delivery "gh-pr-1"
    And the forge deliveries are processed
    Then the page "Auth" of project "KAN" has 1 review to do, the review 12
    When GitHub sends the "pull_request" event to the connection "GitHub" as delivery "gh-pr-2" with the body
      """
      {"action": "edited", "number": 12,
       "pull_request": {"number": 12, "state": "closed", "merged": true, "title": "Login, edited after the merge",
        "html_url": "https://github.com/octo-org/backend/pull/12", "updated_at": "2026-11-11T08:00:00Z",
        "user": {"login": "dev", "id": 1}, "head": {"ref": "work"}, "base": {"ref": "main"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "dev", "id": 1}}
      """
    And the forge deliveries are processed
    Then the page "Auth" of project "KAN" has 1 review to do, the review 12
    And the forge received 1 GET "/api/v3/repos/octo-org/backend/pulls/12/files"
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/reviewed"
    Then the response status is 200
    When GitHub sends the "pull_request" event to the connection "GitHub" as delivery "gh-pr-3" with the body
      """
      {"action": "labeled", "number": 12,
       "pull_request": {"number": 12, "state": "closed", "merged": true, "title": "Login, labelled after review",
        "html_url": "https://github.com/octo-org/backend/pull/12", "updated_at": "2026-11-12T08:00:00Z",
        "user": {"login": "dev", "id": 1}, "head": {"ref": "work"}, "base": {"ref": "main"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "dev", "id": 1}}
      """
    And the forge deliveries are processed
    Then the page "Auth" of project "KAN" has no review to do
    And the forge received 1 GET "/api/v3/repos/octo-org/backend/pulls/12/files"

  Scenario: Two pages linked to the same repository are flagged by the request that touches each
    Given the doc page "Billing" exists in project "KAN"
    And the page "Auth" of project "KAN" is linked by "tm" to "octo-org/backend" and the paths "src/auth/**"
    And the page "Billing" of project "KAN" is linked by "tm" to "octo-org/backend" and the paths "src/billing"
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend/pulls/12/files?per_page=100&page=1" with
      """
      [{"filename": "src/billing/Invoice.java", "status": "modified"}]
      """
    When GitHub sends the merged pull request 12 into "main" to the connection "GitHub" as delivery "gh-pr-1"
    And the forge deliveries are processed
    Then the page "Billing" of project "KAN" has 1 review to do, the review 12
    And the page "Auth" of project "KAN" has no review to do

  Scenario Outline: With the app off nothing is flagged, the links stay readable and only their writes are refused
    Given the page "Auth" of project "KAN" is linked by "tm" to "octo-org/backend" and the paths "src/auth/**"
    And <app off>
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend/pulls/12/files?per_page=100&page=1" with
      """
      [{"filename": "src/auth/Login.java", "status": "modified"}]
      """
    When GitHub sends the merged pull request 12 into "main" to the connection "GitHub" as delivery "gh-pr-1"
    And the forge deliveries are processed
    Then the page "Auth" of project "KAN" has no review to do
    And the forge received 0 GET "/api/v3/repos/octo-org/backend/pulls/12/files"
    And every delivery of the connection "GitHub" is DONE without payload
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/code-link"
    Then the response status is 200
    And the response field "$.paths[0]" is "src/auth/**"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/code-link" with body
      """
      {"repositoryId": {repository:octo-org/backend}, "paths": ["src"]}
      """
    Then the response status is 409
    And the response field "$.code" is "<code>"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/reviewed"
    Then the response status is 200
    When the client calls DELETE "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/code-link"
    Then the response status is 204

    Examples:
      | app off                                                                  | code             |
      | the app "doc-code-links" is disabled in the project "KAN"                | APP_DISABLED     |

  Scenario: A forge failure flags nothing and the delivery is still done
    Given the page "Auth" of project "KAN" is linked by "tm" to "octo-org/backend" and the paths "src/auth/**"
    And the forge answers 500 to GET "/api/v3/repos/octo-org/backend/pulls/12/files?per_page=100&page=1"
    When GitHub sends the merged pull request 12 into "main" to the connection "GitHub" as delivery "gh-pr-1"
    And the forge deliveries are processed
    Then the page "Auth" of project "KAN" has no review to do
    And every delivery of the connection "GitHub" is DONE without payload

  Scenario: Linking the page to another repository drops its pending reviews
    Given the project "KAN" has a GITHUB connection "GitHub 2" with the webhook secret "test-only-github-secret-0003"
    And the repository "octo-org/web" is linked to the connection "GitHub 2" with default branch "main"
    And the page "Auth" of project "KAN" is linked by "tm" to "octo-org/backend" and the paths "src/auth/**"
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend/pulls/12/files?per_page=100&page=1" with
      """
      [{"filename": "src/auth/Login.java", "status": "modified"}]
      """
    When GitHub sends the merged pull request 12 into "main" to the connection "GitHub" as delivery "gh-pr-1"
    And the forge deliveries are processed
    Then the page "Auth" of project "KAN" has 1 review to do, the review 12
    Given the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/code-link" with body
      """
      {"repositoryId": {repository:octo-org/backend}, "paths": ["src/auth/**", "docs"]}
      """
    Then the response status is 200
    And the response field "$.toReview" is true
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Auth}/code-link" with body
      """
      {"repositoryId": {repository:octo-org/web}, "paths": ["src/auth/**"]}
      """
    Then the response status is 200
    And the response field "$.toReview" is false
    And the response field "$.reviews" has 0 items
