Feature: Commit statuses polled from Gitea and Forgejo

  Forgejo sends no webhook for a commit status that an external CI posts through its API, so Kanop reads the
  combined status of recently linked commits (GET {base}/api/v1/repos/{owner}/{repo}/commits/{sha}/status). The
  test profile runs no poller thread and reads at most 2 commits per round, 1 per connection, with at most 3
  commits polled at once per repository; the back-off starts at 1 minute, doubles, and stops at 1 hour. The
  window (24 h) counts from the time Kanop enrolled the commit, never from the forge's commit date.

  Background:
    Given the user "alice" exists
    And the user "tm" exists
    And the project "KAN" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KAN"
    And the story "Login" exists in project "KAN" created by "alice" with state ACCEPTED
    And the task "Login API" exists in the story "Login" with state TODO and estimation 3
    And the project "KAN" has a FORGEJO connection "Forgejo" with the webhook secret "test-only-forgejo-secret-01"
    And the repository "kanop-test/backend" is linked to the connection "Forgejo" with default branch "main"
    And the clock is at "2026-11-20T06:00:00Z"

  Scenario: A status posted by an external CI is read with a growing delay, then hourly once final
    Given the forge answers 200 to GET "/api/v1/repos/kanop-test/backend/commits/a1b2c3d4e5f60718293a4b5c6d7e8f9012345678/status?limit=50" with
      """
      {"state": "pending", "total_count": 1,
       "statuses": [{"id": 1, "status": "pending", "context": "ci/woodpecker/push", "target_url": "https://ci.example.test/1",
                     "updated_at": "2026-11-20T05:58:00Z"}]}
      """
    And Forgejo pushes the commits "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" dated "2026-11-20T05:57:00Z" to the connection "Forgejo"
    When the CI status poller runs
    Then the forge received 1 commit status requests
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response body matches
      """
      [{"kind": "COMMIT", "ci": {"status": "PENDING", "url": "https://ci.example.test/1"}}]
      """
    When the CI status poller runs
    Then the forge received 1 commit status requests
    Given the forge answers 200 to GET "/api/v1/repos/kanop-test/backend/commits/a1b2c3d4e5f60718293a4b5c6d7e8f9012345678/status?limit=50" with
      """
      {"state": "success", "total_count": 1,
       "statuses": [{"id": 2, "status": "success", "context": "ci/woodpecker/push", "target_url": "https://ci.example.test/1",
                     "updated_at": "2026-11-20T05:59:00Z"}]}
      """
    When the clock moves forward by 60 seconds
    And the CI status poller runs
    Then the forge received 2 commit status requests
    And the CI status poller reads the commit "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" next at "2026-11-20T07:01:00Z"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response field "$[0].ci.status" is "SUCCESS"
    Given the forge answers 200 to GET "/api/v1/repos/kanop-test/backend/commits/a1b2c3d4e5f60718293a4b5c6d7e8f9012345678/status?limit=50" with
      """
      {"state": "failure", "total_count": 2,
       "statuses": [{"id": 2, "status": "success", "context": "ci/woodpecker/push", "target_url": "https://ci.example.test/1",
                     "updated_at": "2026-11-20T05:59:00Z"},
                    {"id": 3, "status": "failure", "context": "ci/lint", "target_url": "https://ci.example.test/2",
                     "updated_at": "2026-11-20T06:30:00Z"}]}
      """
    When the clock moves forward by 1800 seconds
    And the CI status poller runs
    Then the forge received 2 commit status requests
    When the clock moves forward by 1800 seconds
    And the CI status poller runs
    Then the forge received 3 commit status requests
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response body matches
      """
      [{"kind": "COMMIT", "ci": {"status": "FAILED", "url": "https://ci.example.test/2"}}]
      """
    And 2 CI statuses are stored

  Scenario: A dead forge is skipped for the rest of the round and backed off per connection
    Given the forge answers 502 to GET "/api/v1/repos/kanop-test/backend/commits/a1b2c3d4e5f60718293a4b5c6d7e8f9012345678/status?limit=50"
    And the forge answers 502 to GET "/api/v1/repos/kanop-test/backend/commits/c3d4e5f60718293a4b5c6d7e8f901234567890ab/status?limit=50"
    And Forgejo pushes the commits "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678,c3d4e5f60718293a4b5c6d7e8f901234567890ab" dated "2026-11-20T05:57:00Z" to the connection "Forgejo"
    When the CI status poller runs
    And the CI status poller runs
    Then the forge received 1 commit status requests
    And 2 commits are known to the CI status poller
    When the clock moves forward by 60 seconds
    And the CI status poller runs
    Then the forge received 2 commit status requests
    When the clock moves forward by 60 seconds
    And the CI status poller runs
    Then the forge received 2 commit status requests
    When the clock moves forward by 60 seconds
    And the CI status poller runs
    Then the forge received 3 commit status requests
    And 0 CI statuses are stored

  Scenario: A commit the forge no longer knows is given up
    Given the forge answers 404 to GET "/api/v1/repos/kanop-test/backend/commits/a1b2c3d4e5f60718293a4b5c6d7e8f9012345678/status?limit=50"
    And Forgejo pushes the commits "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" dated "2026-11-20T05:57:00Z" to the connection "Forgejo"
    When the CI status poller runs
    Then the CI status poller has given up the commit "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678"
    When the clock moves forward by 7200 seconds
    And the CI status poller runs
    Then the forge received 1 commit status requests

  Scenario: The window counts from the enrolment, whatever date the forge gives the commit
    Given the forge answers 200 to GET "/api/v1/repos/kanop-test/backend/commits/a1b2c3d4e5f60718293a4b5c6d7e8f9012345678/status?limit=50" with
      """
      {"state": "pending", "total_count": 1, "statuses": [{"id": 1, "status": "pending", "context": "ci"}]}
      """
    And Forgejo pushes the commits "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" dated "2099-01-01T00:00:00Z" to the connection "Forgejo"
    And the development links were created on "2026-11-20T06:00:00Z"
    When the CI status poller runs
    Then the forge received 1 commit status requests
    When the clock moves forward by 90000 seconds
    And the CI status poller runs
    Then 0 commits are known to the CI status poller
    And the forge received 1 commit status requests

  Scenario: A commit dated years ago but linked now is read, a link older than the window is not
    Given Forgejo pushes the commits "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" dated "2019-01-01T00:00:00Z" to the connection "Forgejo"
    When the CI status poller runs
    Then 1 commits are known to the CI status poller
    Given Forgejo pushes the commits "c3d4e5f60718293a4b5c6d7e8f901234567890ab" dated "2026-11-20T05:57:00Z" to the connection "Forgejo"
    And the development links were created on "2026-11-18T06:00:00Z"
    When the CI status poller runs
    Then 1 commits are known to the CI status poller

  Scenario: Archived projects are not polled
    Given Forgejo pushes the commits "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" dated "2026-11-20T05:57:00Z" to the connection "Forgejo"
    And the project "KAN" is archived
    When the CI status poller runs
    Then 0 commits are known to the CI status poller
    And the forge received 0 commit status requests

  Scenario: A repository has a bounded number of commits polled at once
    Given Forgejo pushes the commits "1111111aaaa,2222222aaaa,3333333aaaa,4444444aaaa,5555555aaaa" dated "2026-11-20T05:57:00Z" to the connection "Forgejo"
    When the CI status poller runs
    And the CI status poller runs
    And the CI status poller runs
    Then 3 commits are known to the CI status poller

  Scenario: Commit ids that are not shas are neither linked nor polled
    Given Forgejo pushes the commits "..,a1b2c3d4e5f60718293a4b5c6d7e8f9012345678a1b2c3d4e5f60718293a4b5c6d7e8f9012345678ab,a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" dated "2026-11-20T05:57:00Z" to the connection "Forgejo"
    When the CI status poller runs
    Then the task "Login API" has 1 dev links
    And 1 commits are known to the CI status poller
    And the forge received 0 GET "/api/v1/repos/kanop-test/backend/commits/../status"

  Scenario: The head commit of a Forgejo pull request is read for its review link
    Given the forge answers 200 to GET "/api/v1/repos/kanop-test/backend/commits/a1b2c3d4e5f60718293a4b5c6d7e8f9012345678/status?limit=50" with
      """
      {"state": "success", "total_count": 1,
       "statuses": [{"id": 4, "status": "success", "context": "jenkins", "target_url": "https://ci.example.test/4",
                     "updated_at": "2026-11-20T05:10:00Z"}]}
      """
    And Forgejo sends the "pull_request" event "forgejo/pull_request_opened.json" to the connection "Forgejo"
    And the forge deliveries are processed
    When the CI status poller runs
    Then the CI status poller reads the commit "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" next at "2026-11-20T07:00:00Z"
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/stories/{story:Login}/dev-links"
    Then the response body matches
      """
      [{"kind": "REVIEW", "ci": {"status": "SUCCESS", "url": "https://ci.example.test/4"}}]
      """

  Scenario Outline: The poll and a Gitea status webhook keep the latest status of a context, in any order
    Given the project "KAN" has a GITEA connection "Gitea" with the webhook secret "test-only-gitea-secret-0001"
    And the repository "kanop-test/backend" is linked to the connection "Gitea"
    And Gitea sends the "push" event "forgejo/push.json" to the connection "Gitea"
    And the forge deliveries are processed
    And the forge answers 200 to GET "/api/v1/repos/kanop-test/backend/commits/a1b2c3d4e5f60718293a4b5c6d7e8f9012345678/status?limit=50" with
      """
      {"state": "<polled>", "total_count": 1,
       "statuses": [{"id": <polled id>, "status": "<polled>", "context": "ci/build", "updated_at": "<polled at>"}]}
      """
    When the CI status poller runs
    And the CI status poller runs
    And Gitea sends the "status" event to the connection "Gitea" with the body
      """
      {"id": <hook id>, "sha": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "state": "<hook>", "context": "ci/build",
       "updated_at": "<hook at>", "repository": {"full_name": "kanop-test/backend"}}
      """
    And the forge deliveries are processed
    And the client is logged in as "tm"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response field "$[0].ci.status" is "<shown>"
    And 1 CI statuses are stored

    Examples:
      | polled  | polled id | polled at            | hook    | hook id    | hook at              | shown   |
      | success | 2         | 2026-11-20T05:20:00Z | pending | 1          | 2026-11-20T05:20:00Z | SUCCESS |
      | pending | 1         | 2026-11-20T05:20:00Z | success | 2          | 2026-11-20T05:20:00Z | SUCCESS |
      | pending | 999999999 | 2026-11-20T05:20:00Z | success | 5          | 2026-11-20T05:30:00Z | SUCCESS |
      | success | 2         | 2026-11-20T05:30:00Z | pending | 1          | 2026-11-20T05:20:00Z | SUCCESS |
