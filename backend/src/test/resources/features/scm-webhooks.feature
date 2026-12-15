Feature: Forge webhooks and development links

  Recorded GitHub and GitLab payloads (src/test/resources/scm/) signed in the steps with the
  connection's test secret. Links are written asynchronously after the webhook is accepted.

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
    And the story "Signup" exists in project "KAN" created by "po" with state ACCEPTED
    And the task "Login API" exists in the story "Login" with state TODO and estimation 3
    And the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-github-secret-0001"
    And the repository "octo-org/backend" is linked to the connection "GitHub"
    And the project "KAN" has a GITLAB connection "GitLab" with the webhook secret "whsec_dGVzdC1vbmx5LWdpdGxhYi1zaWduaW5nLWtleS0wMDAx"
    And the repository "kanop-group/frontend" is linked to the connection "GitLab"

  Scenario: A GitHub push links its branch and the commits that reference stories and tasks
    When GitHub sends the "push" event "push.json" to the connection "GitHub" as delivery "gh-push-1"
    Then the response status is 202
    And the response field "$.status" is "ACCEPTED"
    When the forge deliveries are processed
    Then the story "Login" has 3 dev links
    And the story "Login" has the BRANCH link "feature/KAN-1-login" with state ACTIVE
    And the story "Login" has the COMMIT link "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" by the user "tm"
    And the story "Login" has the COMMIT link "c3d4e5f60718293a4b5c6d7e8f901234567890ab" by the unmatched author "Tom Laptop"
    And the task "Login API" has 1 dev links
    And the task "Login API" has the COMMIT link "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" by the user "tm"
    And the story "Signup" has 1 dev links
    And the story "Signup" has the COMMIT link "e5f60718293a4b5c6d7e8f901234567890abcdef" by the unmatched author "Olga Outsider"
    And every delivery of the connection "GitHub" is DONE without payload

  Scenario: Members read the development links of a story and of a task
    Given GitHub sends the "push" event "push.json" to the connection "GitHub" as delivery "gh-push-1"
    And the forge deliveries are processed
    And the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Login}/dev-links"
    Then the response status is 200
    And the response field "$" has 4 items
    And the response field "$[0].kind" is "BRANCH"
    And the response field "$[0].title" is "feature/KAN-1-login"
    And the response field "$[0].url" is "https://github.com/octo-org/backend/tree/feature/KAN-1-login"
    And the response field "$[0].repositoryPath" is "octo-org/backend"
    And the response field "$[0].forge" is "GITHUB"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response status is 200
    And the response body matches
      """
      [{"kind": "COMMIT", "externalKey": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "title": "KAN-1 Add the login form",
        "url": "https://github.com/octo-org/backend/commit/a1b2c3d4e5f60718293a4b5c6d7e8f9012345678",
        "state": null, "authorName": "Tom Member", "author": {"username": "tm"}, "occurredAt": "2026-11-10T08:15:00Z",
        "storyId": null, "repositoryPath": "octo-org/backend", "forge": "GITHUB"}]
      """

  Scenario: Links whose author is not matched to a project member are marked unverified
    Given GitHub sends the "push" event "push.json" to the connection "GitHub" as delivery "gh-push-1"
    And GitHub sends the "pull_request" event "pull_request_opened.json" to the connection "GitHub" as delivery "gh-pr-1"
    And the forge deliveries are processed
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Login}/dev-links"
    Then the response status is 200
    And the response body matches
      """
      [{"kind": "BRANCH", "externalKey": "feature/KAN-1-login", "authorName": "tm-gh", "author": {"username": "tm"}, "verified": true},
       {"kind": "COMMIT", "externalKey": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "verified": true},
       {"kind": "COMMIT", "externalKey": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "verified": true},
       {"kind": "COMMIT", "externalKey": "c3d4e5f60718293a4b5c6d7e8f901234567890ab", "author": null, "verified": false},
       {"kind": "REVIEW", "externalKey": "7", "authorName": "tm-gh", "author": null, "verified": false}]
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Signup}/dev-links"
    Then the response body matches
      """
      [{"kind": "COMMIT", "authorName": "Olga Outsider", "author": null, "verified": false}]
      """

  Scenario: A GitLab branch is verified by its pusher, a commit of another author is not
    When GitLab sends "push.json" to the connection "GitLab" as delivery "gl-push-1" signed with its signing token
    And the forge deliveries are processed
    Then the task "Login API" has the BRANCH link "KAN-T1-api" by the user "tm"
    And the story "Login" has the COMMIT link "da1560886d4f094c3e6c9ef40349f7d38b5d27d7" by the unmatched author "Sam Master"
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response body matches
      """
      [{"kind": "BRANCH", "externalKey": "KAN-T1-api", "authorName": "Tom Member", "verified": true},
       {"kind": "COMMIT", "externalKey": "b6568db1bc1dcd7f8b4d5a946b0b91f9dacd7327", "verified": true}]
      """

  Scenario: A branch pushed by an account Kanop cannot match stays unverified until a member pushes to it
    When GitHub sends the "push" event to the connection "GitHub" as delivery "gh-out-branch-1" with the body
      """
      {"ref": "refs/heads/feature/KAN-1-login", "before": "0000000000000000000000000000000000000000",
       "after": "6113728f27ae82c7b1a177c8d03f9e96e0adf246", "created": true, "deleted": false, "commits": [],
       "head_commit": {"id": "6113728f27ae82c7b1a177c8d03f9e96e0adf246", "message": "Base",
        "author": {"name": "Tom Member", "email": "tm@example.org", "username": "tm-gh"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "pusher": {"name": "out-gh", "email": "tm@example.org"},
       "sender": {"login": "out-gh", "id": 42, "type": "User"}}
      """
    And the forge deliveries are processed
    Then the story "Login" has the BRANCH link "feature/KAN-1-login" by the unmatched author "out-gh"
    When GitHub sends the "push" event "push.json" to the connection "GitHub" as delivery "gh-push-1"
    And the forge deliveries are processed
    Then the story "Login" has the BRANCH link "feature/KAN-1-login" by the user "tm"

  Scenario Outline: Development links are read by project members only
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Login}/dev-links"
    Then the response status is <status>

    Examples:
      | user  | status |
      | tm    | 200    |
      | sh    | 200    |
      | alice | 200    |
      | out   | 404    |

  Scenario: Unknown stories and tasks are not found
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/999999/dev-links"
    Then the response status is 404
    And the response field "$.code" is "STORY_NOT_FOUND"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/999999/dev-links"
    Then the response status is 404
    And the response field "$.code" is "TASK_NOT_FOUND"

  Scenario: An anonymous client cannot read development links
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Login}/dev-links"
    Then the response status is 401

  Scenario: A pull request is linked through its source branch and keeps its merged state
    When GitHub sends the "pull_request" event "pull_request_opened.json" to the connection "GitHub" as delivery "gh-pr-1"
    And the forge deliveries are processed
    Then the story "Login" has the REVIEW link "7" with state OPEN
    And the story "Login" has the REVIEW link "7" by the unmatched author "tm-gh"
    When GitHub sends the "pull_request" event "pull_request_merged.json" to the connection "GitHub" as delivery "gh-pr-2"
    And the forge deliveries are processed
    Then the story "Login" has the REVIEW link "7" with state MERGED
    When GitHub sends the "pull_request" event "pull_request_opened.json" to the connection "GitHub" as delivery "gh-pr-3"
    And the forge deliveries are processed
    Then the story "Login" has the REVIEW link "7" with state MERGED
    And the story "Login" has 1 dev links

  Scenario: The first link of a pull request to a story is commented once when the project asks for it
    Given the client is logged in as "po"
    And the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}", "closingKeywords": [], "commentOnReviews": true}
      """
    And the forge answers 201 to POST "/api/v3/repos/octo-org/backend/issues/7/comments" with
      """
      {"id": 1}
      """
    When GitHub sends the "pull_request" event "pull_request_opened.json" to the connection "GitHub" as delivery "gh-pr-1"
    And the forge deliveries are processed
    Then the forge receives POST "/api/v3/repos/octo-org/backend/issues/7/comments" with the body
      """
      {"body": "Linked to Kanop:\n- [KAN-1](http://localhost:8080/projects/{project:KAN}/backlog?story={story:Login})\n"}
      """
    When GitHub sends the "pull_request" event "pull_request_merged.json" to the connection "GitHub" as delivery "gh-pr-2"
    And GitHub sends the "pull_request" event "pull_request_opened.json" to the connection "GitHub" as delivery "gh-pr-3"
    And the forge deliveries are processed
    Then the story "Login" has the REVIEW link "7" with state MERGED
    And the forge received 1 POST "/api/v3/repos/octo-org/backend/issues/7/comments"

  Scenario: The review comment names the product of the branding
    Given the branding folder holds the product name "Acme Boards"
    And Kanop starts with the branding folder
    And the client is logged in as "po"
    And the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}", "closingKeywords": [], "commentOnReviews": true}
      """
    And the forge answers 201 to POST "/api/v3/repos/octo-org/backend/issues/7/comments" with
      """
      {"id": 1}
      """
    When GitHub sends the "pull_request" event "pull_request_opened.json" to the connection "GitHub" as delivery "gh-pr-1"
    And the forge deliveries are processed
    Then the forge receives POST "/api/v3/repos/octo-org/backend/issues/7/comments" with the body
      """
      {"body": "Linked to Acme Boards:\n- [KAN-1](http://localhost:8080/projects/{project:KAN}/backlog?story={story:Login})\n"}
      """

  Scenario: A pull request from a non-member gets the reference and the link of a private story, never its name
    Given the project "KAN" is private
    And the client is logged in as "po"
    And the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}", "closingKeywords": [], "commentOnReviews": true}
      """
    And the forge answers 201 to POST "/api/v3/repos/octo-org/backend/issues/12/comments" with
      """
      {"id": 1}
      """
    When GitHub sends the "pull_request" event to the connection "GitHub" as delivery "gh-fork-1" with the body
      """
      {"action": "opened", "number": 12,
       "pull_request": {"number": 12, "state": "open", "title": "KAN-1", "merged": false,
        "html_url": "https://github.com/octo-org/backend/pull/12",
        "user": {"login": "out-gh", "id": 42, "type": "User"},
        "created_at": "2026-11-10T10:00:00Z", "updated_at": "2026-11-10T10:00:00Z",
        "head": {"label": "out-gh:patch-1", "ref": "patch-1", "sha": "0718293a4b5c6d7e8f901234567890abcdef0012",
         "repo": {"full_name": "out-gh/backend"}},
        "base": {"label": "octo-org:main", "ref": "main", "sha": "6113728f27ae82c7b1a177c8d03f9e96e0adf246"}},
       "repository": {"full_name": "octo-org/backend", "private": false, "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "out-gh", "id": 42, "type": "User"}}
      """
    Then the response status is 202
    When the forge deliveries are processed
    Then the forge receives POST "/api/v3/repos/octo-org/backend/issues/12/comments" with the body
      """
      {"body": "Linked to Kanop:\n- [KAN-1](http://localhost:8080/projects/{project:KAN}/backlog?story={story:Login})\n"}
      """
    And the forge received POST "/api/v3/repos/octo-org/backend/issues/12/comments" with a body not containing "Login"
    And the story "Login" has the REVIEW link "12" by the unmatched author "out-gh"

  Scenario: Reviews are not commented by default
    When GitHub sends the "pull_request" event "pull_request_opened.json" to the connection "GitHub" as delivery "gh-pr-1"
    And the forge deliveries are processed
    Then the story "Login" has the REVIEW link "7" with state OPEN
    And the forge received 0 POST "/api/v3/repos/octo-org/backend/issues/7/comments"

  Scenario: A review linked to a task only is not commented
    Given the client is logged in as "po"
    And the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}", "closingKeywords": [], "commentOnReviews": true}
      """
    When GitLab sends "merge_request_merged.json" to the connection "GitLab" as delivery "gl-mr-1" signed with its signing token
    And the forge deliveries are processed
    Then the task "Login API" has the REVIEW link "3" with state MERGED
    And the forge received 0 POST "/api/v4/projects/kanop-group%2Ffrontend/merge_requests/3/notes"

  Scenario: A deleted branch keeps its link with the DELETED state
    Given GitHub sends the "push" event "push.json" to the connection "GitHub" as delivery "gh-push-1"
    When GitHub sends the "delete" event "delete_branch.json" to the connection "GitHub" as delivery "gh-delete-1"
    And the forge deliveries are processed
    Then the story "Login" has the BRANCH link "feature/KAN-1-login" with state DELETED

  Scenario: A redelivered GitHub delivery id is acknowledged once
    When GitHub sends the "push" event "push.json" to the connection "GitHub" as delivery "gh-push-1"
    Then the response field "$.status" is "ACCEPTED"
    When GitHub sends the "push" event "push.json" to the connection "GitHub" as delivery "gh-push-1"
    Then the response status is 202
    And the response field "$.status" is "DUPLICATE"
    When the forge deliveries are processed
    Then the connection "GitHub" has 1 deliveries
    And the story "Login" has 3 dev links

  Scenario: A replay under a new delivery id is a duplicate, the GitHub delivery header is not signed
    When GitHub sends the "push" event "push.json" to the connection "GitHub" as delivery "gh-push-1"
    And GitHub sends the "push" event "push.json" to the connection "GitHub" as delivery "gh-push-2"
    Then the response field "$.status" is "DUPLICATE"
    When the forge deliveries are processed
    Then the connection "GitHub" has 1 deliveries
    And the story "Login" has 3 dev links

  Scenario: A commit under a member's address pushed by another account is not attributed to the member
    When GitHub sends the "push" event to the connection "GitHub" as delivery "gh-spoof-1" with the body
      """
      {"ref": "refs/heads/main", "before": "1111111111111111111111111111111111111111", "after": "5555555555555555555555555555555555555555",
       "created": false, "deleted": false,
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "out-gh", "id": 42, "type": "User"},
       "commits": [
         {"id": "5555555555555555555555555555555555555555", "message": "KAN-1 login tweak", "timestamp": "2026-11-10T10:00:00Z",
          "url": "https://github.com/octo-org/backend/commit/5555", "author": {"name": "Tom Member", "email": "tm@example.org", "username": "tm-gh"}}]}
      """
    And the forge deliveries are processed
    Then the story "Login" has the COMMIT link "5555555555555555555555555555555555555555" by the unmatched author "Tom Member"

  Scenario: A bad GitHub signature is refused without detail
    When GitHub sends the "push" event "push.json" to the connection "GitHub" as delivery "gh-push-1" signed with "test-only-wrong-secret-0001"
    Then the response status is 401
    And the response field "$.code" is "UNAUTHENTICATED"
    And the response field "$.message" is "Authentication failed"
    And the connection "GitHub" has 0 deliveries

  Scenario: A GitHub delivery without signature is refused
    When GitHub sends the "push" event "push.json" without signature to the connection "GitHub"
    Then the response status is 401
    And the connection "GitHub" has 0 deliveries

  Scenario: A GitHub connection secret does not authenticate another connection
    When GitHub sends the "push" event "push.json" to the connection "GitLab" as delivery "gh-push-1" signed with "test-only-github-secret-0001"
    Then the response status is 401

  Scenario: An unknown connection is refused like a bad signature
    When GitHub sends the "push" event "push.json" to an unknown connection
    Then the response status is 401
    And the response field "$.code" is "UNAUTHENTICATED"
    And the response field "$.message" is "Authentication failed"

  Scenario: A body over 1 MB is refused
    When GitHub sends a signed body of 1048577 bytes to the connection "GitHub"
    Then the response status is 413
    And the response field "$.code" is "PAYLOAD_TOO_LARGE"
    And the connection "GitHub" has 0 deliveries

  Scenario: A body of exactly 1 MB is accepted and ignored as a ping
    When GitHub sends a signed body of 1048576 bytes to the connection "GitHub"
    Then the response status is 202
    And the response field "$.status" is "IGNORED"

  Scenario: Events Kanop does not use are acknowledged and ignored, their body hash kept
    When GitHub sends the "ping" event "ping.json" to the connection "GitHub" as delivery "gh-ping-1"
    Then the response status is 202
    And the response field "$.status" is "IGNORED"
    And the connection "GitHub" has 1 deliveries
    And every delivery of the connection "GitHub" is DONE without payload

  Scenario: A signed body of an unused event replayed under another event header is a duplicate
    When GitHub sends the "pull_request_review" event to the connection "GitHub" as delivery "gh-review-1" with the body
      """
      {"action": "submitted", "review": {"id": 1, "state": "approved"},
       "pull_request": {"number": 7, "title": "KAN-1 Login form", "state": "open", "merged": false,
         "html_url": "https://github.com/octo-org/backend/pull/7", "user": {"login": "out-gh", "id": 99},
         "head": {"ref": "feature/KAN-1-login", "sha": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678"}, "base": {"ref": "main"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"}}
      """
    Then the response field "$.status" is "IGNORED"
    When GitHub sends the "pull_request" event to the connection "GitHub" as delivery "gh-review-2" with the body
      """
      {"action": "submitted", "review": {"id": 1, "state": "approved"},
       "pull_request": {"number": 7, "title": "KAN-1 Login form", "state": "open", "merged": false,
         "html_url": "https://github.com/octo-org/backend/pull/7", "user": {"login": "out-gh", "id": 99},
         "head": {"ref": "feature/KAN-1-login", "sha": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678"}, "base": {"ref": "main"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"}}
      """
    Then the response status is 202
    And the response field "$.status" is "DUPLICATE"
    And the story "Login" has 0 dev links

  Scenario: A repository that is not linked is ignored
    Given the client is logged in as "po"
    And the client calls DELETE "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}"
    When GitHub sends the "push" event "push.json" to the connection "GitHub" as delivery "gh-push-1"
    Then the response status is 202
    And the response field "$.status" is "IGNORED"
    And the connection "GitHub" has 0 deliveries

  Scenario: A GitLab push signed with the signing token links the task branch and the commits
    When GitLab sends "push.json" to the connection "GitLab" as delivery "gl-push-1" signed with its signing token
    Then the response status is 202
    And the response field "$.status" is "ACCEPTED"
    When the forge deliveries are processed
    Then the task "Login API" has 2 dev links
    And the task "Login API" has the BRANCH link "KAN-T1-api" with state ACTIVE
    And the task "Login API" has the COMMIT link "b6568db1bc1dcd7f8b4d5a946b0b91f9dacd7327" by the user "tm"
    And the story "Login" has 1 dev links
    And the story "Login" has the COMMIT link "da1560886d4f094c3e6c9ef40349f7d38b5d27d7" by the unmatched author "Sam Master"

  Scenario: A GitLab tag push is accepted and creates no link
    When GitLab sends "tag_push.json" to the connection "GitLab" as delivery "gl-tag-1" signed with its signing token
    Then the response status is 202
    When the forge deliveries are processed
    Then the story "Login" has 0 dev links
    And every delivery of the connection "GitLab" is DONE without payload

  Scenario: A merged GitLab merge request is linked through its source branch
    When GitLab sends "merge_request_merged.json" to the connection "GitLab" as delivery "gl-mr-1" signed with its signing token
    And the forge deliveries are processed
    Then the task "Login API" has the REVIEW link "3" with state MERGED

  Scenario: A GitLab signature older than five minutes is refused
    When GitLab sends "push.json" to the connection "GitLab" as delivery "gl-push-1" signed with its signing token 360 seconds ago
    Then the response status is 401
    And the connection "GitLab" has 0 deliveries

  Scenario: A GitLab signature from the future beyond the tolerance is refused
    When GitLab sends "push.json" to the connection "GitLab" as delivery "gl-push-1" signed with its signing token -400 seconds ago
    Then the response status is 401

  Scenario: A GitLab signature within the tolerance is accepted
    When GitLab sends "push.json" to the connection "GitLab" as delivery "gl-push-1" signed with its signing token 240 seconds ago
    Then the response status is 202

  Scenario: A replayed GitLab delivery is acknowledged once
    When GitLab sends "push.json" to the connection "GitLab" as delivery "gl-push-1" signed with its signing token
    And GitLab sends "push.json" to the connection "GitLab" as delivery "gl-push-1" signed with its signing token
    Then the response field "$.status" is "DUPLICATE"
    And the connection "GitLab" has 1 deliveries

  Scenario: A connection with a signing token refuses the secret-token form
    When GitLab sends "push.json" to the connection "GitLab" as delivery "gl-push-1" with the secret token "whsec_dGVzdC1vbmx5LWdpdGxhYi1zaWduaW5nLWtleS0wMDAx"
    Then the response status is 401

  Scenario: A GitLab secret token is compared when no signature is sent
    Given the project "KAN" has a GITLAB connection "Legacy GitLab" with the webhook secret "test-only-gitlab-token-0001"
    And the repository "kanop-group/frontend" is linked to the connection "Legacy GitLab"
    When GitLab sends "push.json" to the connection "Legacy GitLab" as delivery "gl-legacy-1" with the secret token "test-only-gitlab-token-0001"
    Then the response status is 202
    When GitLab sends "push.json" to the connection "Legacy GitLab" as delivery "gl-legacy-2" with the secret token "test-only-gitlab-token-0002"
    Then the response status is 401
    When the forge deliveries are processed
    Then the connection "Legacy GitLab" has 1 deliveries
    And the task "Login API" has 2 dev links

  Scenario: With a secret token a replay under a new event id is a duplicate
    Given the project "KAN" has a GITLAB connection "Legacy GitLab" with the webhook secret "test-only-gitlab-token-0001"
    And the repository "kanop-group/frontend" is linked to the connection "Legacy GitLab"
    When GitLab sends "push.json" to the connection "Legacy GitLab" as delivery "gl-legacy-1" with the secret token "test-only-gitlab-token-0001"
    And GitLab sends "push.json" to the connection "Legacy GitLab" as delivery "gl-legacy-2" with the secret token "test-only-gitlab-token-0001"
    Then the response field "$.status" is "DUPLICATE"
    And the connection "Legacy GitLab" has 1 deliveries

  Scenario: References follow the project's custom pattern
    Given the client is logged in as "po"
    And the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"prefix": "WEB", "storyPattern": "{prefix}#{uid}", "taskPattern": "{prefix}#T{uid}", "closingKeywords": []}
      """
    When GitHub sends the "push" event to the connection "GitHub" as delivery "gh-custom-1" with the body
      """
      {"ref": "refs/heads/main", "before": "1111111111111111111111111111111111111111", "after": "2222222222222222222222222222222222222222",
       "created": false, "deleted": false,
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "commits": [
         {"id": "3333333333333333333333333333333333333333", "message": "web#2 signup page", "timestamp": "2026-11-10T09:00:00Z",
          "url": "https://github.com/octo-org/backend/commit/3333", "author": {"name": "Tom Member", "email": "tm@example.org", "username": "tm-gh"}},
         {"id": "4444444444444444444444444444444444444444", "message": "WEB#T1 and the old KAN-1 format", "timestamp": "2026-11-10T09:05:00Z",
          "url": "javascript:alert(1)", "author": {"name": "Tom Member", "email": "tm@example.org", "username": "tm-gh"}}]}
      """
    And the forge deliveries are processed
    Then the story "Signup" has 1 dev links
    And the task "Login API" has 1 dev links
    And the story "Login" has 0 dev links
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response field "$[0].url" is null

  Scenario: An archived project ignores deliveries
    Given the project "KAN" is archived
    When GitHub sends the "push" event "push.json" to the connection "GitHub" as delivery "gh-push-1"
    Then the response status is 202
    And the response field "$.status" is "IGNORED"

  Scenario: A signed body replayed after the payload retention is still a duplicate
    Given the clock is at "2026-11-20T06:00:00Z"
    And GitHub sends the "push" event "push.json" to the connection "GitHub" as delivery "gh-old-1"
    And the forge deliveries are processed
    When 31 days pass
    And the forge delivery purge runs
    And GitHub sends the "push" event "push.json" to the connection "GitHub" as delivery "gh-old-2"
    Then the response status is 202
    And the response field "$.status" is "DUPLICATE"
    And the connection "GitHub" has 1 deliveries
    And every delivery of the connection "GitHub" is DONE without payload

  Scenario: A failed delivery loses its payload after the payload retention and keeps its hash for a year
    Given the clock is at "2026-11-20T06:00:00Z"
    And GitHub sends the "push" event "push.json" to the connection "GitHub" as delivery "gh-failed-1"
    And the delivery of the connection "GitHub" has FAILED with its payload
    When 31 days pass
    And the forge delivery purge runs
    Then the connection "GitHub" has 1 deliveries
    And no delivery of the connection "GitHub" keeps a payload
    When 335 days pass
    And the forge delivery purge runs
    Then the connection "GitHub" has 0 deliveries
