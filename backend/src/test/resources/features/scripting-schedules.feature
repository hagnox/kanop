Feature: Scheduled scripts

  Background:
    Given the user "alice" exists
    And the user "schedbot" exists
    And the scripting configuration is reloaded

  Scenario: Schedule files are validated when loaded
    Then the scripting file "schedules/nightly-report.json" is OK
    And the scripting file "schedules/invalid-cron.json" is rejected with a message containing "invalid cron every day"
    And the scripting file "schedules/invalid-zone.json" is rejected with a message containing "unknown zone Mars/Olympus"

  Scenario: A schedule without its runAs user is rejected on reload
    Given the user "schedbot" is disabled
    And the scripting configuration is reloaded
    Then the scripting file "schedules/nightly-report.json" is rejected with a message containing "runAs user schedbot does not exist or is disabled"

  Scenario: A schedule runs as its runAs user and is recorded in the history
    Given the project "SCH" exists with owner "alice"
    And "schedbot" is TEAM_MEMBER of project "SCH"
    When the schedule "nightly-report" is run
    Then the schedule run outcome is RAN
    And the schedule "nightly-report" has 1 run with the status SUCCESS
    And the last run of the schedule "nightly-report" ran as "schedbot" with the trigger "manual"
    And the remote system received 1 request

  Scenario: A schedule keeps the permissions of its runAs user
    Given the project "SCH" exists with owner "alice"
    When the schedule "nightly-report" is run
    Then the schedule "nightly-report" has 1 run with the status FAILED
    And the remote system received 0 requests

  Scenario: An unknown schedule is not run
    When the schedule "nope" is run
    Then the schedule run outcome is UNKNOWN

  Scenario: A schedule never runs twice at the same time
    When the schedule "slow-schedule" is started in the background
    And the schedule "slow-schedule" is run
    Then the schedule run outcome is ALREADY_RUNNING
    When the background run of the schedule ends
    Then the schedule "slow-schedule" has 1 run with the status SUCCESS
    When the schedule "slow-schedule" is run
    Then the schedule run outcome is RAN

  Scenario: A schedule fires on its cron and is rescheduled on reload
    When the scripting file "schedules/ticker.json" is replaced by the variant "ticker.json"
    Then the schedule "ticker" runs on its own
    When the scripting file "schedules/ticker.json" is replaced by the variant "ticker-yearly.json"
    Then the schedule "ticker" does not run on its own for 2 seconds
