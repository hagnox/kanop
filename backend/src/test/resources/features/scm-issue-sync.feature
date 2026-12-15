Feature: Issue sync with the forges (app issue-sync)

  A Product Owner or Scrum Master turns the sync on per linked repository while the issue-sync app is active.
  Issue events then act as that user: an opened issue becomes a sandbox story as an import does, an edited
  issue renames its story and rewrites its description, a closed issue completes it and a reopened one takes it
  back from done. Payloads follow the webhook documentation of each forge (GitHub issues, GitLab Issue Hook,
  Gitea and Forgejo issues). The other way, a synced story that becomes done closes its issue and a story
  taken back from done reopens it, after the commit and never for a change that came from the issue.

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the project "KAN" exists with owner "alice"
    And the project "KAN" has the tags "bug, ui"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-github-secret-0001"
    And the repository "octo-org/backend" is linked to the connection "GitHub" with default branch "main"
    And the app "issue-sync" is enabled in the project "KAN"

  Scenario: The Product Owner turns the sync on, the Scrum Master turns it off, a team member may not
    Given the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issue-sync"
    Then the response status is 200
    And the response field "$.issueSync.by.username" is "po"
    And the response field "$.issueSync.since" is not null
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories"
    Then the response field "$[0].issueSync.by.username" is "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issue-sync"
    Then the response status is 403
    Given the client is logged in as "sm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issue-sync"
    Then the response status is 200
    And the response field "$.issueSync.by.username" is "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issue-sync"
    Then the response status is 200
    And the response field "$.issueSync" is null

  Scenario: The sync needs the app, and a switch left on does nothing while the app is off
    Given the app "issue-sync" is switched off in the project "KAN"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}/issue-sync"
    Then the response status is 409
    And the response field "$.code" is "APP_DISABLED"
    Given the issue sync of the repository "octo-org/backend" is on for "po"
    When GitHub sends the issue event "github/issues_opened.json" to the connection "GitHub"
    Then the response status is 202
    When the forge deliveries are processed
    Then the story "Login page is broken" does not exist in project "KAN"

  Scenario: A repository whose sync is off creates nothing
    When GitHub sends the issue event "github/issues_opened.json" to the connection "GitHub"
    And the forge deliveries are processed
    Then the story "Login page is broken" does not exist in project "KAN"

  Scenario: A Bitbucket Cloud repository has no issue sync
    Given the project "KAN" has a BITBUCKET_CLOUD connection "Bitbucket" with the webhook secret "test-only-bitbucket-secret-01"
    And the repository "kanop-test/backend" is linked to the connection "Bitbucket"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/repositories/{repository:kanop-test/backend}/issue-sync"
    Then the response status is 409
    And the response field "$.code" is "ISSUE_SYNC_UNSUPPORTED"

  Scenario Outline: An issue opened on <forge> becomes a sandbox story with its issue link
    Given the project "KAN" has a <type> connection "<forge>" with the webhook secret "<secret>"
    And the repository "<path>" is linked to the connection "<forge>" with default branch "main"
    And the issue sync of the repository "<path>" is on for "po"
    When <forge> sends the issue event "<file>" to the connection "<forge>"
    Then the response status is 202
    When the forge deliveries are processed
    Then the story "<name>" has the state SUGGESTED
    And the story "<name>" has 1 dev links
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:<name>}"
    Then the response body matches
      """
      {"type": "<storyType>", "description": "<description>", "creator": {"username": "po"}}
      """

    Examples:
      | forge   | type    | secret                                             | path                 | file                         | name                       | storyType  | description                                                                    |
      | GitLab  | GITLAB  | whsec_dGVzdC1vbmx5LWdpdGxhYi1zaWduaW5nLWtleS0wMDAx | kanop-group/frontend | gitlab/issue_opened.json     | Export button does nothing | USER_STORY | The export button does nothing.\\n\\nhttps://forge.example.test/kanop-group/frontend/-/issues/7 |
      | Gitea   | GITEA   | test-only-gitea-secret-0001                        | kanop/web            | gitea/issues_opened.json     | Dark theme contrast        | USER_STORY | Seen on the main page.\\n\\nhttps://forge.example.test/kanop/web/issues/3         |
      | Forgejo | FORGEJO | test-only-forgejo-secret-01                        | kanop/api            | forgejo/issues_opened.json   | Token refresh fails        | USER_STORY | Seen on the main page.\\n\\nhttps://forge.example.test/kanop/api/issues/5         |

  Scenario: A GitHub issue opened with the bug label becomes a defect with its labels as tags, once
    Given the issue sync of the repository "octo-org/backend" is on for "po"
    When GitHub sends the issue event "github/issues_opened.json" to the connection "GitHub"
    And the forge deliveries are processed
    Then the story "Login page is broken" has the state SUGGESTED
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login page is broken}"
    Then the response body matches
      """
      {"type": "DEFECT", "tags": ["bug", "ui"],
       "description": "Steps:\n1. Open /login\n2. Nothing renders\n\nhttps://forge.example.test/octo-org/backend/issues/42"}
      """
    When GitHub sends the issue event "github/issues_opened.json" to the connection "GitHub"
    Then the response field "$.status" is "DUPLICATE"
    When GitHub sends the issue event to the connection "GitHub" with the body
      """
      {"action": "opened", "issue": {"number": 42, "title": "Login page is broken again", "body": "Retried.",
        "state": "open", "labels": [], "user": {"login": "reporter-gh", "id": 5555001},
        "html_url": "https://forge.example.test/octo-org/backend/issues/42", "created_at": "2030-01-05T10:00:00Z"},
       "repository": {"full_name": "octo-org/backend"}, "sender": {"login": "reporter-gh", "id": 5555001}}
      """
    And the forge deliveries are processed
    Then the story "Login page is broken again" does not exist in project "KAN"
    And the story "Login page is broken" has 1 dev links

  Scenario: An edited issue renames its story and rewrites its description, a taken name gets the issue number
    Given the issue sync of the repository "octo-org/backend" is on for "po"
    And the story "Signup" exists in project "KAN" created by "po" with state ACCEPTED
    When GitHub sends the issue event "github/issues_opened.json" to the connection "GitHub"
    And the forge deliveries are processed
    And GitHub sends the issue event to the connection "GitHub" with the body
      """
      {"action": "edited", "changes": {"title": {"from": "Login page is broken"}},
       "issue": {"number": 42, "title": "Signup", "body": "Now on signup too.", "state": "open",
        "labels": [{"name": "bug"}], "user": {"login": "reporter-gh", "id": 5555001},
        "html_url": "https://forge.example.test/octo-org/backend/issues/42", "created_at": "2030-01-05T10:00:00Z"},
       "repository": {"full_name": "octo-org/backend"}, "sender": {"login": "reporter-gh", "id": 5555001}}
      """
    And the forge deliveries are processed
    Then the story "Signup (#42)" has the state SUGGESTED
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Signup (#42)}"
    Then the response body matches
      """
      {"description": "Now on signup too.\n\nhttps://forge.example.test/octo-org/backend/issues/42"}
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Signup (#42)}/dev-links"
    Then the response field "$[0].title" is "Signup"

  Scenario: A closed issue completes its story of the running sprint and a reopened one takes it back, the issue is the cause
    Given the story "Login" exists in project "KAN" created by "po" with state ACCEPTED
    And the story "Login" is started in the sprint "S1"
    And the issue 42 of the repository "octo-org/backend" is the story "Login"
    And the issue sync of the repository "octo-org/backend" is on for "po"
    When GitHub sends the issue event to the connection "GitHub" with the body
      """
      {"action": "closed", "issue": {"number": 42, "title": "Login", "body": "", "state": "closed",
        "state_reason": "completed", "labels": [], "user": {"login": "reporter-gh", "id": 5555001},
        "html_url": "https://forge.example.test/octo-org/backend/issues/42"},
       "repository": {"full_name": "octo-org/backend"}, "sender": {"login": "dev-gh", "id": 42}}
      """
    And the forge deliveries are processed
    Then the story "Login" has the state DONE
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/activities"
    Then the response field "$[0].newValue" is "DONE"
    And the response field "$[0].cause.kind" is "FORGE_ISSUE_CLOSED"
    And the response field "$[0].cause.label" is "octo-org/backend #42"
    And the response field "$[0].user.username" is "po"
    When GitHub sends the issue event to the connection "GitHub" with the body
      """
      {"action": "reopened", "issue": {"number": 42, "title": "Login", "body": "", "state": "open",
        "labels": [], "user": {"login": "reporter-gh", "id": 5555001},
        "html_url": "https://forge.example.test/octo-org/backend/issues/42"},
       "repository": {"full_name": "octo-org/backend"}, "sender": {"login": "dev-gh", "id": 42}}
      """
    And the forge deliveries are processed
    Then the story "Login" has the state IN_PROGRESS
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/activities"
    Then the response field "$[0].cause.kind" is "FORGE_ISSUE_REOPENED"

  Scenario: An issue closed as not planned, or a story outside the running sprint or in the sandbox, does not move
    Given the story "Login" exists in project "KAN" created by "po" with state ACCEPTED
    And the story "Login" is started in the sprint "S1"
    And the story "Signup" exists in project "KAN" created by "po" with state ACCEPTED
    And the issue 42 of the repository "octo-org/backend" is the story "Login"
    And the issue 43 of the repository "octo-org/backend" is the story "Signup"
    And the issue sync of the repository "octo-org/backend" is on for "po"
    When GitHub sends the issue event to the connection "GitHub" with the body
      """
      {"action": "closed", "issue": {"number": 42, "title": "Login", "state": "closed", "state_reason": "not_planned",
        "labels": [], "user": {"login": "reporter-gh", "id": 5555001}},
       "repository": {"full_name": "octo-org/backend"}, "sender": {"login": "dev-gh", "id": 42}}
      """
    And GitHub sends the issue event to the connection "GitHub" with the body
      """
      {"action": "closed", "issue": {"number": 43, "title": "Signup", "state": "closed", "state_reason": "completed",
        "labels": [], "user": {"login": "reporter-gh", "id": 5555001}},
       "repository": {"full_name": "octo-org/backend"}, "sender": {"login": "dev-gh", "id": 42}}
      """
    And the forge deliveries are processed
    Then the story "Login" has the state IN_PROGRESS
    And the story "Signup" has the state ACCEPTED
    When GitHub sends the issue event to the connection "GitHub" with the body
      """
      {"action": "opened", "issue": {"number": 44, "title": "Search is slow", "body": "", "state": "open",
        "labels": [], "user": {"login": "reporter-gh", "id": 5555001},
        "html_url": "https://forge.example.test/octo-org/backend/issues/44"},
       "repository": {"full_name": "octo-org/backend"}, "sender": {"login": "reporter-gh", "id": 5555001}}
      """
    And the forge deliveries are processed
    And GitHub sends the issue event to the connection "GitHub" with the body
      """
      {"action": "closed", "issue": {"number": 44, "title": "Search is slow", "state": "closed",
        "state_reason": "completed", "labels": [], "user": {"login": "reporter-gh", "id": 5555001}},
       "repository": {"full_name": "octo-org/backend"}, "sender": {"login": "dev-gh", "id": 42}}
      """
    And the forge deliveries are processed
    Then the story "Search is slow" has the state SUGGESTED

  Scenario: GitLab closes and reopens a Kanban story through its board columns
    Given the project "KAN" is of type KANBAN
    And the project "KAN" has a GITLAB connection "GitLab" with the webhook secret "whsec_dGVzdC1vbmx5LWdpdGxhYi1zaWduaW5nLWtleS0wMDAx"
    And the repository "kanop-group/frontend" is linked to the connection "GitLab" with default branch "main"
    And the issue sync of the repository "kanop-group/frontend" is on for "sm"
    When GitLab sends the issue event "gitlab/issue_opened.json" to the connection "GitLab"
    And the forge deliveries are processed
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Export button does nothing}/accept"
    Then the response status is 200
    When GitLab sends the issue event to the connection "GitLab" with the body
      """
      {"object_kind": "issue", "event_type": "issue", "user": {"id": 92, "username": "dev"},
       "project": {"path_with_namespace": "kanop-group/frontend"},
       "object_attributes": {"iid": 7, "title": "Export button does nothing", "description": "The export button does nothing.",
        "state": "closed", "action": "close", "confidential": false,
        "url": "https://forge.example.test/kanop-group/frontend/-/issues/7"}, "labels": []}
      """
    And the forge deliveries are processed
    Then the story "Export button does nothing" has the state DONE
    When GitLab sends the issue event to the connection "GitLab" with the body
      """
      {"object_kind": "issue", "event_type": "issue", "user": {"id": 92, "username": "dev"},
       "project": {"path_with_namespace": "kanop-group/frontend"},
       "object_attributes": {"iid": 7, "title": "Export button does nothing", "description": "The export button does nothing.",
        "state": "opened", "action": "reopen", "confidential": false,
        "url": "https://forge.example.test/kanop-group/frontend/-/issues/7"}, "labels": []}
      """
    And the forge deliveries are processed
    Then the story "Export button does nothing" has the state IN_PROGRESS

  Scenario: A confidential GitLab issue is not synced
    Given the project "KAN" has a GITLAB connection "GitLab" with the webhook secret "whsec_dGVzdC1vbmx5LWdpdGxhYi1zaWduaW5nLWtleS0wMDAx"
    And the repository "kanop-group/frontend" is linked to the connection "GitLab" with default branch "main"
    And the issue sync of the repository "kanop-group/frontend" is on for "po"
    When GitLab sends the issue event to the connection "GitLab" with the body
      """
      {"object_kind": "issue", "event_type": "confidential_issue", "user": {"id": 91, "username": "rita"},
       "project": {"path_with_namespace": "kanop-group/frontend"},
       "object_attributes": {"iid": 8, "title": "Security hole", "description": "Details.", "state": "opened",
        "action": "open", "confidential": true, "url": "https://forge.example.test/kanop-group/frontend/-/issues/8"},
       "labels": []}
      """
    And the forge deliveries are processed
    Then the story "Security hole" does not exist in project "KAN"

  Scenario: The sync stops acting when the user who turned it on is disabled
    Given the issue sync of the repository "octo-org/backend" is on for "po"
    And the user "po" is disabled
    When GitHub sends the issue event "github/issues_opened.json" to the connection "GitHub"
    And the forge deliveries are processed
    Then the story "Login page is broken" does not exist in project "KAN"

  Scenario: A synced story completed in Kanop closes its GitHub issue, taken back it reopens it
    Given the connection "GitHub" has the API credential "test-only-github-token"
    And the story "Login" exists in project "KAN" created by "po" with state ACCEPTED
    And the story "Login" is started in the sprint "S1"
    And the issue 42 of the repository "octo-org/backend" is the story "Login"
    And the issue sync of the repository "octo-org/backend" is on for "po"
    And the forge answers 200 to PATCH "/api/v3/repos/octo-org/backend/issues/42" with
      """
      {"number": 42, "state": "closed"}
      """
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/done"
    Then the response status is 200
    And the forge receives 1 PATCH "/api/v3/repos/octo-org/backend/issues/42", the last with the body
      """
      {"state": "closed"}
      """
    And the forge received the header "Authorization" with value "Bearer test-only-github-token"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/undone"
    Then the response status is 200
    And the forge receives 2 PATCH "/api/v3/repos/octo-org/backend/issues/42", the last with the body
      """
      {"state": "open"}
      """

  Scenario Outline: A synced story completed in Kanop closes its <forge> issue
    Given the project "KAN" has a <type> connection "<forge>" with the webhook secret "<secret>"
    And the connection "<forge>" has the API credential "test-only-forge-token"
    And the repository "<path>" is linked to the connection "<forge>" with default branch "main"
    And the story "Export" exists in project "KAN" created by "po" with state ACCEPTED
    And the story "Export" is started in the sprint "S1"
    And the issue <number> of the repository "<path>" is the story "Export"
    And the issue sync of the repository "<path>" is on for "po"
    And the forge answers 200 to <method> "<issue>" with
      """
      {"number": <number>}
      """
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Export}/done"
    Then the response status is 200
    And the forge receives 1 <method> "<issue>", the last with the body
      """
      <body>
      """

    Examples:
      | forge   | type    | secret                      | path                 | number | method | issue                                            | body                     |
      | GitLab  | GITLAB  | test-only-gitlab-secret-01  | kanop-group/frontend | 7      | PUT    | /api/v4/projects/kanop-group%2Ffrontend/issues/7 | {"state_event": "close"} |
      | Gitea   | GITEA   | test-only-gitea-secret-0001 | kanop/web            | 3      | PATCH  | /api/v1/repos/kanop/web/issues/3                 | {"state": "closed"}      |
      | Forgejo | FORGEJO | test-only-forgejo-secret-01 | kanop/api            | 5      | PATCH  | /api/v1/repos/kanop/api/issues/5                 | {"state": "closed"}      |

  Scenario: A story completed by its own issue, or not synced, sends nothing back to the forge
    Given the connection "GitHub" has the API credential "test-only-github-token"
    And the repository "octo-org/web" is linked to the connection "GitHub" with default branch "main"
    And the story "Login" exists in project "KAN" created by "po" with state ACCEPTED
    And the story "Login" is started in the sprint "S1"
    And the issue 42 of the repository "octo-org/backend" is the story "Login"
    And the story "Theme" exists in project "KAN" created by "po" with state ACCEPTED
    And the story "Theme" is started in the sprint "S1"
    And the issue 5 of the repository "octo-org/web" is the story "Theme"
    And the story "Search" exists in project "KAN" created by "po" with state ACCEPTED
    And the story "Search" is started in the sprint "S1"
    And the issue 43 of the repository "octo-org/backend" is the story "Search"
    And the issue sync of the repository "octo-org/backend" is on for "po"
    And the forge answers 200 to PATCH "/api/v3/repos/octo-org/backend/issues/43" with
      """
      {"number": 43}
      """
    When GitHub sends the issue event to the connection "GitHub" with the body
      """
      {"action": "closed", "issue": {"number": 42, "title": "Login", "body": "", "state": "closed",
        "state_reason": "completed", "labels": [], "user": {"login": "reporter-gh", "id": 5555001},
        "html_url": "https://forge.example.test/octo-org/backend/issues/42"},
       "repository": {"full_name": "octo-org/backend"}, "sender": {"login": "dev-gh", "id": 42}}
      """
    And the forge deliveries are processed
    Then the story "Login" has the state DONE
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Theme}/done"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Search}/done"
    Then the response status is 200
    And the forge receives 1 PATCH "/api/v3/repos/octo-org/backend/issues/43", the last with the body
      """
      {"state": "closed"}
      """
    And the forge received 0 PATCH "/api/v3/repos/octo-org/backend/issues/42"
    And the forge received 0 PATCH "/api/v3/repos/octo-org/web/issues/5"

  Scenario: Without the app nothing is sent back, and a forge that refuses leaves the story done
    Given the connection "GitHub" has the API credential "test-only-github-token"
    And the story "Login" exists in project "KAN" created by "po" with state ACCEPTED
    And the story "Login" is started in the sprint "S1"
    And the issue 42 of the repository "octo-org/backend" is the story "Login"
    And the story "Search" exists in project "KAN" created by "po" with state ACCEPTED
    And the story "Search" is started in the sprint "S1"
    And the issue 43 of the repository "octo-org/backend" is the story "Search"
    And the issue sync of the repository "octo-org/backend" is on for "po"
    And the forge answers 502 to PATCH "/api/v3/repos/octo-org/backend/issues/43" with
      """
      {"message": "Server Error"}
      """
    And the app "issue-sync" is switched off in the project "KAN"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/done"
    Then the response status is 200
    Given the app "issue-sync" is enabled in the project "KAN"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Search}/done"
    Then the response status is 200
    And the forge receives 1 PATCH "/api/v3/repos/octo-org/backend/issues/43", the last with the body
      """
      {"state": "closed"}
      """
    And the forge received 0 PATCH "/api/v3/repos/octo-org/backend/issues/42"
    And the story "Search" has the state DONE
