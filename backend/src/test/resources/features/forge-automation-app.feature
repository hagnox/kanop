@apps
Feature: Forge automation app

  The automatic transition rules are the forge-automation app. While the app is disabled in a project the
  deliveries are still recorded (links, CI status, release tags keep working) and no state changes; the stored rules are
  kept and still read, and writing them is refused.

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "tm" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "po" with state ACCEPTED
    And the story "Login" is started in the sprint "S1"
    And the task "Login API" exists in the story "Login" with state TODO and estimation 3
    And the task "Login UI" exists in the story "Login" with state TODO and estimation 2
    And the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-github-secret-0001"
    And the repository "octo-org/backend" is linked to the connection "GitHub" with default branch "main"
    And "tm" has the GITHUB account "tm-gh" with id "1234567" on the connection "GitHub" confirmed by "po"
    And the forge rules "closeTasksOnMerge" are on in the project "KAN"

  Scenario: The app is in the catalogue, off until a project enables it
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/apps/forge-automation"
    Then the response status is 200
    And the response field "$.name" is "Forge automation"
    And the response field "$.docsPath" is "user-guide/apps/"
    And the response field "$.enabled" is false

  Scenario Outline: A merged review closes its task only when the app is enabled
    Given <enablement>
    When GitHub sends the "pull_request" event to the connection "GitHub" as delivery "gh-pr-1" with the body
      """
      {"action": "closed", "number": 12,
       "pull_request": {"number": 12, "state": "closed", "merged": true, "title": "Login API (KAN-T1)",
        "html_url": "https://github.com/octo-org/backend/pull/12", "updated_at": "2026-11-10T12:00:00Z",
        "user": {"login": "tm-gh", "id": 1234567}, "head": {"ref": "work"}, "base": {"ref": "main"}},
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "tm-gh", "id": 1234567}}
      """
    And the forge deliveries are processed
    Then the task "Login API" has the state <state>
    And every delivery of the connection "GitHub" is DONE without payload
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/tasks/{task:Login API}/dev-links"
    Then the response status is 200
    And the response field "$[0].kind" is "REVIEW"
    And the response field "$[0].state" is "MERGED"

    Examples:
      | enablement                                                     | state |
      | the app "forge-automation" is enabled in the project "KAN"     | DONE  |
      | the app "forge-automation" is not active in the project "KAN" | TODO  |

  Scenario: The rules are kept while the app is off, read but not written, and apply again once enabled
    Given the app "forge-automation" is enabled in the project "KAN"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/apps/forge-automation/disable"
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/rules"
    Then the response status is 200
    And the response field "$.closeTasksOnMerge" is true
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/rules" with body
      """
      {"closeTaskOnClosingCommit": true}
      """
    Then the response status is 409
    And the response field "$.code" is "APP_DISABLED"
    When the client calls POST "/api/v1/projects/{project:KAN}/apps/forge-automation/enable"
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/rules"
    Then the response body matches
      """
      {"startStoryOnBranch": false, "closeTasksOnMerge": true, "closeTaskOnClosingCommit": false,
       "closeStoryOnMerge": false}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/rules" with body
      """
      {"closeTaskOnClosingCommit": true}
      """
    Then the response status is 200
    And the response field "$.closeTaskOnClosingCommit" is true

  Scenario: Turning a rule on needs the app active
    Given the app "forge-automation" is not active in the project "KAN"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/rules" with body
      """
      {"closeStoryOnMerge": true}
      """
    Then the response status is 409
    And the response field "$.code" is "APP_DISABLED"

  Scenario: A rule can be turned off at any time, also while the app is not active
    Given the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/rules" with body
      """
      {"closeTasksOnMerge": false, "closeStoryOnMerge": false}
      """
    Then the response status is 200
    And the response field "$.closeTasksOnMerge" is false
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/rules" with body
      """
      {"closeTasksOnMerge": true}
      """
    Then the response status is 409
    And the response field "$.code" is "APP_DISABLED"

  Scenario: A team member is still refused the rules before the app state is told
    Given the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/rules" with body
      """
      {"closeTasksOnMerge": false}
      """
    Then the response status is 403

  Scenario: The V45 migration enables the app in the projects that had a rule on
    Given a separate database migrated to version 44
    And the separate database contains
      """
      insert into app_user (id, created_at, updated_at, username, email, first_name, last_name, language)
        values (1, current_timestamp, current_timestamp, 'owner', 'o@x.test', 'N', 'N', 'en');
      insert into team (id, created_at, updated_at, name, owner_id)
        values (1, current_timestamp, current_timestamp, 'Team', 1);
      insert into project (id, created_at, updated_at, pkey, name, start_date, team_id)
        values (10, current_timestamp, current_timestamp, 'AAA', 'Rules on', current_date, 1),
               (11, current_timestamp, current_timestamp, 'BBB', 'Rules off', current_date, 1),
               (12, current_timestamp, current_timestamp, 'CCC', 'No settings', current_date, 1),
               (13, current_timestamp, current_timestamp, 'DDD', 'Branch rule', current_date, 1);
      insert into project_scm_settings (created_at, updated_at, project_id, story_pattern, task_pattern,
          closing_keywords, close_tasks_on_merge, close_story_on_merge)
        values (current_timestamp, current_timestamp, 10, '{prefix}-{uid}', '{prefix}-T{uid}', 'fixes', true, true),
               (current_timestamp, current_timestamp, 11, '{prefix}-{uid}', '{prefix}-T{uid}', 'fixes', false, false);
      insert into project_scm_settings (created_at, updated_at, project_id, story_pattern, task_pattern,
          closing_keywords, start_story_on_branch)
        values (current_timestamp, current_timestamp, 13, '{prefix}-{uid}', '{prefix}-T{uid}', 'fixes', true)
      """
    When the separate database is migrated to the latest version
    Then the separate database query "select p.pkey, a.app_id, a.enabled from project_app a join project p on p.id = a.project_id order by p.pkey" returns "AAA|forge-automation|true, DDD|forge-automation|true"
