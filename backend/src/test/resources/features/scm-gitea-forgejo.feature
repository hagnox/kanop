Feature: Gitea and Forgejo connections

  One provider serves both forges. Payloads in src/test/resources/scm/forgejo/ were recorded from Forgejo 17.0.2
  (hosts and accounts renamed), scm/gitea/status.json follows Gitea's documented commit status payload. The steps
  sign them like the forge (X-Hub-Signature-256) and send the headers of the forge: Forgejo adds X-Forgejo-* to
  Gitea's X-Gitea-* and X-GitHub-* headers. The forge API is stubbed (ForgeStub); "{forge}" is its base URL and the
  API is {base}/api/v1.

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the story "Login" exists in project "KAN" created by "po" with state ACCEPTED
    And the task "Login API" exists in the story "Login" with state TODO and estimation 3
    And the release "1.2.0" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the project "KAN" has a FORGEJO connection "Forgejo" with the webhook secret "test-only-forgejo-secret-01"
    And the repository "kanop-test/backend" is linked to the connection "Forgejo" with default branch "main"
    And the project "KAN" has a GITEA connection "Gitea" with the webhook secret "test-only-gitea-secret-0001"

  Scenario Outline: A <type> connection names its server and links a repository through the v1 API
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "<type>", "name": "Company forge", "baseUrl": "{forge}/", "apiCredential": "test-only-forge-token-0001", "webhookSecret": "test-only-webhook-secret-01"}
      """
    Then the response status is 201
    And the response field "$.type" is "<type>"
    And the response field "$.webhookUrl" is the webhook URL of the connection "Company forge"
    And the response body does not contain "test-only-forge-token-0001"
    Given the forge answers 200 to GET "/api/v1/repos/kanop-test/frontend" with
      """
      {"id": 2, "full_name": "kanop-test/frontend", "default_branch": "main", "html_url": "https://forge.example.test/kanop-test/frontend", "private": true}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories" with body
      """
      {"connectionId": {connection:KAN/Company forge}, "fullPath": "kanop-test/frontend"}
      """
    Then the response status is 201
    And the response body matches
      """
      {"fullPath": "kanop-test/frontend", "externalId": "2", "defaultBranch": "main",
       "webUrl": "https://forge.example.test/kanop-test/frontend", "type": "<type>", "connectionName": "Company forge"}
      """
    And the forge received the header "Authorization" with value "token test-only-forge-token-0001"

    Examples:
      | type    |
      | FORGEJO |
      | GITEA   |

  Scenario Outline: A Gitea or Forgejo repository path is owner/name and the forge refusal is reported
    Given the client is logged in as "po"
    And the forge answers 404 to GET "/api/v1/repos/kanop-test/missing" with
      """
      {"message": "The target couldn't be found."}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories" with body
      """
      {"connectionId": {connection:KAN/Forgejo}, "fullPath": "<path>"}
      """
    Then the response status is <status>
    And the response field "$.code" is "<code>"

    Examples:
      | path                      | status | code                           |
      | kanop-test/group/frontend | 400    | VALIDATION_ERROR               |
      | kanop-test/missing        | 422    | SCM_FORGE_REPOSITORY_NOT_FOUND |

  Scenario: A Forgejo push links its branch and the commits that reference stories and tasks
    Given "tm" has the FORGEJO account "tm-fj" with id "7" on the connection "Forgejo" confirmed by "sm"
    When Forgejo sends the "push" event "forgejo/push.json" to the connection "Forgejo"
    Then the response status is 202
    And the response field "$.status" is "ACCEPTED"
    When the forge deliveries are processed
    Then the story "Login" has the BRANCH link "feature/KAN-1-login" with state ACTIVE
    And the story "Login" has the BRANCH link "feature/KAN-1-login" by the user "tm"
    And the story "Login" has the COMMIT link "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" by the user "tm"
    And the story "Login" has the COMMIT link "c3d4e5f60718293a4b5c6d7e8f901234567890ab" by the unmatched author "Tom Laptop"
    And the task "Login API" has the COMMIT link "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" by the user "tm"
    And every delivery of the connection "Forgejo" is DONE without payload
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Login}/dev-links"
    Then the response field "$[?(@.kind == 'BRANCH')].url" is "https://forge.example.test/kanop-test/backend/src/branch/feature/KAN-1-login"
    And the response field "$[?(@.kind == 'BRANCH')].forge" is "FORGEJO"

  Scenario: The same delivery sent again is a duplicate, whatever its delivery header
    Given Forgejo sends the "push" event "forgejo/push.json" to the connection "Forgejo"
    When Forgejo sends the "push" event "forgejo/push.json" to the connection "Forgejo"
    Then the response status is 202
    And the response field "$.status" is "DUPLICATE"
    And the connection "Forgejo" has 1 deliveries

  Scenario Outline: A delivery signed with another secret or not signed by the forge is refused
    When Forgejo sends the "push" event "forgejo/push.json" to the connection "Forgejo" signed with "<secret>"
    Then the response status is 401
    And the response field "$.code" is "UNAUTHENTICATED"
    And the connection "Forgejo" has 0 deliveries

    Examples:
      | secret                      |
      | test-only-gitea-secret-0001 |
      | test-only-forgejo-secret-02 |

  Scenario: The Forgejo signature header alone is not accepted, X-Hub-Signature-256 is the one checked
    Given the client sends the header "X-Forgejo-Event" with value "push"
    And the client sends the header "X-Forgejo-Signature" with value "d55749884394099bd26e392036902316e0cc43b1c362fd3938a15a92d9dd5e14"
    When the client calls POST "/api/v1/scm/webhooks/{connection:KAN/Forgejo}" with body
      """
      {"ref": "refs/heads/main"}
      """
    Then the response status is 401

  Scenario: A Gitea connection reads the Gitea headers of the same payloads
    Given the repository "kanop-test/backend" is linked to the connection "Gitea"
    And "tm" has the GITEA account "tm-fj" with id "7" on the connection "Gitea" confirmed by "sm"
    When Gitea sends the "push" event "forgejo/push.json" to the connection "Gitea"
    Then the response status is 202
    And the response field "$.status" is "ACCEPTED"
    When the forge deliveries are processed
    Then the story "Login" has the COMMIT link "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" by the user "tm"

  Scenario: Events Kanop does not use are acknowledged and not stored
    When Forgejo sends the "issues" event to the connection "Forgejo" with the body
      """
      {"action": "opened", "number": 3, "repository": {"full_name": "kanop-test/backend"}}
      """
    Then the response status is 202
    And the response field "$.status" is "IGNORED"
    And the connection "Forgejo" has 1 deliveries
    And every delivery of the connection "Forgejo" is DONE without payload

  Scenario: The address of a Forgejo commit attributes nothing, only the pusher's confirmed account does
    Forgejo ties a commit to the account holding its author address, and it activates an address added to an
    account without proof unless e-mail confirmation is on: a pusher could claim the Product Owner's address.
    When Forgejo sends the "push" event to the connection "Forgejo" with the body
      """
      {"ref": "refs/heads/main", "before": "6113728f27ae82c7b1a177c8d03f9e96e0adf246",
       "after": "f1e2d3c4b5a60718293a4b5c6d7e8f9012345678",
       "commits": [{"id": "f1e2d3c4b5a60718293a4b5c6d7e8f9012345678", "message": "KAN-1 Change made as the PO",
         "url": "https://forge.example.test/kanop-test/backend/commit/f1e2d3c4b5a60718293a4b5c6d7e8f9012345678",
         "author": {"name": "The PO", "email": "po@example.org", "username": "tm-fj"},
         "timestamp": "2026-11-20T05:07:13Z"}],
       "head_commit": {"id": "f1e2d3c4b5a60718293a4b5c6d7e8f9012345678",
         "author": {"name": "The PO", "email": "po@example.org", "username": "tm-fj"}},
       "repository": {"full_name": "kanop-test/backend", "html_url": "https://forge.example.test/kanop-test/backend"},
       "pusher": {"id": 7, "login": "tm-fj", "email": "po@example.org"}, "sender": {"id": 7, "login": "tm-fj"}}
      """
    And the forge deliveries are processed
    Then the story "Login" has the COMMIT link "f1e2d3c4b5a60718293a4b5c6d7e8f9012345678" by the unmatched author "The PO"
    Given "tm" has the FORGEJO account "tm-fj" with id "7" on the connection "Forgejo" confirmed by "sm"
    When Forgejo sends the "push" event "forgejo/push.json" to the connection "Forgejo"
    And the forge deliveries are processed
    Then the story "Login" has the COMMIT link "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" by the user "tm"

  Scenario: A GitHub connection does not read a delivery of Gitea or Forgejo
    Given the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-github-secret-0001"
    And the repository "kanop-test/backend" is linked to the connection "GitHub"
    When Forgejo sends the "push" event "forgejo/push.json" to the connection "GitHub"
    Then the response status is 202
    And the response field "$.status" is "IGNORED"
    When Gitea sends the "push" event "forgejo/push.json" to the connection "GitHub"
    Then the response field "$.status" is "IGNORED"
    And the story "Login" has 0 dev links

  Scenario: A signed Forgejo body of an unused event, relabelled as another event, is a duplicate
    When Forgejo sends the "issues" event to the connection "Forgejo" with the body
      """
      {"action": "opened", "ref": "refs/heads/feature/KAN-1-replayed", "before": "0000000000000000000000000000000000000000",
       "after": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "commits": [],
       "repository": {"full_name": "kanop-test/backend", "html_url": "https://forge.example.test/kanop-test/backend"},
       "sender": {"id": 7, "login": "tm-fj"}}
      """
    Then the response field "$.status" is "IGNORED"
    When Forgejo sends the "push" event to the connection "Forgejo" with the body
      """
      {"action": "opened", "ref": "refs/heads/feature/KAN-1-replayed", "before": "0000000000000000000000000000000000000000",
       "after": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "commits": [],
       "repository": {"full_name": "kanop-test/backend", "html_url": "https://forge.example.test/kanop-test/backend"},
       "sender": {"id": 7, "login": "tm-fj"}}
      """
    Then the response status is 202
    And the response field "$.status" is "DUPLICATE"
    And the story "Login" has 0 dev links

  Scenario: Branch creation and deletion events of Forgejo, whose refs are full, set the branch state
    Given Forgejo sends the "create" event "forgejo/create_branch.json" to the connection "Forgejo"
    And the forge deliveries are processed
    And the story "Login" has the BRANCH link "feature/KAN-1-login" with state ACTIVE
    When Forgejo sends the "delete" event "forgejo/delete_branch.json" to the connection "Forgejo"
    And the forge deliveries are processed
    Then the story "Login" has the BRANCH link "feature/KAN-1-login" with state DELETED

  Scenario: A Forgejo pull request is linked, then merged
    When Forgejo sends the "pull_request" event "forgejo/pull_request_opened.json" to the connection "Forgejo"
    And the forge deliveries are processed
    Then the story "Login" has the REVIEW link "4" with state OPEN
    When Forgejo sends the "pull_request" event "forgejo/pull_request_merged.json" to the connection "Forgejo"
    And the forge deliveries are processed
    Then the story "Login" has the REVIEW link "4" with state MERGED
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Login}/dev-links"
    Then the response body matches
      """
      [{"kind": "REVIEW", "externalKey": "4", "title": "KAN-1 Login form",
        "url": "https://forge.example.test/kanop-test/backend/pulls/4", "state": "MERGED", "authorName": "tm-fj",
        "author": null, "verified": false}]
      """

  Scenario: A pull request from a confirmed Forgejo account is verified
    Given "tm" has the FORGEJO account "tm-fj" with id "7" on the connection "Forgejo" confirmed by "sm"
    When Forgejo sends the "pull_request" event "forgejo/pull_request_opened.json" to the connection "Forgejo"
    And the forge deliveries are processed
    Then the story "Login" has the REVIEW link "4" by the user "tm"

  Scenario: A member links a Forgejo login, looked up on the forge
    Given the forge answers 200 to GET "/api/v1/users/TM-FJ" with
      """
      {"id": 7, "login": "tm-fj", "full_name": "Tom Member", "email": "tm@example.org", "username": "tm-fj"}
      """
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/me/forge-accounts/{connection:KAN/Forgejo}" with body
      """
      {"login": "TM-FJ"}
      """
    Then the response status is 200
    And the response body matches
      """
      {"connectionName": "Forgejo", "forge": "FORGEJO", "account": {"login": "tm-fj", "confirmed": false}}
      """
    Given the forge answers 404 to GET "/api/v1/users/nobody" with
      """
      {"message": "user redirect does not exist [name: nobody]"}
      """
    When the client calls PUT "/api/v1/me/forge-accounts/{connection:KAN/Forgejo}" with body
      """
      {"login": "nobody"}
      """
    Then the response status is 422
    And the response field "$.code" is "SCM_FORGE_ACCOUNT_NOT_FOUND"

  Scenario: A Forgejo branch is created from the default branch, an existing one is reported
    Given the forge answers 201 to POST "/api/v1/repos/kanop-test/backend/branches" with
      """
      {"name": "feature/KAN-1-login", "commit": {"id": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678"}}
      """
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/scm/branches" with body
      """
      {}
      """
    Then the response status is 200
    And the response body matches
      """
      [{"repositoryPath": "kanop-test/backend", "branch": "feature/KAN-1-login",
        "url": "https://forge.example.test/kanop-test/backend/src/branch/feature/KAN-1-login", "status": "CREATED", "code": null}]
      """
    And the forge received POST "/api/v1/repos/kanop-test/backend/branches" with the body
      """
      {"new_branch_name": "feature/KAN-1-login", "old_branch_name": "main"}
      """
    And the story "Login" has the BRANCH link "feature/KAN-1-login" by the user "tm"
    Given the forge answers 409 to POST "/api/v1/repos/kanop-test/backend/branches" with
      """
      {"message": "The branch already exists."}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/scm/branches" with body
      """
      {}
      """
    Then the response field "$[0].status" is "EXISTS"
    Given the forge answers 404 to POST "/api/v1/repos/kanop-test/backend/branches" with
      """
      {"message": "The old branch does not exist"}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/scm/branches" with body
      """
      {}
      """
    Then the response field "$[0].status" is "FAILED"
    And the response field "$[0].code" is "SCM_FORGE_REPOSITORY_NOT_FOUND"

  Scenario: The first link of a Forgejo pull request to a story is commented when the project asks for it
    Given the client is logged in as "po"
    And the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}", "closingKeywords": [], "commentOnReviews": true}
      """
    And the forge answers 201 to POST "/api/v1/repos/kanop-test/backend/issues/4/comments" with
      """
      {"id": 1}
      """
    When Forgejo sends the "pull_request" event "forgejo/pull_request_opened.json" to the connection "Forgejo"
    And the forge deliveries are processed
    Then the forge receives POST "/api/v1/repos/kanop-test/backend/issues/4/comments" with the body
      """
      {"body": "Linked to Kanop:\n- [KAN-1](http://localhost:8080/projects/{project:KAN}/backlog?story={story:Login})\n"}
      """

  Scenario: A Forgejo tag links to its release and is unlinked when deleted
    When Forgejo sends the "push" event "forgejo/push_tag.json" to the connection "Forgejo"
    And Forgejo sends the "create" event "forgejo/create_tag.json" to the connection "Forgejo"
    And the forge deliveries are processed
    And the client is logged in as "sh"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags"
    Then the response body matches
      """
      [{"releaseName": "1.2.0", "name": "v1.2.0", "sha": "965621f0d1e2c3b4a5968778695a4b3c2d1e0f9a",
        "url": "https://forge.example.test/kanop-test/backend/releases/tag/v1.2.0",
        "repositoryPath": "kanop-test/backend", "forge": "FORGEJO"}]
      """
    When Forgejo sends the "push" event "forgejo/push_tag_deleted.json" to the connection "Forgejo"
    And Forgejo sends the "delete" event "forgejo/delete_tag.json" to the connection "Forgejo"
    And the forge deliveries are processed
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags"
    Then the response field "$" has 0 items

  Scenario: Forgejo Actions runs give the CI status of the commit, a later state of the run replaces the earlier one
    Given Forgejo sends the "push" event "forgejo/push.json" to the connection "Forgejo"
    And the forge deliveries are processed
    When Forgejo sends the "workflow_run_running" event "forgejo/workflow_run_running.json" to the connection "Forgejo"
    Then the response status is 202
    And the response field "$.status" is "ACCEPTED"
    When the forge deliveries are processed
    And the client is logged in as "tm"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response body matches
      """
      [{"kind": "COMMIT", "externalKey": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678",
        "ci": {"status": "RUNNING", "url": "https://forge.example.test/kanop-test/backend/actions/runs/2"}}]
      """
    When Forgejo sends the "workflow_run_failure" event "forgejo/workflow_run_failure.json" to the connection "Forgejo"
    And the forge deliveries are processed
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response field "$[0].ci.status" is "FAILED"
    And 1 CI statuses are stored

  Scenario Outline: Forgejo run states map to the CI statuses
    Given Forgejo sends the "push" event "forgejo/push.json" to the connection "Forgejo"
    And the forge deliveries are processed
    When Forgejo sends the "workflow_run_<state>" event to the connection "Forgejo" with the body
      """
      {"action": "run_status_changed", "run": {"id": 3, "workflow_id": "ci.yml", "status": "<state>",
       "commit_sha": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678",
       "repository": {"full_name": "kanop-test/backend", "html_url": "https://forge.example.test/kanop-test/backend"}}}
      """
    And the forge deliveries are processed
    And the client is logged in as "tm"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response field "$[0].ci.status" is "<status>"
    And the response field "$[0].ci.url" is "https://forge.example.test/kanop-test/backend/actions/runs/3"

    Examples:
      | state     | status    |
      | waiting   | PENDING   |
      | blocked   | PENDING   |
      | running   | RUNNING   |
      | success   | SUCCESS   |
      | failure   | FAILED    |
      | cancelled | CANCELLED |
      | skipped   | CANCELLED |

  Scenario Outline: Gitea commit status states map to the CI statuses
    Given the repository "kanop-test/backend" is linked to the connection "Gitea"
    And Gitea sends the "push" event "forgejo/push.json" to the connection "Gitea"
    And the forge deliveries are processed
    When Gitea sends the "status" event to the connection "Gitea" with the body
      """
      {"sha": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "state": "<state>", "context": "ci/build",
       "target_url": "https://ci.example.test/1", "updated_at": "2026-11-20T05:20:00Z",
       "repository": {"full_name": "kanop-test/backend"}}
      """
    And the forge deliveries are processed
    And the client is logged in as "tm"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response field "$[0].ci.status" is "<status>"

    Examples:
      | state   | status  |
      | pending | PENDING |
      | success | SUCCESS |
      | failure | FAILED  |
      | error   | FAILED  |
      | warning | FAILED  |

  Scenario: A Gitea commit status shows on the commit link
    Given the repository "kanop-test/backend" is linked to the connection "Gitea"
    And Gitea sends the "push" event "forgejo/push.json" to the connection "Gitea"
    And the forge deliveries are processed
    When Gitea sends the "status" event "gitea/status.json" to the connection "Gitea"
    Then the response status is 202
    And the response field "$.status" is "ACCEPTED"
    When the forge deliveries are processed
    And the client is logged in as "tm"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response body matches
      """
      [{"kind": "COMMIT", "forge": "GITEA", "ci": {"status": "FAILED", "url": "https://ci.example.test/repos/1/pipeline/5"}}]
      """
