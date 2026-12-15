Feature: Audit log API

  The audit log of the whole instance, read by administrators only.

  Background:
    Given the user "alice" exists
    And the user "bob" exists
    And the administrator "root" exists
    And the project "KAN" exists with owner "alice"

  Scenario: A failed then a successful sign-in are recorded, without the password
    Given the client calls from the address "203.0.113.7"
    When the client logs in as "alice" with password "not-the-password"
    And the client logs in as "alice" with password "correct-horse-battery"
    And the client is logged in as "root"
    And the client calls GET "/api/v1/admin/audit-events?action=SIGN_IN"
    Then the response status is 200
    And the response field "$.total" is the number 2
    And the response field "$.items[0].outcome" is "SUCCESS"
    And the response field "$.items[0].actorName" is "alice"
    And the response field "$.items[0].ipAddress" is "203.0.113.7"
    And the response field "$.items[1].outcome" is "FAILURE"
    And the response field "$.items[1].actorName" is "alice"
    And the response field "$.items[1].actorId" is null
    And the response field "$.items[1].detail" is "password: BAD_CREDENTIALS"
    And the response body does not contain "not-the-password"
    And the response body does not contain "correct-horse-battery"

  Scenario: Token creation and revocation and a change of administrator right are recorded and filtered
    Given the client is logged in as "alice"
    And the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop", "scopes": ["kanop.api"]}
      """
    And the client calls DELETE "/api/v1/me/tokens/{token:laptop}"
    And the client is logged in as "root"
    And the client calls PUT "/api/v1/admin/users/{user:bob}/admin" with body
      """
      {"admin": true}
      """
    When the client calls GET "/api/v1/admin/audit-events?actor=ALICE"
    Then the response field "$.total" is the number 2
    And the response field "$.items[0].action" is "TOKEN_REVOKED"
    And the response field "$.items[0].targetLabel" is "laptop"
    And the response field "$.items[1].action" is "TOKEN_CREATED"
    And the response field "$.items[1].detail" is "scopes: kanop.api, 30 days, write, all projects"
    And the response body does not contain "eyJ"
    When the client calls GET "/api/v1/admin/audit-events?action=ADMIN_GRANTED"
    Then the response field "$.total" is the number 1
    And the response field "$.items[0].actorName" is "root"
    And the response field "$.items[0].targetType" is "USER"
    And the response field "$.items[0].targetLabel" is "bob"

  Scenario: Memberships of teams and projects are recorded with the role
    Given the user "carol" exists
    And the client is logged in as "alice"
    And the client calls PUT "/api/v1/projects/{project:KAN}/members/{user:carol}" with body
      """
      {"roles": ["TEAM_MEMBER"]}
      """
    And the client calls DELETE "/api/v1/projects/{project:KAN}/members/{user:carol}"
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/audit-events?actor=alice"
    Then the response field "$.items[0].action" is "PROJECT_MEMBER_REMOVED"
    And the response field "$.items[0].targetLabel" is "KAN"
    And the response field "$.items[0].detail" is "carol"
    And the response field "$.items[1].action" is "PROJECT_MEMBER_SET"
    And the response field "$.items[1].detail" is "carol: [TEAM_MEMBER]"

  Scenario: Changes that change nothing are not recorded
    Given the user "carol" exists with first name "Carol" and last name "Petit"
    And the client is logged in as "alice"
    And the client calls PUT "/api/v1/teams/{team:Team KAN}/members/{user:bob}" with body
      """
      {"role": "TEAM_MEMBER"}
      """
    And the client calls PUT "/api/v1/teams/{team:Team KAN}/members/{user:bob}" with body
      """
      {"role": "TEAM_MEMBER"}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/members/{user:carol}" with body
      """
      {"roles": ["STAKEHOLDER"]}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/members/{user:carol}" with body
      """
      {"roles": ["STAKEHOLDER"]}
      """
    And the client is logged in as "root"
    And the client calls PUT "/api/v1/admin/users/{user:carol}" with body
      """
      {"username": "carol", "email": "carol@example.org", "firstName": "Carol", "lastName": "Petit"}
      """
    And the response status is 200
    When the client calls GET "/api/v1/admin/audit-events?action=TEAM_MEMBER_SET"
    Then the response field "$.total" is the number 1
    When the client calls GET "/api/v1/admin/audit-events?action=PROJECT_MEMBER_SET"
    Then the response field "$.total" is the number 1
    When the client calls GET "/api/v1/admin/audit-events?action=USER_UPDATED"
    Then the response field "$.total" is the number 0
    When the client calls PUT "/api/v1/admin/users/{user:carol}" with body
      """
      {"username": "carol", "email": "carol@example.org", "firstName": "Caroline", "lastName": "Petit"}
      """
    And the client calls GET "/api/v1/admin/audit-events?action=USER_UPDATED"
    Then the response field "$.total" is the number 1

  Scenario: Sign-ins refused by the throttle are not recorded
    When the client logs in as "alice" with password "wrong-password-value"
    And the client logs in as "alice" with password "wrong-password-value"
    And the client logs in as "alice" with password "wrong-password-value"
    And the client logs in as "alice" with password "correct-horse-battery"
    And the response status is 429
    And the client logs in as "alice" with password "correct-horse-battery"
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/audit-events?actor=alice&action=SIGN_IN"
    Then the response field "$.total" is the number 3
    And the response body does not contain "RATE_LIMITED"

  Scenario: Days filter the events by the server's zone, both ends included
    Given the client is logged in as "root"
    And the client calls PUT "/api/v1/admin/users/{user:bob}/enabled" with body
      """
      {"enabled": false}
      """
    When the client calls GET "/api/v1/admin/audit-events?from=2000-01-01&to=2000-01-31"
    Then the response field "$.total" is the number 0
    When the client calls GET "/api/v1/admin/audit-events?from=2000-01-01&outcome=SUCCESS"
    Then the response field "$.total" is the number 1
    And the response field "$.items[0].action" is "USER_DISABLED"

  Scenario: The CSV and JSON exports hold the events of the filtered list, with the same fields
    Given the client calls from the address "203.0.113.7"
    And the client logs in as "alice" with password "not-the-password"
    And the client logs in as "=1+1" with password "not-the-password"
    And the client logs in as "alice" with password "correct-horse-battery"
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/audit-events?action=SIGN_IN&outcome=FAILURE"
    Then the response field "$.total" is the number 2
    And the response field "$.items[0].actorName" is "=1+1"
    And the response field "$.items[1].actorName" is "alice"
    When the client calls GET "/api/v1/admin/audit-events/export?format=CSV&action=SIGN_IN&outcome=FAILURE"
    Then the response status is 200
    And the response header "Content-Type" is "text/csv;charset=UTF-8"
    And the response header "Content-Disposition" contains "attachment; filename=\"kanop-audit-"
    And the response header "Content-Disposition" contains ".csv\""
    And the response text has 3 lines
    And the response text contains "id,occurredAt,actorId,actorName,action,outcome,targetType,targetId,targetLabel,detail,ipAddress,source"
    And the response text contains ",,'=1+1,SIGN_IN,FAILURE,,,,password: BAD_CREDENTIALS,203.0.113.7"
    And the response text contains ",,alice,SIGN_IN,FAILURE,,,,password: BAD_CREDENTIALS,203.0.113.7"
    And the response body does not contain "not-the-password"
    When the client calls GET "/api/v1/admin/audit-events/export?format=JSON&action=SIGN_IN&outcome=FAILURE"
    Then the response status is 200
    And the response header "Content-Disposition" contains ".json\""
    And the response field "$.length()" is the number 2
    And the response field "$[0].actorName" is "=1+1"
    And the response field "$[1].actorName" is "alice"
    And the response field "$[1].detail" is "password: BAD_CREDENTIALS"
    And the response field "$[1].ipAddress" is "203.0.113.7"
    When the client calls GET "/api/v1/admin/audit-events?action=AUDIT_EXPORTED"
    Then the response field "$.total" is the number 2
    And the response field "$.items[0].actorName" is "root"
    And the response field "$.items[0].detail" is "JSON: action SIGN_IN, outcome FAILURE"
    And the response field "$.items[1].detail" is "CSV: action SIGN_IN, outcome FAILURE"

  Scenario: An export goes through every matching event in the order of the list
    Given 1201 audit events SCRIPTS_RELOADED by "root" were recorded on "2027-03-01"
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/audit-events/export?format=JSON&action=SCRIPTS_RELOADED"
    Then the response field "$.length()" is the number 1201
    And the response field "$[0].detail" is "event 1200"
    And the response field "$[600].detail" is "event 600"
    And the response field "$[1200].detail" is "event 0"
    When the client calls GET "/api/v1/admin/audit-events/export?format=CSV&action=SCRIPTS_RELOADED&from=2027-03-02"
    Then the response text has 1 lines

  Scenario: The MCP export returns the document and refuses more than 10000 events
    Given 10001 audit events SCRIPTS_RELOADED by "root" were recorded on "2027-03-01"
    And the client has an MCP token for the user "root"
    When the client calls the MCP tool "export_audit_events" with arguments
      """
      {"format": "CSV", "action": "USER_CREATED"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result text has 1 lines
    And the MCP tool result text contains "id,occurredAt,actorId,actorName"
    When the client calls the MCP tool "export_audit_events" with arguments
      """
      {"format": "JSON", "action": "SCRIPTS_RELOADED"}
      """
    Then the MCP tool call fails with "EXPORT_TOO_LARGE"
    When the client calls the MCP tool "export_audit_events" with arguments
      """
      {"format": "JSON", "action": "SCRIPTS_RELOADED", "to": "2027-02-28"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result text contains "[]"

  Scenario: Only an administrator exports the audit log
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/admin/audit-events/export?format=CSV"
    Then the response status is 403
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "export_audit_events" with arguments
      """
      {"format": "CSV"}
      """
    Then the MCP tool call fails with exactly "FORBIDDEN: Access denied"
    Given the client no longer sends a bearer token
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/audit-events?action=AUDIT_EXPORTED"
    Then the response field "$.total" is the number 0
    When the client calls GET "/api/v1/admin/audit-events/export?format=JSON"
    Then the response status is 200

  Scenario: Events older than the retention are purged, and the purge and the change are recorded
    Given 4 audit events SCRIPTS_RELOADED by "root" were recorded on "2027-01-10"
    And 2 audit events USER_CREATED by "root" were recorded on "2027-03-20"
    And the clock is at "2027-04-15T09:00:00Z"
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/audit-settings"
    Then the response status is 200
    And the response field "$.retentionDays" is the number 365
    When the audit purge runs
    And the client calls GET "/api/v1/admin/audit-events?action=SCRIPTS_RELOADED"
    Then the response field "$.total" is the number 4
    When the client calls PUT "/api/v1/admin/audit-settings" with body
      """
      {"retentionDays": 30}
      """
    Then the response status is 200
    And the response field "$.retentionDays" is the number 30
    Given the clock is at "2027-04-15T10:00:00Z"
    When the audit purge runs
    And the client calls GET "/api/v1/admin/audit-events?action=SCRIPTS_RELOADED"
    Then the response field "$.total" is the number 0
    When the client calls GET "/api/v1/admin/audit-events?action=USER_CREATED"
    Then the response field "$.total" is the number 2
    When the client calls GET "/api/v1/admin/audit-events?action=AUDIT_PURGED"
    Then the response field "$.total" is the number 1
    And the response field "$.items[0].actorName" is null
    And the response field "$.items[0].detail" is "4 events before 2027-03-16T10:00:00Z"
    When the client calls GET "/api/v1/admin/audit-events?action=AUDIT_SETTINGS_UPDATED"
    Then the response field "$.total" is the number 1
    And the response field "$.items[0].actorName" is "root"
    And the response field "$.items[0].detail" is "retention: 365 -> 30 days"
    When the audit purge runs
    And the client calls GET "/api/v1/admin/audit-events?action=AUDIT_PURGED"
    Then the response field "$.total" is the number 1

  Scenario Outline: The retention stays between 30 and 3650 days
    Given the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/audit-settings" with body
      """
      {"retentionDays": <days>}
      """
    Then the response status is <status>

    Examples:
      | days | status |
      | 29   | 400    |
      | 30   | 200    |
      | 3650 | 200    |
      | 3651 | 400    |
      | null | 400    |

  Scenario: Only an administrator reads and changes the retention
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/admin/audit-settings"
    Then the response status is 403
    When the client calls PUT "/api/v1/admin/audit-settings" with body
      """
      {"retentionDays": 90}
      """
    Then the response status is 403
    Given the client has an MCP token for the user "root"
    When the client calls the MCP tool "update_audit_settings" with arguments
      """
      {"retentionDays": 90}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.retentionDays" is "90"
    When the client calls the MCP tool "update_audit_settings" with arguments
      """
      {"retentionDays": 10}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"
    When the client calls the MCP tool "get_audit_settings" with arguments
      """
      {}
      """
    Then the MCP tool result field "$.retentionDays" is "90"

  Scenario Outline: Only administrators read the audit log
    Given "bob" is <role> of project "KAN"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/admin/audit-events"
    Then the response status is <status>

    Examples:
      | user  | role             | status |
      | root  | TEAM_MEMBER      | 200    |
      | alice | TEAM_MEMBER      | 403    |
      | bob   | PRODUCT_OWNER    | 403    |
      | bob   | SCRUM_MASTER     | 403    |

  Scenario: An anonymous client cannot read the audit log
    When the client calls GET "/api/v1/admin/audit-events"
    Then the response status is 401

  Scenario: A non-administrator is refused the audit log through MCP, and an administrator reads it
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "list_audit_events" with arguments
      """
      {}
      """
    Then the MCP tool call fails with exactly "FORBIDDEN: Access denied"
    Given the client has an MCP token for the user "root"
    When the client calls the MCP tool "list_audit_events" with arguments
      """
      {"action": "SIGN_IN", "size": 5}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.total" is "0"

  Scenario: The V65 migration drops the V64 tables and keeps their audit rows readable as token events
    Given a separate database migrated to version 64
    And the separate database contains
      """
      insert into app_user (id, created_at, updated_at, username, email, first_name, last_name, language)
        values (1, current_timestamp, current_timestamp, 'owner', 'o@x.test', 'N', 'N', 'en');
      insert into team (id, created_at, updated_at, name, owner_id)
        values (1, current_timestamp, current_timestamp, 'Team', 1);
      insert into project (id, created_at, updated_at, pkey, name, start_date, team_id)
        values (10, current_timestamp, current_timestamp, 'AAA', 'Kept', current_date, 1);
      insert into agent_account (id, created_at, updated_at, owner_id, name, jti, families, expires_at)
        values (5, current_timestamp, current_timestamp, 1, 'docs bot', 'jti-5', 'READ', current_timestamp);
      insert into agent_account_project (agent_id, project_id) values (5, 10);
      insert into audit_event (id, created_at, updated_at, occurred_at, actor_id, actor_name, action, outcome,
          target_type, target_id, target_label, detail)
        values (1, current_timestamp, current_timestamp, current_timestamp, 1, 'owner', 'AGENT_CREATED', 'SUCCESS',
                'AGENT', 5, 'docs bot', 'projects: AAA'),
               (2, current_timestamp, current_timestamp, current_timestamp, 1, 'owner', 'AGENT_REVOKED', 'SUCCESS',
                'AGENT', 5, 'docs bot', null),
               (3, current_timestamp, current_timestamp, current_timestamp, 1, 'owner', 'TOKEN_CREATED', 'SUCCESS',
                'TOKEN', 7, 'laptop', 'scopes: kanop.mcp')
      """
    When the separate database is migrated to the latest version
    Then the separate database is at the latest version
    And the separate database query "select action, target_type, coalesce(cast(target_id as varchar), '-'), target_label, detail from audit_event order by id" returns "TOKEN_CREATED|TOKEN|-|docs bot|agent account: projects: AAA, TOKEN_REVOKED|TOKEN|-|docs bot|agent account, TOKEN_CREATED|TOKEN|7|laptop|scopes: kanop.mcp"
    And the separate database query "select count(*) from information_schema.tables where lower(table_name) like 'agent_account%'" returns "0"
    And the separate database query "select pkey, name from project" returns "AAA|Kept"
