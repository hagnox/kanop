@mcp @scripting-admin
Feature: MCP scripting administration tools

  Background:
    Given the user "alice" exists
    And the user "bob" exists
    And the user "hookbot" exists
    And the user "schedbot" exists
    And the administrator "root" exists
    And the scripting configuration is reloaded

  Scenario: The scripting tools are listed and running a schedule or a mapping is destructive
    Given the client has an MCP token for the user "root"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | get_scripting_status   |
      | reload_scripting       |
      | list_script_runs       |
      | list_script_jobs       |
      | retry_script_job       |
      | run_script_schedule    |
      | preview_script_mapping |
      | run_script_mapping     |
    And the MCP tool "run_script_mapping" is marked destructive
    And the MCP tool "run_script_schedule" is marked destructive

  Scenario: An administrator reads the status, reloads, runs a schedule and lists its runs
    Given the project "SCH" exists with owner "alice"
    And "schedbot" is TEAM_MEMBER of project "SCH"
    And the client has an MCP token for the user "root"
    When the client calls the MCP tool "get_scripting_status" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.enabled" is "true"
    When the client calls the MCP tool "reload_scripting" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.enabled" is "true"
    When the client calls the MCP tool "run_script_schedule" with arguments
      """
      {"name": "nightly-report"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.status" is "SUCCESS"
    And the MCP tool result field "$.trigger" is "manual"
    When the client calls the MCP tool "list_script_runs" with arguments
      """
      {"kind": "SCHEDULE", "name": "nightly-report", "size": 1}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.total" is "1"
    And the MCP tool result field "$.items[0].runAs" is "schedbot"

  Scenario: An administrator retries a dead job
    Given the hook job "comment-on-accept" exists with the status DEAD
    And the client has an MCP token for the user "root"
    When the client calls the MCP tool "list_script_jobs" with arguments
      """
      {"status": "DEAD"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.total" is "1"
    And the MCP tool result field "$.items[0].hook" is "comment-on-accept"
    And the MCP tool result body does not contain "payload"
    When the client calls the MCP tool "retry_script_job" with arguments
      """
      {"jobId": {job:comment-on-accept}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.status" is "PENDING"
    And the MCP tool result field "$.attempts" is "0"

  Scenario: An administrator previews a mapping, then applies it
    Given the project "MAP" exists with owner "alice"
    And the IdM returns the memberships
      """
      {"memberships": [
        {"user": {"username": "bob"}, "projectKey": "MAP", "roles": ["PRODUCT_OWNER"]}
      ]}
      """
    And the client has an MCP token for the user "root"
    When the client calls the MCP tool "preview_script_mapping" with arguments
      """
      {"name": "idm-sync"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.applied" is "false"
    And the MCP tool result field "$.counts.added" is "1"
    And "bob" has no membership in the project "MAP"
    When the client calls the MCP tool "run_script_mapping" with arguments
      """
      {"name": "idm-sync"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.applied" is "true"
    And "bob" has the roles "PRODUCT_OWNER" in the project "MAP" from the mapping "idm-sync"

  Scenario: The scripting tools report the domain errors
    Given the hook job "comment-on-accept" exists with the status DONE
    And the client has an MCP token for the user "root"
    When the client calls the MCP tool "retry_script_job" with arguments
      """
      {"jobId": {job:comment-on-accept}}
      """
    Then the MCP tool call fails with "INVALID_JOB_STATE"
    When the client calls the MCP tool "retry_script_job" with arguments
      """
      {"jobId": 999999}
      """
    Then the MCP tool call fails with "JOB_NOT_FOUND"
    When the client calls the MCP tool "run_script_schedule" with arguments
      """
      {"name": "nope"}
      """
    Then the MCP tool call fails with "SCRIPT_NOT_FOUND"
    When the client calls the MCP tool "preview_script_mapping" with arguments
      """
      {"name": "nope"}
      """
    Then the MCP tool call fails with "SCRIPT_NOT_FOUND"
    When the client calls the MCP tool "run_script_mapping" with arguments
      """
      {"name": "sso-groups"}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"
    When the client calls the MCP tool "list_script_runs" with arguments
      """
      {"size": 101}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario Outline: A non-administrator is refused on every scripting tool
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "<tool>" with arguments
      """
      <arguments>
      """
    Then the MCP tool call fails with exactly "FORBIDDEN: Access denied"

    Examples:
      | tool                   | arguments                |
      | get_scripting_status   | {}                       |
      | reload_scripting       | {}                       |
      | list_script_runs       | {}                       |
      | list_script_jobs       | {}                       |
      | retry_script_job       | {"jobId": 1}             |
      | run_script_schedule    | {"name": "nightly-report"} |
      | preview_script_mapping | {"name": "idm-sync"}     |
      | run_script_mapping     | {"name": "idm-sync"}     |

  Scenario: With scripting disabled the status says so and the other tools answer SCRIPTING_DISABLED
    Given scripting is disabled
    And the client has an MCP token for the user "root"
    When the client calls the MCP tool "get_scripting_status" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.enabled" is "false"
    And the MCP tool result field "$.files" is "[]"

  Scenario Outline: With scripting disabled every tool but the status answers SCRIPTING_DISABLED
    Given scripting is disabled
    And the client has an MCP token for the user "root"
    When the client calls the MCP tool "<tool>" with arguments
      """
      <arguments>
      """
    Then the MCP tool call fails with "SCRIPTING_DISABLED"

    Examples:
      | tool                   | arguments                  |
      | reload_scripting       | {}                         |
      | list_script_runs       | {}                         |
      | list_script_jobs       | {}                         |
      | retry_script_job       | {"jobId": 1}               |
      | run_script_schedule    | {"name": "nightly-report"} |
      | preview_script_mapping | {"name": "idm-sync"}       |
      | run_script_mapping     | {"name": "idm-sync"}       |

  Scenario Outline: With scripting disabled a non-administrator is still refused
    Given scripting is disabled
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "<tool>" with arguments
      """
      <arguments>
      """
    Then the MCP tool call fails with exactly "FORBIDDEN: Access denied"

    Examples:
      | tool                 | arguments            |
      | get_scripting_status | {}                   |
      | reload_scripting     | {}                   |
      | run_script_mapping   | {"name": "idm-sync"} |

  Scenario: An unauthenticated scripting call is rejected
    When the client calls the MCP tool "get_scripting_status" with arguments
      """
      {}
      """
    Then the response status is 401
