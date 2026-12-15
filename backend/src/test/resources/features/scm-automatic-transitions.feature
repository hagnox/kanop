Feature: Automatic transitions from forge events

  The rules are the forge automation app: the background enables it in the project (see
  forge-automation-app.feature for the app being off). A project opts in to each rule (all off by default). Only a verified link (an author the forge vouches
  for, or a confirmed forge account, who is a member) moves an item, with that author's own rights, and
  a move the state machine or the author's rights refuse is skipped. Each move is recorded in the
  history with the forge event as its cause.

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "tm2" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "tm2" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "po" with state ACCEPTED
    And the story "Signup" exists in project "KAN" created by "po" with state ACCEPTED
    And the story "Login" is started in the sprint "S1"
    And the task "Login API" exists in the story "Login" with state TODO and estimation 3
    And the task "Login UI" exists in the story "Login" with state TODO and estimation 2
    And the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-github-secret-0001"
    And the repository "octo-org/backend" is linked to the connection "GitHub" with default branch "main"
    And "tm" has the GITHUB account "tm-gh" with id "1234567" on the connection "GitHub" confirmed by "po"
    And "sh" has the GITHUB account "sh-gh" with id "7777777" on the connection "GitHub" confirmed by "po"
    And the app "forge-automation" is enabled in the project "KAN"

  Scenario: The rules are all off by default
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/rules"
    Then the response status is 200
    And the response body matches
      """
      {"startStoryOnBranch": false, "closeTasksOnMerge": false, "closeTaskOnClosingCommit": false,
       "closeStoryOnMerge": false}
      """

  Scenario: The Scrum Master turns rules on and off, only the given rules change
    Given the client is logged in as "sm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/rules" with body
      """
      {"closeTasksOnMerge": true, "closeTaskOnClosingCommit": true}
      """
    Then the response status is 200
    And the response body matches
      """
      {"startStoryOnBranch": false, "closeTasksOnMerge": true, "closeTaskOnClosingCommit": true,
       "closeStoryOnMerge": false}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/rules" with body
      """
      {"closeTasksOnMerge": false, "closeStoryOnMerge": true}
      """
    Then the response body matches
      """
      {"startStoryOnBranch": false, "closeTasksOnMerge": false, "closeTaskOnClosingCommit": true,
       "closeStoryOnMerge": true}
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/rules"
    Then the response field "$.closeStoryOnMerge" is true
    And the response field "$.closeTaskOnClosingCommit" is true
    And the response field "$.closeTasksOnMerge" is false

  Scenario: A Scrum project cannot turn on the branch rule, which only applies to Kanban
    Given the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/rules" with body
      """
      {"startStoryOnBranch": true, "closeTasksOnMerge": true}
      """
    Then the response status is 409
    And the response field "$.code" is "PROJECT_TYPE_MISMATCH"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/rules"
    Then the response field "$.startStoryOnBranch" is false
    And the response field "$.closeTasksOnMerge" is false
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/rules" with body
      """
      {"startStoryOnBranch": false, "closeTasksOnMerge": true}
      """
    Then the response status is 200
    And the response field "$.closeTasksOnMerge" is true

  Scenario: The branch rule turned on in Kanban is kept through a switch to Scrum and back
    Given the project "KAN" is of type KANBAN
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/rules" with body
      """
      {"startStoryOnBranch": true}
      """
    Then the response status is 200
    Given the project "KAN" is of type SCRUM
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/rules" with body
      """
      {"closeStoryOnMerge": true}
      """
    Then the response status is 200
    And the response field "$.startStoryOnBranch" is true
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/rules" with body
      """
      {"startStoryOnBranch": true}
      """
    Then the response status is 409
    Given the project "KAN" is of type KANBAN
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/rules"
    Then the response field "$.startStoryOnBranch" is true

  Scenario: The rules keep the reference settings untouched
    Given the client is logged in as "po"
    And the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"prefix": "WEB", "storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}", "closingKeywords": ["fixes"],
       "commentOnReviews": true}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/rules" with body
      """
      {"closeStoryOnMerge": true}
      """
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/settings"
    Then the response body matches
      """
      {"prefix": "WEB", "closingKeywords": ["fixes"], "commentOnReviews": true}
      """

  Scenario Outline: Only the Product Owner and the Scrum Master see and change the rules
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/rules"
    Then the response status is <status>
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/rules" with body
      """
      {"closeTasksOnMerge": true}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: The rules of an archived project are readable but not editable
    Given the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/rules"
    Then the response status is 200
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/rules" with body
      """
      {"closeTasksOnMerge": true}
      """
    Then the response status is 403

  Scenario: An anonymous client cannot read the rules
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/rules"
    Then the response status is 401

  Scenario: With the rules off nothing moves
    Given the project "KAN" is of type KANBAN
    When GitHub sends the "push" event to the connection "GitHub" as delivery "gh-branch-1" with the body
      """
      {"ref": "refs/heads/feature/KAN-2-signup", "before": "0000000000000000000000000000000000000000",
       "after": "6113728f27ae82c7b1a177c8d03f9e96e0adf246", "created": true, "deleted": false, "commits": [],
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "pusher": {"name": "tm-gh"}, "sender": {"login": "tm-gh", "id": 1234567, "type": "User"}}
      """
    And GitHub sends the "push" event to the connection "GitHub" as delivery "gh-main-1" with the body
      """
      {"ref": "refs/heads/main", "before": "6113728f27ae82c7b1a177c8d03f9e96e0adf246",
       "after": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "created": false, "deleted": false,
       "commits": [{"id": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "message": "Fixes KAN-T2",
         "timestamp": "2026-11-10T09:15:00+01:00", "url": "https://github.com/octo-org/backend/commit/a1b2c3d4",
         "author": {"name": "Tom Member", "email": "tm@example.org", "username": "tm-gh"}}],
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "pusher": {"name": "tm-gh"}, "sender": {"login": "tm-gh", "id": 1234567, "type": "User"}}
      """
    And GitHub sends the "pull_request" event to the connection "GitHub" as delivery "gh-pr-1" with the body
      """
      {"action": "closed", "number": 12,
       "pull_request": {"number": 12, "state": "closed", "merged": true, "title": "KAN-2 and KAN-T1",
        "html_url": "https://github.com/octo-org/backend/pull/12", "updated_at": "2026-11-10T12:00:00Z",
        "user": {"login": "tm-gh", "id": 1234567}, "head": {"ref": "work"}, "base": {"ref": "main"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "po-gh", "id": 7654321}}
      """
    And the forge deliveries are processed
    Then the story "Signup" has the BRANCH link "feature/KAN-2-signup" by the user "tm"
    And the task "Login UI" has the COMMIT link "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" by the user "tm"
    And the task "Login API" has the REVIEW link "12" by the user "tm"
    And the story "Signup" has the state ACCEPTED
    And the task "Login API" has the state TODO
    And the task "Login UI" has the state TODO
    And every delivery of the connection "GitHub" is DONE without payload

  Scenario: A merged review from a verified author closes the referenced tasks
    Given the forge rules "closeTasksOnMerge" are on in the project "KAN"
    When GitHub sends the "pull_request" event to the connection "GitHub" as delivery "gh-pr-1" with the body
      """
      {"action": "opened", "number": 12,
       "pull_request": {"number": 12, "state": "open", "merged": false, "title": "Login API (KAN-T1)",
        "html_url": "https://github.com/octo-org/backend/pull/12", "updated_at": "2026-11-10T10:00:00Z",
        "user": {"login": "tm-gh", "id": 1234567}, "head": {"ref": "work"}, "base": {"ref": "main"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "tm-gh", "id": 1234567}}
      """
    And the forge deliveries are processed
    Then the task "Login API" has the state TODO
    When GitHub sends the "pull_request" event to the connection "GitHub" as delivery "gh-pr-2" with the body
      """
      {"action": "closed", "number": 12,
       "pull_request": {"number": 12, "state": "closed", "merged": true, "title": "Login API (KAN-T1)",
        "html_url": "https://github.com/octo-org/backend/pull/12", "updated_at": "2026-11-10T12:00:00Z",
        "user": {"login": "tm-gh", "id": 1234567}, "head": {"ref": "work"}, "base": {"ref": "main"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "po-gh", "id": 7654321}}
      """
    And the forge deliveries are processed
    Then the task "Login API" has the state DONE
    And the task "Login API" has the responsible "tm"
    And the task "Login UI" has the state TODO
    And the story "Login" has the state IN_PROGRESS
    Given the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/tasks/{task:Login API}/activities"
    Then the response status is 200
    And the response field "$[0].code" is "STATE"
    And the response body matches
      """
      [{"code": "STATE", "field": "state", "oldValue": "TODO", "newValue": "DONE", "user": {"username": "tm"},
        "cause": {"kind": "FORGE_REVIEW_MERGED", "label": "octo-org/backend #12"}}]
      """

  Scenario: Closing the last task of a story completes it, the forge event is the cause of both
    Given the forge rules "closeTasksOnMerge" are on in the project "KAN"
    When GitHub sends the "pull_request" event to the connection "GitHub" as delivery "gh-pr-1" with the body
      """
      {"action": "closed", "number": 12,
       "pull_request": {"number": 12, "state": "closed", "merged": true, "title": "KAN-T1 KAN-T2",
        "html_url": "https://github.com/octo-org/backend/pull/12", "updated_at": "2026-11-10T12:00:00Z",
        "user": {"login": "tm-gh", "id": 1234567}, "head": {"ref": "work"}, "base": {"ref": "main"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "po-gh", "id": 7654321}}
      """
    And the forge deliveries are processed
    Then the task "Login API" has the state DONE
    And the task "Login UI" has the state DONE
    And the story "Login" has the state DONE
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/activities"
    Then the response body matches
      """
      [{"code": "STATE", "oldValue": "IN_PROGRESS", "newValue": "DONE", "user": {"username": "tm"},
        "cause": {"kind": "FORGE_REVIEW_MERGED", "label": "octo-org/backend #12"}}]
      """

  Scenario: An unverified author's event changes nothing
    Given the forge rules "startStoryOnBranch,closeTasksOnMerge,closeTaskOnClosingCommit,closeStoryOnMerge" are on in the project "KAN"
    And the project "KAN" is of type KANBAN
    When GitHub sends the "push" event to the connection "GitHub" as delivery "gh-branch-1" with the body
      """
      {"ref": "refs/heads/feature/KAN-2-signup", "before": "0000000000000000000000000000000000000000",
       "after": "6113728f27ae82c7b1a177c8d03f9e96e0adf246", "created": true, "deleted": false, "commits": [],
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "pusher": {"name": "out-gh"}, "sender": {"login": "out-gh", "id": 42, "type": "User"}}
      """
    And GitHub sends the "push" event to the connection "GitHub" as delivery "gh-main-1" with the body
      """
      {"ref": "refs/heads/main", "before": "6113728f27ae82c7b1a177c8d03f9e96e0adf246",
       "after": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "created": false, "deleted": false,
       "commits": [{"id": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "message": "Fixes KAN-T2",
         "timestamp": "2026-11-10T09:15:00+01:00", "url": "https://github.com/octo-org/backend/commit/a1b2c3d4",
         "author": {"name": "Olga Outsider", "email": "out@example.org", "username": "out-gh"}}],
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "pusher": {"name": "out-gh"}, "sender": {"login": "out-gh", "id": 42, "type": "User"}}
      """
    And GitHub sends the "pull_request" event to the connection "GitHub" as delivery "gh-pr-1" with the body
      """
      {"action": "closed", "number": 12,
       "pull_request": {"number": 12, "state": "closed", "merged": true, "title": "KAN-2 and KAN-T1",
        "html_url": "https://github.com/octo-org/backend/pull/12", "updated_at": "2026-11-10T12:00:00Z",
        "user": {"login": "out-gh", "id": 42}, "head": {"ref": "work"}, "base": {"ref": "main"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "tm-gh", "id": 1234567}}
      """
    And the forge deliveries are processed
    Then the story "Signup" has the BRANCH link "feature/KAN-2-signup" by the unmatched author "out-gh"
    And the task "Login UI" has the COMMIT link "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" by the unmatched author "Olga Outsider"
    And the story "Signup" has the REVIEW link "12" by the unmatched author "out-gh"
    And the story "Signup" has the state ACCEPTED
    And the task "Login API" has the state TODO
    And the task "Login UI" has the state TODO

  Scenario: A closing keyword in a commit of the default branch closes the task
    Given the forge rules "closeTaskOnClosingCommit" are on in the project "KAN"
    When GitHub sends the "push" event to the connection "GitHub" as delivery "gh-main-1" with the body
      """
      {"ref": "refs/heads/main", "before": "6113728f27ae82c7b1a177c8d03f9e96e0adf246",
       "after": "b1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "created": false, "deleted": false,
       "commits": [{"id": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "message": "Login endpoint\n\nCloses: kan-t1",
         "timestamp": "2026-11-10T09:15:00+01:00", "url": "https://github.com/octo-org/backend/commit/a1b2c3d4",
         "author": {"name": "Tom Member", "email": "tm@example.org", "username": "tm-gh"}},
        {"id": "b1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "message": "Progress on KAN-T2, fixes the build",
         "timestamp": "2026-11-10T09:20:00+01:00", "url": "https://github.com/octo-org/backend/commit/b1b2c3d4",
         "author": {"name": "Tom Member", "email": "tm@example.org", "username": "tm-gh"}}],
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "pusher": {"name": "tm-gh"}, "sender": {"login": "tm-gh", "id": 1234567, "type": "User"}}
      """
    And the forge deliveries are processed
    Then the task "Login API" has the state DONE
    And the task "Login UI" has the state TODO
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/tasks/{task:Login API}/activities"
    Then the response body matches
      """
      [{"code": "STATE", "newValue": "DONE", "user": {"username": "tm"},
        "cause": {"kind": "FORGE_CLOSING_COMMIT", "label": "octo-org/backend a1b2c3d"}}]
      """

  Scenario: A closing keyword outside the default branch closes nothing
    Given the forge rules "closeTaskOnClosingCommit" are on in the project "KAN"
    When GitHub sends the "push" event to the connection "GitHub" as delivery "gh-feature-1" with the body
      """
      {"ref": "refs/heads/feature/KAN-1-login", "before": "6113728f27ae82c7b1a177c8d03f9e96e0adf246",
       "after": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "created": false, "deleted": false,
       "commits": [{"id": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "message": "Fixes KAN-T1",
         "timestamp": "2026-11-10T09:15:00+01:00", "url": "https://github.com/octo-org/backend/commit/a1b2c3d4",
         "author": {"name": "Tom Member", "email": "tm@example.org", "username": "tm-gh"}}],
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "pusher": {"name": "tm-gh"}, "sender": {"login": "tm-gh", "id": 1234567, "type": "User"}}
      """
    And the forge deliveries are processed
    Then the task "Login API" has the COMMIT link "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" by the user "tm"
    And the task "Login API" has the state TODO

  Scenario: A merged review completes a Scrum story only when all its tasks are done
    Given the forge rules "closeStoryOnMerge" are on in the project "KAN"
    And the story "Signup" is started in the sprint "S1"
    When GitHub sends the "pull_request" event to the connection "GitHub" as delivery "gh-pr-1" with the body
      """
      {"action": "closed", "number": 12,
       "pull_request": {"number": 12, "state": "closed", "merged": true, "title": "KAN-1 and KAN-2",
        "html_url": "https://github.com/octo-org/backend/pull/12", "updated_at": "2026-11-10T12:00:00Z",
        "user": {"login": "tm-gh", "id": 1234567}, "head": {"ref": "work"}, "base": {"ref": "main"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "po-gh", "id": 7654321}}
      """
    And the forge deliveries are processed
    Then the story "Signup" has the state DONE
    And the story "Login" has the state IN_PROGRESS
    And the task "Login API" has the state TODO

  Scenario: A Kanban story starts with its branch and is done when its review is merged
    Given the forge rules "startStoryOnBranch,closeStoryOnMerge" are on in the project "KAN"
    And the project "KAN" is of type KANBAN
    When GitHub sends the "push" event to the connection "GitHub" as delivery "gh-branch-1" with the body
      """
      {"ref": "refs/heads/feature/KAN-2-signup", "before": "0000000000000000000000000000000000000000",
       "after": "6113728f27ae82c7b1a177c8d03f9e96e0adf246", "created": true, "deleted": false, "commits": [],
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "pusher": {"name": "tm-gh"}, "sender": {"login": "tm-gh", "id": 1234567, "type": "User"}}
      """
    And the forge deliveries are processed
    Then the story "Signup" has the state IN_PROGRESS
    When GitHub sends the "pull_request" event to the connection "GitHub" as delivery "gh-pr-1" with the body
      """
      {"action": "closed", "number": 12,
       "pull_request": {"number": 12, "state": "closed", "merged": true, "title": "Signup",
        "html_url": "https://github.com/octo-org/backend/pull/12", "updated_at": "2026-11-10T12:00:00Z",
        "user": {"login": "tm-gh", "id": 1234567}, "head": {"ref": "feature/KAN-2-signup"}, "base": {"ref": "main"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "po-gh", "id": 7654321}}
      """
    And the forge deliveries are processed
    Then the story "Signup" has the state DONE
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Signup}/activities"
    Then the response body matches
      """
      [{"code": "STATE", "oldValue": "IN_PROGRESS", "newValue": "DONE", "user": {"username": "tm"},
        "cause": {"kind": "FORGE_REVIEW_MERGED", "label": "octo-org/backend #12"}},
       {"code": "STATE", "oldValue": "ACCEPTED", "newValue": "IN_PROGRESS", "user": {"username": "tm"},
        "cause": {"kind": "FORGE_BRANCH_CREATED", "label": "octo-org/backend feature/KAN-2-signup"}}]
      """

  Scenario: A branch does not start a Scrum story, which only starts with its sprint
    Given the forge rules "startStoryOnBranch" are on in the project "KAN"
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the story "Signup" is planned in the sprint "S2"
    When GitHub sends the "push" event to the connection "GitHub" as delivery "gh-branch-1" with the body
      """
      {"ref": "refs/heads/feature/KAN-2-signup", "before": "0000000000000000000000000000000000000000",
       "after": "6113728f27ae82c7b1a177c8d03f9e96e0adf246", "created": true, "deleted": false, "commits": [],
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "pusher": {"name": "tm-gh"}, "sender": {"login": "tm-gh", "id": 1234567, "type": "User"}}
      """
    And the forge deliveries are processed
    Then the story "Signup" has the BRANCH link "feature/KAN-2-signup" by the user "tm"
    And the story "Signup" has the state PLANNED
    And every delivery of the connection "GitHub" is DONE without payload

  Scenario: A transition the state machine refuses is skipped and the delivery still succeeds
    Given the forge rules "closeTasksOnMerge" are on in the project "KAN"
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the story "Signup" is planned in the sprint "S2"
    And the task "Signup form" exists in the story "Signup" with state TODO and estimation 1
    When GitHub sends the "pull_request" event to the connection "GitHub" as delivery "gh-pr-1" with the body
      """
      {"action": "closed", "number": 12,
       "pull_request": {"number": 12, "state": "closed", "merged": true, "title": "KAN-T3 and KAN-T1",
        "html_url": "https://github.com/octo-org/backend/pull/12", "updated_at": "2026-11-10T12:00:00Z",
        "user": {"login": "tm-gh", "id": 1234567}, "head": {"ref": "work"}, "base": {"ref": "main"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "po-gh", "id": 7654321}}
      """
    And the forge deliveries are processed
    Then the task "Signup form" has the state TODO
    And the task "Login API" has the state DONE
    And every delivery of the connection "GitHub" is DONE without payload

  Scenario: A transition the author may not make by hand is skipped
    Given the forge rules "closeTasksOnMerge" are on in the project "KAN"
    And the task "Login UI" is assigned to "tm2"
    When GitHub sends the "pull_request" event to the connection "GitHub" as delivery "gh-pr-1" with the body
      """
      {"action": "closed", "number": 12,
       "pull_request": {"number": 12, "state": "closed", "merged": true, "title": "KAN-T1 KAN-T2",
        "html_url": "https://github.com/octo-org/backend/pull/12", "updated_at": "2026-11-10T12:00:00Z",
        "user": {"login": "tm-gh", "id": 1234567}, "head": {"ref": "work"}, "base": {"ref": "main"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "po-gh", "id": 7654321}}
      """
    And the forge deliveries are processed
    Then the task "Login UI" has the state TODO
    And the task "Login UI" has the responsible "tm2"
    And the task "Login API" has the state DONE
    And every delivery of the connection "GitHub" is DONE without payload

  Scenario: A stakeholder's verified review moves nothing
    Given the forge rules "closeTasksOnMerge" are on in the project "KAN"
    When GitHub sends the "pull_request" event to the connection "GitHub" as delivery "gh-pr-1" with the body
      """
      {"action": "closed", "number": 13,
       "pull_request": {"number": 13, "state": "closed", "merged": true, "title": "KAN-T1",
        "html_url": "https://github.com/octo-org/backend/pull/13", "updated_at": "2026-11-10T12:00:00Z",
        "user": {"login": "sh-gh", "id": 7777777}, "head": {"ref": "work"}, "base": {"ref": "main"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "po-gh", "id": 7654321}}
      """
    And the forge deliveries are processed
    Then the task "Login API" has the REVIEW link "13" by the user "sh"
    And the task "Login API" has the state TODO

  Scenario: A branch created from Kanop starts the Kanban story of the caller
    Given the forge rules "startStoryOnBranch" are on in the project "KAN"
    And the project "KAN" is of type KANBAN
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend/git/ref/heads/main" with
      """
      {"ref": "refs/heads/main", "object": {"sha": "6113728f27ae82c7b1a177c8d03f9e96e0adf246", "type": "commit"}}
      """
    And the forge answers 201 to POST "/api/v3/repos/octo-org/backend/git/refs" with
      """
      {"ref": "refs/heads/feature/KAN-2-signup", "object": {"sha": "6113728f27ae82c7b1a177c8d03f9e96e0adf246"}}
      """
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Signup}/scm/branches" with body
      """
      {}
      """
    Then the response status is 200
    And the response field "$[0].status" is "CREATED"
    And the story "Signup" has the state IN_PROGRESS
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Signup}/activities"
    Then the response body matches
      """
      [{"code": "STATE", "newValue": "IN_PROGRESS", "user": {"username": "tm"},
        "cause": {"kind": "FORGE_BRANCH_CREATED", "label": "octo-org/backend feature/KAN-2-signup"}}]
      """
