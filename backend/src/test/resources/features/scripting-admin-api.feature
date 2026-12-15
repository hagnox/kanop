@scripting-admin
Feature: Scripting administration API

  Background:
    Given the user "alice" exists
    And the user "bob" exists
    And the user "hookbot" exists
    And the user "schedbot" exists
    And the administrator "root" exists
    And the scripting configuration is reloaded

  Scenario: An administrator reads the status of the config folder, without any script source
    Given the client is logged in as "root"
    When the client calls GET "/api/v1/admin/scripting/status"
    Then the response status is 200
    And the response field "$.enabled" is true
    And the response field "$.dir" is "scripting"
    And the response field "$.reloadMode" is "MANUAL"
    And the response field "$.engine.version" is not null
    And the response field "$.engine.optimized" is not null
    And the response field "$.loadedAt" is not null
    And the response field "$.files[?(@.file == 'kanop-scripting.json')].kind" is "GLOBAL"
    And the response field "$.files[?(@.file == 'hooks/comment-on-accept.json')].kind" is "HOOK"
    And the response field "$.files[?(@.file == 'hooks/comment-on-accept.json')].status" is "OK"
    And the response field "$.files[?(@.file == 'hooks/comment-on-accept.json')].summary" is "story.stateChanged async"
    And the response field "$.files[?(@.file == 'endpoints/crm-webhook.json')].summary" is "POST /api/v1/ext/hooks/crm hmac"
    And the response field "$.files[?(@.file == 'endpoints/github-push.json')].summary" is "POST /api/v1/ext/hooks/github hmac github"
    And the response field "$.files[?(@.file == 'schedules/nightly-report.json')].summary" is "cron 0 0 3 1 1 *"
    And the response field "$.files[?(@.file == 'mappings/idm-sync.json')].summary" is "triggers schedule"
    And the response field "$.files[?(@.file == 'mappings/sso-groups.json')].summary" is "triggers login"
    And the response field "$.files[?(@.file == 'hooks/invalid-json.json')].status" is "ERROR"
    And the response field "$.files[?(@.file == 'hooks/invalid-json.json')].message" is not null
    And the response field "$.files[?(@.file == 'hooks/invalid-json.json')].summary" is null
    And the response field "$.files[0].source" is absent
    And the response field "$.files[0].script" is absent

  Scenario: A reload reflects a file changed on disk
    Given the client is logged in as "root"
    And the scripting file "schedules/admin-probe.json" is replaced by the variant "ticker-yearly.json" without reloading
    When the client calls GET "/api/v1/admin/scripting/status"
    Then the response field "$.files[?(@.file == 'schedules/admin-probe.json')]" has 0 items
    When the client calls POST "/api/v1/admin/scripting/reload"
    Then the response status is 200
    And the response field "$.files[?(@.file == 'schedules/admin-probe.json')].name" is "ticker"
    And the response field "$.files[?(@.file == 'schedules/admin-probe.json')].kind" is "SCHEDULE"
    And the response field "$.files[?(@.file == 'schedules/admin-probe.json')].summary" is "cron 0 0 3 1 1 *"

  Scenario: Runs are listed newest first, filtered and paged
    Given the project "SCH" exists with owner "alice"
    And "schedbot" is TEAM_MEMBER of project "SCH"
    And the schedule "nightly-report" is run
    And the schedule "nightly-report" is run
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/scripting/runs?kind=SCHEDULE&name=nightly-report&status=SUCCESS&size=1"
    Then the response status is 200
    And the response field "$.total" is the number 2
    And the response field "$.items" has 1 items
    And the response field "$.items[0].kind" is "SCHEDULE"
    And the response field "$.items[0].name" is "nightly-report"
    And the response field "$.items[0].trigger" is "manual"
    And the response field "$.items[0].status" is "SUCCESS"
    And the response field "$.items[0].runAs" is "schedbot"
    And the response field "$.items[0].durationMs" is not null
    And the response field "$.items[0].error" is null
    When the client calls GET "/api/v1/admin/scripting/runs?status=FAILED"
    Then the response field "$.total" is the number 0
    When the client calls GET "/api/v1/admin/scripting/runs?size=101"
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario: A dead job is listed without its payload and retried
    Given the project "SCRFAIL" exists with owner "alice"
    And "hookbot" is STAKEHOLDER of project "SCRFAIL"
    And the client is logged in as "alice"
    And the client calls POST "/api/v1/projects/{project:SCRFAIL}/stories" with body
      """
      {"name": "Export", "type": "USER_STORY"}
      """
    And the job of the hook "always-fails" ends with the status DEAD
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/scripting/jobs?status=DEAD"
    Then the response status is 200
    And the response field "$.total" is the number 1
    And the response field "$.items[0].hook" is "always-fails"
    And the response field "$.items[0].event" is "story.created"
    And the response field "$.items[0].attempts" is the number 3
    And the response field "$.items[0].lastError" is not null
    And the response field "$.items[0].createdAt" is not null
    And the response field "$.items[0].payload" is absent
    When the client calls POST "/api/v1/admin/scripting/jobs/{job:always-fails}/retry"
    Then the response status is 200
    And the response field "$.status" is "PENDING"
    And the response field "$.attempts" is the number 0
    And the job of the hook "always-fails" ends with the status DEAD
    And the hook "always-fails" has 6 runs with the status FAILED

  Scenario: Only failed or dead jobs can be retried
    Given the hook job "comment-on-accept" exists with the status DONE
    And the client is logged in as "root"
    When the client calls POST "/api/v1/admin/scripting/jobs/{job:comment-on-accept}/retry"
    Then the response status is 409
    And the response field "$.code" is "INVALID_JOB_STATE"
    When the client calls POST "/api/v1/admin/scripting/jobs/999999/retry"
    Then the response status is 404
    And the response field "$.code" is "JOB_NOT_FOUND"

  Scenario: An administrator runs a schedule now
    Given the project "SCH" exists with owner "alice"
    And "schedbot" is TEAM_MEMBER of project "SCH"
    And the client is logged in as "root"
    When the client calls POST "/api/v1/admin/scripting/schedules/nightly-report/run"
    Then the response status is 200
    And the response field "$.kind" is "SCHEDULE"
    And the response field "$.name" is "nightly-report"
    And the response field "$.trigger" is "manual"
    And the response field "$.status" is "SUCCESS"
    And the schedule "nightly-report" has 1 run with the status SUCCESS
    When the client calls POST "/api/v1/admin/scripting/schedules/nope/run"
    Then the response status is 404
    And the response field "$.code" is "SCRIPT_NOT_FOUND"

  Scenario: A schedule already running is not started twice
    Given the schedule "slow-schedule" is started in the background
    And the client is logged in as "root"
    When the client calls POST "/api/v1/admin/scripting/schedules/slow-schedule/run"
    Then the response status is 409
    And the response field "$.code" is "ALREADY_RUNNING"
    And the background run of the schedule ends

  Scenario: A mapping dry run reports the diff, the run applies it
    Given the project "MAP" exists with owner "alice"
    And the IdM returns the memberships
      """
      {"memberships": [
        {"user": {"username": "bob"}, "projectKey": "MAP", "roles": ["PRODUCT_OWNER"]},
        {"user": {"username": "nobody"}, "projectKey": "MAP", "roles": ["TEAM_MEMBER"]}
      ]}
      """
    And the client is logged in as "root"
    When the client calls POST "/api/v1/admin/scripting/mappings/idm-sync/dry-run"
    Then the response status is 200
    And the response field "$.mapping" is "idm-sync"
    And the response field "$.applied" is false
    And the response field "$.counts.added" is the number 1
    And the response field "$.counts.ignored" is the number 1
    And the response field "$.guard.blocked" is false
    And the response field "$.entries[?(@.action == 'ADD')].projectKey" is "MAP"
    And the response field "$.entries[?(@.action == 'ADD')].user.username" is "bob"
    And the response field "$.entries[?(@.action == 'ADD')].roles[0]" is "PRODUCT_OWNER"
    And the response field "$.entries[?(@.action == 'IGNORE')].user" is null
    And "bob" has no membership in the project "MAP"
    When the client calls POST "/api/v1/admin/scripting/mappings/idm-sync/run"
    Then the response status is 200
    And the response field "$.applied" is true
    And the response field "$.counts.added" is the number 1
    And "bob" has the roles "PRODUCT_OWNER" in the project "MAP" from the mapping "idm-sync"
    And the last run of the mapping "idm-sync" reports 1 added, 0 updated, 0 removed, 0 skipped, 0 conflicts and 1 ignored

  Scenario: Unknown and login-only mappings cannot be run on demand
    Given the client is logged in as "root"
    When the client calls POST "/api/v1/admin/scripting/mappings/nope/dry-run"
    Then the response status is 404
    And the response field "$.code" is "SCRIPT_NOT_FOUND"
    When the client calls POST "/api/v1/admin/scripting/mappings/sso-groups/run"
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario Outline: A non-administrator is refused on every endpoint
    Given the client is logged in as "alice"
    When the client calls <method> "<path>"
    Then the response status is 403

    Examples:
      | method | path                                               |
      | GET    | /api/v1/admin/scripting/status                     |
      | POST   | /api/v1/admin/scripting/reload                     |
      | GET    | /api/v1/admin/scripting/runs                       |
      | GET    | /api/v1/admin/scripting/jobs                       |
      | POST   | /api/v1/admin/scripting/jobs/1/retry               |
      | POST   | /api/v1/admin/scripting/schedules/nightly-report/run |
      | POST   | /api/v1/admin/scripting/mappings/idm-sync/dry-run  |
      | POST   | /api/v1/admin/scripting/mappings/idm-sync/run      |

  Scenario Outline: An anonymous client must authenticate
    When the client calls <method> "<path>"
    Then the response status is 401

    Examples:
      | method | path                                               |
      | GET    | /api/v1/admin/scripting/status                     |
      | POST   | /api/v1/admin/scripting/reload                     |
      | GET    | /api/v1/admin/scripting/runs                       |
      | GET    | /api/v1/admin/scripting/jobs                       |
      | POST   | /api/v1/admin/scripting/jobs/1/retry               |
      | POST   | /api/v1/admin/scripting/schedules/nightly-report/run |
      | POST   | /api/v1/admin/scripting/mappings/idm-sync/dry-run  |
      | POST   | /api/v1/admin/scripting/mappings/idm-sync/run      |

  Scenario: An administrator can use a bearer token with the kanop.api scope
    Given the client has a bearer token for the user "root" with audience "http://localhost:8080/mcp" and scope "kanop.api"
    When the client calls GET "/api/v1/admin/scripting/status"
    Then the response status is 200
    And the response field "$.enabled" is true
    When the client calls POST "/api/v1/admin/scripting/reload"
    Then the response status is 200

  Scenario: A bearer token of a non-administrator is refused
    Given the client has a bearer token for the user "alice"
    When the client calls GET "/api/v1/admin/scripting/jobs"
    Then the response status is 403

  Scenario: With scripting disabled the status says so and the other endpoints answer 409
    Given scripting is disabled
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/scripting/status"
    Then the response status is 200
    And the response field "$.enabled" is false
    And the response field "$.files" has 0 items
    When the client calls POST "/api/v1/admin/scripting/reload"
    Then the response status is 409
    And the response field "$.code" is "SCRIPTING_DISABLED"
    When the client calls GET "/api/v1/admin/scripting/runs"
    Then the response status is 409
    And the response field "$.code" is "SCRIPTING_DISABLED"
    When the client calls POST "/api/v1/admin/scripting/mappings/idm-sync/dry-run"
    Then the response status is 409
    And the response field "$.code" is "SCRIPTING_DISABLED"

  Scenario: With scripting disabled a non-administrator is still refused
    Given scripting is disabled
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/admin/scripting/status"
    Then the response status is 403
    When the client calls POST "/api/v1/admin/scripting/reload"
    Then the response status is 403
