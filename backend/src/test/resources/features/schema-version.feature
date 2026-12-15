Feature: Kanop refuses a database migrated by a newer version

  A database restored from a newer Kanop, or left behind by a rollback without its pre-upgrade backup, holds
  migrations this version does not know. Starting on it could fail later or damage data: the start stops before
  anything is migrated, with a log line naming both versions and the rollback instructions. Each scenario
  starts the migration step of the application on a separate database.

  Scenario: A database with a migration from a newer version stops the start
    Given a separate database migrated to the latest version
    And the separate database records the migration "999" "from a newer version" applied by a newer Kanop
    When Kanop starts on the separate database
    Then Kanop refuses to start, saying "The database schema is at version 999, newer than version" and "the latest this version of Kanop knows"
    And the start log says "Roll back section of the Operations page"
    And the separate database query "select count(*) from flyway_schema_history" is unchanged

  Scenario: An upgrade applies the pending migrations as before
    Given a separate database migrated to version 40
    When Kanop starts on the separate database
    Then Kanop starts
    And the separate database is at the latest version

  Scenario: A database at the latest version starts without migrating
    Given a separate database migrated to the latest version
    When Kanop starts on the separate database
    Then Kanop starts
    And the separate database is at the latest version

  Scenario: An empty database is created from scratch
    Given an empty separate database
    When Kanop starts on the separate database
    Then Kanop starts
    And the separate database is at the latest version
