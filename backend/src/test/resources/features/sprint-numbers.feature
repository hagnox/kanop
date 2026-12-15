Feature: Sprint numbers per project and readable references

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS

  Scenario: A new sprint takes the next number of the project, in any release
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints" with body
      """
      {"goal": "First", "startDate": "2030-01-01", "endDate": "2030-01-14"}
      """
    Then the response status is 201
    And the response field "$.orderNumber" is the number 1
    And the response field "$.number" is the number 1
    And the response field "$.index" is the number 1
    And the response field "$.ref" is "S1"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints/generate" with body
      """
      {"durationDays": 14}
      """
    Then the response status is 201
    And the response field "$[0].number" is the number 2
    And the response field "$[0].ref" is "S2"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases" with body
      """
      {"name": "R2", "startDate": "2030-04-01", "endDate": "2030-06-30"}
      """
    Then the response status is 201
    And the response field "$.orderNumber" is the number 2
    And the response field "$.ref" is "R2"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R2}/sprints" with body
      """
      {"goal": "Other release", "startDate": "2030-04-01", "endDate": "2030-04-14"}
      """
    Then the response status is 201
    And the response field "$.orderNumber" is the number 1
    And the response field "$.number" is the number 7
    And the response field "$.ref" is "S7"

  Scenario: The number of a deleted sprint is never given again
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints" with body
      """
      {"goal": "First", "startDate": "2030-01-01", "endDate": "2030-01-14"}
      """
    And the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints" with body
      """
      {"goal": "Second", "startDate": "2030-01-15", "endDate": "2030-01-28"}
      """
    Then the response field "$.number" is the number 2
    When the client calls DELETE "/api/v1/projects/{project:KAN}/sprints/{sprint:Second}"
    Then the response status is 204
    When the client calls POST "/api/v1/projects/{project:KAN}/releases/{release:R1}/sprints" with body
      """
      {"goal": "Third", "startDate": "2030-01-15", "endDate": "2030-01-28"}
      """
    Then the response status is 201
    And the response field "$.orderNumber" is the number 2
    And the response field "$.number" is the number 3
    And the response field "$.ref" is "S3"

  Scenario: Numbers are counted per project
    Given the project "CRM" exists with owner "po"
    And the release "C1" exists in project "CRM" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "K1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:CRM}/releases/{release:C1}/sprints" with body
      """
      {"goal": "C first", "startDate": "2030-01-01", "endDate": "2030-01-14"}
      """
    Then the response status is 201
    And the response field "$.number" is the number 1

  Scenario: Deleting a release moves the next releases up, keeping one rank per release
    Given the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the release "R3" exists in project "KAN" from "2030-07-01" to "2030-09-30" with state WAIT
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/releases/{release:R2}"
    Then the response status is 204
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R3}"
    Then the response field "$.orderNumber" is the number 2
    And the response field "$.ref" is "R2"

  Scenario: A story carries its reference built from the project key
    Given the story "Login" exists in project "KAN" created by "po"
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}"
    Then the response status is 200
    And the response field "$.ref" is "KAN-1"

  Scenario: The V68 migration numbers the existing sprints by release then sprint order, per project
    Given a separate database migrated to version 67
    And the separate database contains
      """
      insert into app_user (id, created_at, updated_at, username, email, first_name, last_name, language)
        values (1, current_timestamp, current_timestamp, 'owner', 'o@x.test', 'N', 'N', 'en');
      insert into team (id, created_at, updated_at, name, owner_id)
        values (1, current_timestamp, current_timestamp, 'Team', 1);
      insert into project (id, created_at, updated_at, pkey, name, start_date, team_id)
        values (10, current_timestamp, current_timestamp, 'AAA', 'First', current_date, 1),
               (11, current_timestamp, current_timestamp, 'BBB', 'Second', current_date, 1),
               (12, current_timestamp, current_timestamp, 'CCC', 'Empty', current_date, 1);
      insert into project_release (id, created_at, updated_at, project_id, name, start_date, end_date, order_number)
        values (20, current_timestamp, current_timestamp, 10, 'a-second', '2030-04-01', '2030-06-30', 2),
               (21, current_timestamp, current_timestamp, 10, 'a-first', '2030-01-01', '2030-03-31', 1),
               (22, current_timestamp, current_timestamp, 11, 'b-only', '2030-01-01', '2030-03-31', 1),
               (23, current_timestamp, current_timestamp, 11, 'b-same-rank', '2030-04-01', '2030-06-30', 1);
      insert into sprint (id, created_at, updated_at, release_id, order_number, goal, start_date, end_date)
        values (30, current_timestamp, current_timestamp, 20, 1, 'a2-1', '2030-04-01', '2030-04-14'),
               (31, current_timestamp, current_timestamp, 21, 2, 'a1-2', '2030-01-15', '2030-01-28'),
               (32, current_timestamp, current_timestamp, 21, 1, 'a1-1', '2030-01-01', '2030-01-14'),
               (33, current_timestamp, current_timestamp, 20, 2, 'a2-2', '2030-04-15', '2030-04-28'),
               (34, current_timestamp, current_timestamp, 22, 1, 'b1-1', '2030-01-01', '2030-01-14')
      """
    When the separate database is migrated to the latest version
    Then the separate database query "select goal, project_id, number from sprint order by id" returns "a2-1|10|3, a1-2|10|2, a1-1|10|1, a2-2|10|4, b1-1|11|1"
    And the separate database query "select id, last_sprint_number from project order by id" returns "10|4, 11|1, 12|0"
    And the separate database query "select name, order_number from project_release order by id" returns "a-second|2, a-first|1, b-only|1, b-same-rank|2"
