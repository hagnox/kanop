Feature: Bitbucket Cloud connections

  Bitbucket Cloud is a hosted service only, so no live forge runs in the tests. Payloads in
  src/test/resources/scm/bitbucket/ follow Bitbucket's documented event payloads (repo:push, pullrequest:*,
  repo:commit_status_*), with its documented headers (X-Event-Key, X-Request-UUID, X-Hub-Signature as "sha256="
  + hex HMAC-SHA256 of the raw body). The forge API is stubbed (ForgeStub): "{forge}" is its base URL and the API
  is {base}/2.0, as https://api.bitbucket.org/2.0 is for https://bitbucket.org.

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And the story "Login" exists in project "KAN" created by "po" with state ACCEPTED
    And the task "Login API" exists in the story "Login" with state TODO and estimation 3
    And the release "1.2.0" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the project "KAN" has a BITBUCKET_CLOUD connection "Bitbucket" with the webhook secret "test-only-bitbucket-secret-1"
    And the repository "kanop-test/backend" is linked to the connection "Bitbucket" with default branch "main"

  Scenario: A Bitbucket Cloud connection defaults to bitbucket.org
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "BITBUCKET_CLOUD", "name": "Cloud", "webhookSecret": "test-only-webhook-secret-01"}
      """
    Then the response status is 201
    And the response field "$.type" is "BITBUCKET_CLOUD"
    And the response field "$.baseUrl" is "https://bitbucket.org"

  Scenario Outline: A repository is linked through the 2.0 API with a <kind>
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "BITBUCKET_CLOUD", "name": "Stub", "baseUrl": "{forge}", "apiCredential": "<credential>", "webhookSecret": "test-only-webhook-secret-01"}
      """
    Then the response status is 201
    Given the forge answers 200 to GET "/2.0/repositories/kanop-test/frontend" with
      """
      {"type": "repository", "uuid": "{6b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e}", "full_name": "kanop-test/frontend",
       "mainbranch": {"type": "branch", "name": "main"},
       "links": {"html": {"href": "https://bitbucket.org/kanop-test/frontend"}}, "is_private": true}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories" with body
      """
      {"connectionId": {connection:KAN/Stub}, "fullPath": "kanop-test/frontend"}
      """
    Then the response status is 201
    And the response body matches
      """
      {"fullPath": "kanop-test/frontend", "externalId": "{6b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e}", "defaultBranch": "main",
       "webUrl": "https://bitbucket.org/kanop-test/frontend", "type": "BITBUCKET_CLOUD", "connectionName": "Stub"}
      """
    And the forge received the header "Authorization" with value "<header>"

    Examples:
      | kind                    | credential                           | header                                                              |
      | repository access token | test-only-access-token-0001          | Bearer test-only-access-token-0001                                  |
      | API token and its email | po@example.org:test-only-api-token-1 | Basic cG9AZXhhbXBsZS5vcmc6dGVzdC1vbmx5LWFwaS10b2tlbi0x            |

  Scenario Outline: A Bitbucket repository path is workspace/repository and the forge refusal is reported
    Given the client is logged in as "po"
    And the forge answers 404 to GET "/2.0/repositories/kanop-test/missing" with
      """
      {"type": "error", "error": {"message": "Repository kanop-test/missing not found"}}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories" with body
      """
      {"connectionId": {connection:KAN/Bitbucket}, "fullPath": "<path>"}
      """
    Then the response status is <status>
    And the response field "$.code" is "<code>"

    Examples:
      | path                      | status | code                           |
      | kanop-test/group/frontend | 400    | VALIDATION_ERROR               |
      | kanop-test/backend/       | 400    | VALIDATION_ERROR               |
      | kanop-test/missing        | 422    | SCM_FORGE_REPOSITORY_NOT_FOUND |

  Scenario: A push links its branch and the commits that reference stories and tasks
    Given "tm" has the BITBUCKET_CLOUD account "tm-bb" with id "557058:4f1c2e3a-0b6d-4e8f-9a7b-1c2d3e4f5a6b" on the connection "Bitbucket" confirmed by "sm"
    When Bitbucket sends the "repo:push" event "bitbucket/push.json" to the connection "Bitbucket"
    Then the response status is 202
    And the response field "$.status" is "ACCEPTED"
    When the forge deliveries are processed
    Then the story "Login" has the BRANCH link "feature/KAN-1-login" with state ACTIVE
    And the story "Login" has the BRANCH link "feature/KAN-1-login" by the user "tm"
    And the story "Login" has the COMMIT link "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" by the user "tm"
    And the story "Login" has the COMMIT link "c3d4e5f60718293a4b5c6d7e8f901234567890ab" by the unmatched author "Tom Laptop"
    And the task "Login API" has the COMMIT link "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" by the user "tm"
    And every delivery of the connection "Bitbucket" is DONE without payload
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Login}/dev-links"
    Then the response field "$[?(@.kind == 'BRANCH')].url" is "https://bitbucket.org/kanop-test/backend/branch/feature/KAN-1-login"
    And the response field "$[?(@.kind == 'BRANCH')].forge" is "BITBUCKET_CLOUD"
    And the response field "$[?(@.externalKey == 'c3d4e5f60718293a4b5c6d7e8f901234567890ab')].url" is "https://bitbucket.org/kanop-test/backend/commits/c3d4e5f60718293a4b5c6d7e8f901234567890ab"

  Scenario: Without a confirmed account the commits of a push are not attributed
    When Bitbucket sends the "repo:push" event "bitbucket/push.json" to the connection "Bitbucket"
    And the forge deliveries are processed
    Then the story "Login" has the COMMIT link "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" by the unmatched author "Tom Member"

  Scenario: The same body sent again is a duplicate, whatever its request UUID
    Given Bitbucket sends the "repo:push" event "bitbucket/push.json" to the connection "Bitbucket"
    When Bitbucket sends the "repo:push" event "bitbucket/push.json" to the connection "Bitbucket"
    Then the response status is 202
    And the response field "$.status" is "DUPLICATE"
    And the connection "Bitbucket" has 1 deliveries

  Scenario Outline: A delivery signed with another secret is refused
    When Bitbucket sends the "repo:push" event "bitbucket/push.json" to the connection "Bitbucket" signed with "<secret>"
    Then the response status is 401
    And the response field "$.code" is "UNAUTHENTICATED"
    And the connection "Bitbucket" has 0 deliveries

    Examples:
      | secret                       |
      | test-only-bitbucket-secret-2 |
      | test-only-webhook-secret-01  |

  Scenario: The GitHub signature header is not the one Bitbucket signs
    Given the client sends the header "X-Event-Key" with value "repo:push"
    And the client sends the header "X-Hub-Signature-256" with value "sha256=d55749884394099bd26e392036902316e0cc43b1c362fd3938a15a92d9dd5e14"
    When the client calls POST "/api/v1/scm/webhooks/{connection:KAN/Bitbucket}" with body
      """
      {"push": {"changes": []}}
      """
    Then the response status is 401

  Scenario: Events Kanop does not use are acknowledged and their body is kept as a duplicate key
    When Bitbucket sends the "repo:fork" event to the connection "Bitbucket" with the body
      """
      {"actor": {"account_id": "557058:4f1c2e3a-0b6d-4e8f-9a7b-1c2d3e4f5a6b"}, "repository": {"full_name": "kanop-test/backend"}, "fork": {"full_name": "tm-bb/backend"}}
      """
    Then the response status is 202
    And the response field "$.status" is "IGNORED"
    And the connection "Bitbucket" has 1 deliveries

  Scenario: A push of a branch and a tag gives one event per ref, and the tag links to its release
    When Bitbucket sends the "repo:push" event "bitbucket/push_branch_and_tag.json" to the connection "Bitbucket"
    Then the response status is 202
    And the response field "$.status" is "ACCEPTED"
    And the connection "Bitbucket" has 2 deliveries
    When the forge deliveries are processed
    Then the story "Login" has the COMMIT link "965621f0d1e2c3b4a5968778695a4b3c2d1e0f9a" by the unmatched author "Tom Member"
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags"
    Then the response body matches
      """
      [{"releaseName": "1.2.0", "name": "v1.2.0", "sha": "965621f0d1e2c3b4a5968778695a4b3c2d1e0f9a",
        "url": "https://bitbucket.org/kanop-test/backend/src/v1.2.0",
        "repositoryPath": "kanop-test/backend", "forge": "BITBUCKET_CLOUD"}]
      """
    When Bitbucket sends the "repo:push" event "bitbucket/push_branch_and_tag.json" to the connection "Bitbucket"
    Then the response field "$.status" is "DUPLICATE"
    When Bitbucket sends the "repo:push" event "bitbucket/push_tag_deleted.json" to the connection "Bitbucket"
    And the forge deliveries are processed
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags"
    Then the response field "$" has 0 items

  Scenario: A deleted branch is marked deleted
    Given Bitbucket sends the "repo:push" event "bitbucket/push.json" to the connection "Bitbucket"
    And the forge deliveries are processed
    When Bitbucket sends the "repo:push" event "bitbucket/push_deleted.json" to the connection "Bitbucket"
    And the forge deliveries are processed
    Then the story "Login" has the BRANCH link "feature/KAN-1-login" with state DELETED

  Scenario: A pull request is linked, then merged, and verified once its author's account is confirmed
    When Bitbucket sends the "pullrequest:created" event "bitbucket/pullrequest_created.json" to the connection "Bitbucket"
    And the forge deliveries are processed
    Then the story "Login" has the REVIEW link "4" with state OPEN
    Given "tm" has the BITBUCKET_CLOUD account "tm-bb" with id "557058:4f1c2e3a-0b6d-4e8f-9a7b-1c2d3e4f5a6b" on the connection "Bitbucket" confirmed by "sm"
    When Bitbucket sends the "pullrequest:fulfilled" event "bitbucket/pullrequest_fulfilled.json" to the connection "Bitbucket"
    And the forge deliveries are processed
    Then the story "Login" has the REVIEW link "4" with state MERGED
    And the story "Login" has the REVIEW link "4" by the user "tm"
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Login}/dev-links"
    Then the response field "$[?(@.kind == 'REVIEW')].url" is "https://bitbucket.org/kanop-test/backend/pull-requests/4"
    And the response field "$[?(@.kind == 'REVIEW')].title" is "KAN-1 Login form"

  Scenario Outline: A declined or superseded pull request is closed
    When Bitbucket sends the "pullrequest:rejected" event to the connection "Bitbucket" with the body
      """
      {"actor": {"account_id": "557058:4f1c2e3a-0b6d-4e8f-9a7b-1c2d3e4f5a6b", "nickname": "tm-bb"},
       "repository": {"full_name": "kanop-test/backend"},
       "pullrequest": {"id": 5, "title": "KAN-1 Second try", "state": "<state>",
        "source": {"branch": {"name": "feature/KAN-1-retry"}}, "destination": {"branch": {"name": "main"}},
        "links": {"html": {"href": "https://bitbucket.org/kanop-test/backend/pull-requests/5"}}}}
      """
    And the forge deliveries are processed
    Then the story "Login" has the REVIEW link "5" with state CLOSED

    Examples:
      | state      |
      | DECLINED   |
      | SUPERSEDED |

  Scenario: A build status shows on the commit link, a later state replaces the earlier one
    Given Bitbucket sends the "repo:push" event "bitbucket/push.json" to the connection "Bitbucket"
    And the forge deliveries are processed
    When Bitbucket sends the "repo:commit_status_created" event "bitbucket/commit_status.json" to the connection "Bitbucket"
    Then the response status is 202
    And the response field "$.status" is "ACCEPTED"
    When the forge deliveries are processed
    And the client is logged in as "tm"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response body matches
      """
      [{"kind": "COMMIT", "externalKey": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "forge": "BITBUCKET_CLOUD",
        "ci": {"status": "RUNNING", "url": "https://ci.example.test/builds/KAN/BUILD-7"}}]
      """
    When Bitbucket sends the "repo:commit_status_updated" event to the connection "Bitbucket" with the body
      """
      {"repository": {"full_name": "kanop-test/backend"},
       "commit_status": {"key": "pipelines", "state": "FAILED", "url": "https://ci.example.test/builds/KAN/BUILD-7",
        "updated_on": "2026-11-23T08:20:00.000000+00:00",
        "links": {"commit": {"href": "https://api.bitbucket.org/2.0/repositories/kanop-test/backend/commit/a1b2c3d4e5f60718293a4b5c6d7e8f9012345678"}}}}
      """
    And the forge deliveries are processed
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response field "$[0].ci.status" is "FAILED"
    And 1 CI statuses are stored

  Scenario Outline: Bitbucket build states map to the CI statuses
    Given Bitbucket sends the "repo:push" event "bitbucket/push.json" to the connection "Bitbucket"
    And the forge deliveries are processed
    When Bitbucket sends the "repo:commit_status_created" event to the connection "Bitbucket" with the body
      """
      {"repository": {"full_name": "kanop-test/backend"},
       "commit_status": {"key": "ci-<state>", "state": "<state>", "url": "https://ci.example.test/1",
        "updated_on": "2026-11-23T08:20:00.000000+00:00",
        "links": {"commit": {"href": "https://api.bitbucket.org/2.0/repositories/kanop-test/backend/commit/a1b2c3d4e5f60718293a4b5c6d7e8f9012345678"}}}}
      """
    And the forge deliveries are processed
    And the client is logged in as "tm"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response field "$[0].ci.status" is "<status>"

    Examples:
      | state      | status    |
      | INPROGRESS | RUNNING   |
      | SUCCESSFUL | SUCCESS   |
      | FAILED     | FAILED    |
      | STOPPED    | CANCELLED |

  Scenario: A member links their Bitbucket account by its Atlassian account id, looked up on the forge
    Given the forge answers 200 to GET "/2.0/users/557058:4f1c2e3a-0b6d-4e8f-9a7b-1c2d3e4f5a6b" with
      """
      {"type": "user", "display_name": "Tom Member", "nickname": "tm-bb",
       "account_id": "557058:4f1c2e3a-0b6d-4e8f-9a7b-1c2d3e4f5a6b", "uuid": "{0d6c9a1e-2b3f-4c5d-8e9f-1c2d3e4f5a6b}"}
      """
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/me/forge-accounts/{connection:KAN/Bitbucket}" with body
      """
      {"login": "557058:4f1c2e3a-0b6d-4e8f-9a7b-1c2d3e4f5a6b"}
      """
    Then the response status is 200
    And the response body matches
      """
      {"connectionName": "Bitbucket", "forge": "BITBUCKET_CLOUD", "account": {"login": "tm-bb", "confirmed": false}}
      """
    Given the forge answers 404 to GET "/2.0/users/557058:00000000-0000-0000-0000-000000000000" with
      """
      {"type": "error", "error": {"message": "557058:00000000-0000-0000-0000-000000000000 not found"}}
      """
    When the client calls PUT "/api/v1/me/forge-accounts/{connection:KAN/Bitbucket}" with body
      """
      {"login": "557058:00000000-0000-0000-0000-000000000000"}
      """
    Then the response status is 422
    And the response field "$.code" is "SCM_FORGE_ACCOUNT_NOT_FOUND"

  Scenario: A branch is created from the default branch's head commit, an existing one is reported
    Given the forge answers 200 to GET "/2.0/repositories/kanop-test/backend/refs/branches/main" with
      """
      {"type": "branch", "name": "main", "target": {"type": "commit", "hash": "e0d0c2041e09746be5ce4b55067d5a8e3098c843"}}
      """
    And the forge answers 201 to POST "/2.0/repositories/kanop-test/backend/refs/branches" with
      """
      {"type": "branch", "name": "feature/KAN-1-login", "target": {"hash": "e0d0c2041e09746be5ce4b55067d5a8e3098c843"}}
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
        "url": "https://forge.example.test/kanop-test/backend/branch/feature/KAN-1-login", "status": "CREATED", "code": null}]
      """
    And the forge received POST "/2.0/repositories/kanop-test/backend/refs/branches" with the body
      """
      {"name": "feature/KAN-1-login", "target": {"hash": "e0d0c2041e09746be5ce4b55067d5a8e3098c843"}}
      """
    Given the forge answers 400 to POST "/2.0/repositories/kanop-test/backend/refs/branches" with
      """
      {"type": "error", "error": {"message": "BRANCH_ALREADY_EXISTS"}}
      """
    And the forge answers 200 to GET "/2.0/repositories/kanop-test/backend/refs/branches/feature/KAN-1-login" with
      """
      {"type": "branch", "name": "feature/KAN-1-login", "target": {"hash": "e0d0c2041e09746be5ce4b55067d5a8e3098c843"}}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/scm/branches" with body
      """
      {}
      """
    Then the response field "$[0].status" is "EXISTS"

  Scenario: The first link of a pull request to a story is commented when the project asks for it
    Given the client is logged in as "po"
    And the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}", "closingKeywords": [], "commentOnReviews": true}
      """
    And the forge answers 201 to POST "/2.0/repositories/kanop-test/backend/pullrequests/4/comments" with
      """
      {"type": "pullrequest_comment", "id": 1}
      """
    When Bitbucket sends the "pullrequest:created" event "bitbucket/pullrequest_created.json" to the connection "Bitbucket"
    And the forge deliveries are processed
    Then the forge receives POST "/2.0/repositories/kanop-test/backend/pullrequests/4/comments" with the body
      """
      {"content": {"raw": "Linked to Kanop:
- [KAN-1](http://localhost:8080/projects/{project:KAN}/backlog?story={story:Login})
"}}
      """

  Scenario: Importing issues from Bitbucket Cloud is not supported
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories/{repository:kanop-test/backend}/issues"
    Then the response status is 409
    And the response field "$.code" is "ISSUE_IMPORT_UNSUPPORTED"
