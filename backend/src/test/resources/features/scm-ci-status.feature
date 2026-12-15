Feature: CI status on commit and review links

  GitHub status and check_suite events and GitLab pipeline events give the CI status of a commit. A
  commit link shows the status of its commit, a review link the status of its head commit. Each source
  (status context, check suite app, GitLab pipeline) keeps its latest result and the link shows the worst
  one: FAILED, then RUNNING, PENDING, CANCELLED, SUCCESS.

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "tm" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And the story "Login" exists in project "KAN" created by "po" with state ACCEPTED
    And the task "Login API" exists in the story "Login" with state TODO and estimation 3
    And the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-github-secret-0001"
    And the repository "octo-org/backend" is linked to the connection "GitHub"
    And the project "KAN" has a GITLAB connection "GitLab" with the webhook secret "whsec_dGVzdC1vbmx5LWdpdGxhYi1zaWduaW5nLWtleS0wMDAx"
    And the repository "kanop-group/frontend" is linked to the connection "GitLab"
    And GitHub sends the "push" event "push.json" to the connection "GitHub" as delivery "gh-push-1"
    And the forge deliveries are processed

  Scenario: GitHub statuses of a linked commit show on its links, the worst context wins
    When GitHub sends the "status" event to the connection "GitHub" as delivery "gh-status-1" with the body
      """
      {"sha": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "state": "pending", "context": "ci/build",
       "target_url": "https://ci.example.test/build/1", "updated_at": "2026-11-10T09:20:00Z",
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"}}
      """
    Then the response status is 202
    And the response field "$.status" is "ACCEPTED"
    When the forge deliveries are processed
    And the client is logged in as "tm"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response body matches
      """
      [{"kind": "COMMIT", "externalKey": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678",
        "ci": {"status": "PENDING", "url": "https://ci.example.test/build/1"}}]
      """
    When GitHub sends the "status" event to the connection "GitHub" as delivery "gh-status-2" with the body
      """
      {"sha": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "state": "success", "context": "ci/build",
       "target_url": "https://ci.example.test/build/1", "updated_at": "2026-11-10T09:25:00Z",
       "repository": {"full_name": "octo-org/backend"}}
      """
    And GitHub sends the "status" event to the connection "GitHub" as delivery "gh-status-3" with the body
      """
      {"sha": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "state": "error", "context": "coverage",
       "target_url": "https://coverage.example.test/7", "updated_at": "2026-11-10T09:26:00Z",
       "repository": {"full_name": "octo-org/backend"}}
      """
    And the forge deliveries are processed
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Login}/dev-links"
    Then the response status is 200
    And the response field "$[?(@.externalKey == 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678' && @.taskId == null)].ci.status" is "FAILED"
    And the response field "$[?(@.externalKey == 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678' && @.taskId == null)].ci.url" is "https://coverage.example.test/7"
    And the response field "$[?(@.kind == 'BRANCH')].ci" is null
    When GitHub sends the "status" event to the connection "GitHub" as delivery "gh-status-4" with the body
      """
      {"sha": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "state": "success", "context": "coverage",
       "target_url": "https://coverage.example.test/8", "updated_at": "2026-11-10T09:30:00Z",
       "repository": {"full_name": "octo-org/backend"}}
      """
    And the forge deliveries are processed
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response field "$[0].ci.status" is "SUCCESS"

  Scenario: An older GitHub status received late does not replace a newer one
    When GitHub sends the "status" event to the connection "GitHub" as delivery "gh-status-1" with the body
      """
      {"sha": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "state": "success", "context": "ci/build",
       "updated_at": "2026-11-10T12:00:00Z", "repository": {"full_name": "octo-org/backend"}}
      """
    And GitHub sends the "status" event to the connection "GitHub" as delivery "gh-status-2" with the body
      """
      {"sha": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "state": "pending", "context": "ci/build",
       "updated_at": "2026-11-10T11:00:00Z", "repository": {"full_name": "octo-org/backend"}}
      """
    And the forge deliveries are processed
    And the client is logged in as "tm"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response field "$[0].ci.status" is "SUCCESS"
    And the response field "$[0].ci.url" is null

  Scenario Outline: A GitHub check suite gives the status of the pull request's head commit
    Given GitHub sends the "pull_request" event "pull_request_opened.json" to the connection "GitHub" as delivery "gh-pr-1"
    When GitHub sends the "check_suite" event to the connection "GitHub" as delivery "gh-check-1" with the body
      """
      {"action": "<action>", "check_suite": {"head_sha": "0718293a4b5c6d7e8f901234567890abcdefe5f6",
        "status": "<status>", "conclusion": <conclusion>, "updated_at": "2026-11-10T10:05:00Z",
        "app": {"slug": "github-actions", "name": "GitHub Actions"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"}}
      """
    And the forge deliveries are processed
    And the client is logged in as "tm"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Login}/dev-links"
    Then the response field "$[?(@.kind == 'REVIEW')].ci.status" is "<ci>"
    And the response field "$[?(@.kind == 'REVIEW')].ci.url" is "https://github.com/octo-org/backend/commit/0718293a4b5c6d7e8f901234567890abcdefe5f6/checks"

    Examples:
      | action       | status      | conclusion        | ci        |
      | requested    | queued      | null              | PENDING   |
      | rerequested  | in_progress | null              | RUNNING   |
      | completed    | completed   | "success"         | SUCCESS   |
      | completed    | completed   | "neutral"         | SUCCESS   |
      | completed    | completed   | "failure"         | FAILED    |
      | completed    | completed   | "timed_out"       | FAILED    |
      | completed    | completed   | "action_required" | FAILED    |
      | completed    | completed   | "cancelled"       | CANCELLED |

  Scenario: A new head commit of the pull request gets its own status
    Given GitHub sends the "pull_request" event "pull_request_opened.json" to the connection "GitHub" as delivery "gh-pr-1"
    And GitHub sends the "status" event to the connection "GitHub" as delivery "gh-status-1" with the body
      """
      {"sha": "0718293a4b5c6d7e8f901234567890abcdefe5f6", "state": "failure", "context": "ci/build",
       "updated_at": "2026-11-10T10:05:00Z", "repository": {"full_name": "octo-org/backend"}}
      """
    And the forge deliveries are processed
    When GitHub sends the "pull_request" event to the connection "GitHub" as delivery "gh-pr-2" with the body
      """
      {"action": "synchronize", "number": 7,
       "pull_request": {"number": 7, "state": "open", "merged": false, "title": "Login form",
        "html_url": "https://github.com/octo-org/backend/pull/7", "updated_at": "2026-11-10T11:00:00Z",
        "user": {"login": "tm-gh", "id": 1234567},
        "head": {"ref": "feature/KAN-1-login", "sha": "ffffffffffffffffffffffffffffffffffffffff"}, "base": {"ref": "main"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "tm-gh", "id": 1234567}}
      """
    And the forge deliveries are processed
    And the client is logged in as "tm"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Login}/dev-links"
    Then the response field "$[?(@.kind == 'REVIEW')].ci" is null
    When GitHub sends the "status" event to the connection "GitHub" as delivery "gh-status-2" with the body
      """
      {"sha": "ffffffffffffffffffffffffffffffffffffffff", "state": "success", "context": "ci/build",
       "updated_at": "2026-11-10T11:05:00Z", "repository": {"full_name": "octo-org/backend"}}
      """
    And the forge deliveries are processed
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Login}/dev-links"
    Then the response field "$[?(@.kind == 'REVIEW')].ci.status" is "SUCCESS"

  Scenario: A GitLab pipeline gives the status of the merge request's head commit and of the linked commit
    Given GitLab sends "push.json" to the connection "GitLab" as delivery "gl-push-1" signed with its signing token
    And GitLab sends to the connection "GitLab" as delivery "gl-mr-1" signed with its signing token the body
      """
      {"object_kind": "merge_request", "user": {"id": 4, "name": "Tom Member", "email": "[REDACTED]"},
       "project": {"path_with_namespace": "kanop-group/frontend", "web_url": "https://gitlab.example.test/kanop-group/frontend"},
       "object_attributes": {"iid": 3, "title": "Login API", "source_branch": "KAN-T1-api", "target_branch": "main",
        "state": "opened", "action": "open", "url": "https://gitlab.example.test/kanop-group/frontend/-/merge_requests/3",
        "updated_at": "2026-11-10 13:00:00 UTC", "last_commit": {"id": "da1560886d4f094c3e6c9ef40349f7d38b5d27d7"}}}
      """
    When GitLab sends to the connection "GitLab" as delivery "gl-pipe-1" signed with its signing token the body
      """
      {"object_kind": "pipeline",
       "project": {"path_with_namespace": "kanop-group/frontend", "web_url": "https://gitlab.example.test/kanop-group/frontend"},
       "object_attributes": {"id": 31, "sha": "da1560886d4f094c3e6c9ef40349f7d38b5d27d7", "ref": "KAN-T1-api",
        "status": "running", "url": "https://gitlab.example.test/kanop-group/frontend/-/pipelines/31"}}
      """
    Then the response status is 202
    And the response field "$.status" is "ACCEPTED"
    When GitLab sends to the connection "GitLab" as delivery "gl-pipe-2" signed with its signing token the body
      """
      {"object_kind": "pipeline",
       "project": {"path_with_namespace": "kanop-group/frontend", "web_url": "https://gitlab.example.test/kanop-group/frontend"},
       "object_attributes": {"id": 31, "sha": "da1560886d4f094c3e6c9ef40349f7d38b5d27d7", "ref": "KAN-T1-api",
        "status": "failed", "url": "https://gitlab.example.test/kanop-group/frontend/-/pipelines/31"}}
      """
    And the forge deliveries are processed
    And the client is logged in as "tm"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response field "$[?(@.kind == 'REVIEW')].ci.status" is "FAILED"
    And the response field "$[?(@.kind == 'REVIEW')].ci.url" is "https://gitlab.example.test/kanop-group/frontend/-/pipelines/31"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Login}/dev-links"
    Then the response field "$[?(@.externalKey == 'da1560886d4f094c3e6c9ef40349f7d38b5d27d7')].ci.status" is "FAILED"
    When GitLab sends to the connection "GitLab" as delivery "gl-pipe-3" signed with its signing token the body
      """
      {"object_kind": "pipeline",
       "project": {"path_with_namespace": "kanop-group/frontend"},
       "object_attributes": {"id": 32, "sha": "da1560886d4f094c3e6c9ef40349f7d38b5d27d7", "status": "success",
        "url": "https://gitlab.example.test/kanop-group/frontend/-/pipelines/32"}}
      """
    And GitLab sends to the connection "GitLab" as delivery "gl-pipe-4" signed with its signing token the body
      """
      {"object_kind": "pipeline",
       "project": {"path_with_namespace": "kanop-group/frontend"},
       "object_attributes": {"id": 31, "sha": "da1560886d4f094c3e6c9ef40349f7d38b5d27d7", "status": "failed",
        "url": "https://gitlab.example.test/kanop-group/frontend/-/pipelines/31"}}
      """
    And the forge deliveries are processed
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response field "$[?(@.kind == 'REVIEW')].ci.status" is "SUCCESS"

  Scenario Outline: GitLab pipeline states map to the CI statuses
    Given GitLab sends "push.json" to the connection "GitLab" as delivery "gl-push-1" signed with its signing token
    When GitLab sends to the connection "GitLab" as delivery "gl-pipe-1" signed with its signing token the body
      """
      {"object_kind": "pipeline", "project": {"path_with_namespace": "kanop-group/frontend"},
       "object_attributes": {"id": 40, "sha": "b6568db1bc1dcd7f8b4d5a946b0b91f9dacd7327", "status": "<state>"}}
      """
    And the forge deliveries are processed
    And the client is logged in as "tm"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response field "$[?(@.kind == 'COMMIT')].ci.status" is "<ci>"

    Examples:
      | state                | ci        |
      | created              | PENDING   |
      | waiting_for_resource | PENDING   |
      | preparing            | PENDING   |
      | pending              | PENDING   |
      | scheduled            | PENDING   |
      | manual               | PENDING   |
      | running              | RUNNING   |
      | success              | SUCCESS   |
      | failed               | FAILED    |
      | canceled             | CANCELLED |
      | skipped              | CANCELLED |

  Scenario: A status for a commit no link refers to is acknowledged and not kept
    When GitHub sends the "status" event to the connection "GitHub" as delivery "gh-status-1" with the body
      """
      {"sha": "9999999999999999999999999999999999999999", "state": "success", "context": "ci/build",
       "updated_at": "2026-11-10T09:20:00Z", "repository": {"full_name": "octo-org/backend"}}
      """
    Then the response status is 202
    When the forge deliveries are processed
    Then every delivery of the connection "GitHub" is DONE without payload
    And 0 CI statuses are stored

  Scenario: A CI link that is not http(s) is dropped, the status is kept
    When GitHub sends the "status" event to the connection "GitHub" as delivery "gh-status-1" with the body
      """
      {"sha": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "state": "failure", "context": "ci/build",
       "target_url": "javascript:alert(1)", "updated_at": "2026-11-10T09:20:00Z",
       "repository": {"full_name": "octo-org/backend"}}
      """
    And the forge deliveries are processed
    And the client is logged in as "tm"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response field "$[0].ci.status" is "FAILED"
    And the response field "$[0].ci.url" is null

  Scenario: A CI event with a bad signature is refused without detail
    When GitHub sends the "status" event "push.json" to the connection "GitHub" as delivery "gh-bad-1" signed with "not-the-secret-0000000"
    Then the response status is 401
    And the connection "GitHub" has 1 deliveries
    When GitLab sends "push.json" to the connection "GitLab" as delivery "gl-bad-1" with the secret token "not-the-signing-token-01"
    Then the response status is 401

  Scenario: An outsider cannot read the CI statuses through the development links
    Given GitHub sends the "status" event to the connection "GitHub" as delivery "gh-status-1" with the body
      """
      {"sha": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "state": "success", "context": "ci/build",
       "updated_at": "2026-11-10T09:20:00Z", "repository": {"full_name": "octo-org/backend"}}
      """
    And the forge deliveries are processed
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response status is 404
