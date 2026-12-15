Feature: Scripting safety: hook data scope, fail-closed validation hooks, fair and bounded runs

  Background:
    Given the user "alice" exists
    And the user "hookbot" exists
    And the administrator "root" exists
    And the scripting configuration is reloaded

  Scenario: A hook without project filter never runs with the data of a project its runAs user cannot read
    Given the scripting file "hooks/scope-all.json" is replaced by the variant "scope-all.json"
    And the project "HIDDEN" exists with owner "alice"
    And the project "SHARED" exists with owner "alice"
    And "hookbot" is STAKEHOLDER of project "SHARED"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:HIDDEN}/stories" with body
      """
      {"name": "Secret plan", "type": "USER_STORY"}
      """
    Then the response status is 201
    When the client calls POST "/api/v1/projects/{project:SHARED}/stories" with body
      """
      {"name": "Shared plan", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the job of the hook "scope-all" ends with the status DONE
    And 1 job of the hook "scope-all" is DONE
    And the remote system received 1 request
    And the hook "scope-all" has 1 run with the status SUCCESS

  Scenario: A validation hook without project filter leaves alone the projects its runAs user cannot read
    Given the scripting file "hooks/scope-all-sync.json" is replaced by the variant "scope-all-sync.json"
    And the project "HIDDEN" exists with owner "alice"
    And the project "SHARED" exists with owner "alice"
    And "hookbot" is STAKEHOLDER of project "SHARED"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:HIDDEN}/stories" with body
      """
      {"name": "Secret plan", "type": "USER_STORY"}
      """
    Then the response status is 201
    When the client calls POST "/api/v1/projects/{project:SHARED}/stories" with body
      """
      {"name": "Shared plan", "type": "USER_STORY"}
      """
    Then the response status is 422
    And the response field "$.message" is "seen Shared plan"
    And the hook "scope-all-sync" has 1 run with the status REJECTED

  Scenario: An async hook aimed at a project its runAs user cannot read is skipped without its data
    Given the project "BOXSEC" exists with owner "alice"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:BOXSEC}/stories" with body
      """
      {"name": "Ticket", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the job of the hook "crm-sync" ends with the status DEAD
    And the job of the hook "crm-sync" was attempted 0 times
    And the job of the hook "crm-sync" failed with an error containing "PROJECT_NOT_VISIBLE: runAs hookbot cannot read the project BOXSEC"
    And the hook "crm-sync" has 0 runs with the status SUCCESS
    And the remote system received 0 requests

  Scenario: A validation hook aimed at a project its runAs user cannot read refuses the change
    Given the project "SCR" exists with owner "alice"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:SCR}/stories" with body
      """
      {"name": "Checkout", "type": "USER_STORY"}
      """
    Then the response status is 422
    And the response field "$.code" is "SCRIPT_REJECTED"
    And the response field "$.message" is "Refused by the validation hook reject-forbidden-name"
    And the story "Checkout" does not exist
    And the last run of the hook "reject-forbidden-name" failed with an error containing "PROJECT_NOT_VISIBLE"

  Scenario: A job whose runAs user lost access to the project is not run again
    Given the project "SCRFAIL" exists with owner "alice"
    And "hookbot" is STAKEHOLDER of project "SCRFAIL"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:SCRFAIL}/stories" with body
      """
      {"name": "Export", "type": "USER_STORY"}
      """
    Then the job of the hook "always-fails" ends with the status DEAD
    And the hook "always-fails" has 3 runs with the status FAILED
    Given "hookbot" is no longer a member of project "SCRFAIL"
    And the client is logged in as "root"
    When the client calls POST "/api/v1/admin/scripting/jobs/{job:always-fails}/retry"
    Then the response status is 200
    And the job of the hook "always-fails" ends with the status DEAD
    And the job of the hook "always-fails" failed with an error containing "PROJECT_NOT_VISIBLE"
    And the hook "always-fails" has 3 runs with the status FAILED

  Scenario: A validation hook whose runAs user is disabled refuses the change after a reload
    Given the project "SCR" exists with owner "alice"
    And "hookbot" is STAKEHOLDER of project "SCR"
    And the user "hookbot" is disabled
    And the scripting configuration is reloaded
    And the client is logged in as "alice"
    Then the scripting file "hooks/reject-forbidden-name.json" is rejected with a message containing "are refused until the file is fixed"
    When the client calls POST "/api/v1/projects/{project:SCR}/stories" with body
      """
      {"name": "Checkout", "type": "USER_STORY"}
      """
    Then the response status is 422
    And the response field "$.code" is "SCRIPT_REJECTED"
    And the response field "$.message" is "Refused by the validation hook reject-forbidden-name"
    And the story "Checkout" does not exist
    And the last run of the hook "reject-forbidden-name" failed with an error containing "HOOK_INVALID"

  Scenario: A validation hook broken by an edit refuses the changes until it is fixed
    Given the project "SCR" exists with owner "alice"
    And "hookbot" is STAKEHOLDER of project "SCR"
    And the client is logged in as "alice"
    When the scripting file "hooks/reject-forbidden-name.json" is replaced by the variant "broken-sync-hook.json"
    Then the scripting file "hooks/reject-forbidden-name.json" is rejected with a message containing "invalid JSON"
    When the client calls POST "/api/v1/projects/{project:SCR}/stories" with body
      """
      {"name": "Checkout", "type": "USER_STORY"}
      """
    Then the response status is 422
    And the response field "$.message" is "Refused by the validation hook reject-forbidden-name"
    When the scripting file "hooks/reject-forbidden-name.json" is restored
    And the client calls POST "/api/v1/projects/{project:SCR}/stories" with body
      """
      {"name": "Checkout", "type": "USER_STORY"}
      """
    Then the response status is 201

  Scenario: The async jobs of one busy project do not hold back the other projects
    Given the project "FLOOD" exists with owner "alice"
    And the project "CALM" exists with owner "alice"
    And "hookbot" is PRODUCT_OWNER of project "FLOOD"
    And "hookbot" is PRODUCT_OWNER of project "CALM"
    And the remote system holds the requests to "hold.example.test/FLOOD"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:FLOOD}/stories" with body
      """
      {"name": "Flood one", "type": "USER_STORY"}
      """
    And the client calls POST "/api/v1/projects/{project:FLOOD}/stories" with body
      """
      {"name": "Flood two", "type": "USER_STORY"}
      """
    And the client calls POST "/api/v1/projects/{project:FLOOD}/stories" with body
      """
      {"name": "Flood three", "type": "USER_STORY"}
      """
    And the client calls POST "/api/v1/projects/{project:CALM}/stories" with body
      """
      {"name": "Calm", "type": "USER_STORY"}
      """
    Then the story "Calm" gets a comment containing "held call done"
    # The comment is committed by the script before the worker marks the CALM job DONE: wait for that, not for time.
    And 1 job of the hook "hold-remote" ends with the status DONE
    And 1 job of the hook "hold-remote" is RUNNING
    And 2 jobs of the hook "hold-remote" are PENDING
    When the remote system releases the held requests
    Then 4 jobs of the hook "hold-remote" end with the status DONE

  Scenario: When every script run slot is busy, calls are refused for a moment and jobs wait their turn
    Given the project "SCR" exists with owner "alice"
    And "hookbot" is STAKEHOLDER of project "SCR"
    And the project "BOXSEC" exists with owner "alice"
    And "hookbot" is PRODUCT_OWNER of project "BOXSEC"
    And every script run slot is taken
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:SCR}/stories" with body
      """
      {"name": "Checkout", "type": "USER_STORY"}
      """
    Then the response status is 503
    And the response field "$.code" is "TEMPORARILY_UNAVAILABLE"
    And the response header "Retry-After" is not null
    And the story "Checkout" does not exist
    When the client calls POST "/api/v1/projects/{project:BOXSEC}/stories" with body
      """
      {"name": "Ticket", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the remote system received 0 requests
    When the script run slots are free again
    Then the job of the hook "crm-sync" ends with the status DONE
    And the job of the hook "crm-sync" was attempted 1 time

  Scenario: Script error text reaches the logs and the job without control characters
    Given the project "BOXNOISE" exists with owner "alice"
    And "hookbot" is PRODUCT_OWNER of project "BOXNOISE"
    And the scripting logs are captured
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:BOXNOISE}/stories" with body
      """
      {"name": "Noise", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the job of the hook "noisy-error" ends with the status DEAD
    And the job of the hook "noisy-error" failed with an error containing "line one INFO forged log line"
    And the job of the hook "noisy-error" error has no control character
    And the scripting logs contain "forged log line"
    And the scripting logs contain "txt.exe"
    And no scripting log line contains a control character

  Scenario: A script cannot use the secret of an endpoint
    Given the scripting file "kanop-scripting.json" is replaced by the variant "global-with-endpoint-secret.json"
    And the project "BOXEPS" exists with owner "alice"
    And "hookbot" is PRODUCT_OWNER of project "BOXEPS"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:BOXEPS}/stories" with body
      """
      {"name": "Probe", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the job of the hook "endpoint-secret-probe" ends with the status DEAD
    And the job of the hook "endpoint-secret-probe" failed with an error containing "SECRET_NOT_AVAILABLE: WEBHOOK_SECRET"
    And the remote system received 0 requests
