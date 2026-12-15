Feature: Backlog ranks

  The backlog (accepted and estimated stories outside sprints) keeps contiguous ranks from 1 whatever
  takes a story out of it or puts one in.

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "tm" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the story "A" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "B" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "C" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client is logged in as "po"

  Scenario: Planning a story from the backlog renumbers the stories left behind
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/plan" with body
      """
      {"sprintId": {sprint:S1}}
      """
    Then the response status is 200
    And the backlog of project "KAN" is ranked "B, C"

  Scenario: Auto planning renumbers the stories left in the backlog
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/auto-plan" with body
      """
      {"plannedVelocity": 3}
      """
    Then the response status is 200
    And the backlog of project "KAN" is ranked "B, C"

  Scenario: A story accepted after a planning goes after the last backlog story
    Given the story "Idea" exists in project "KAN" created by "tm"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:B}/plan" with body
      """
      {"sprintId": {sprint:S1}}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Idea}/accept"
    Then the response status is 200
    And the response field "$.rank" is the number 3
    And the backlog of project "KAN" is ranked "A, C, Idea"

  Scenario: Unplanning, returning to the sandbox and deleting keep the backlog contiguous
    Given the story "Idea" exists in project "KAN" created by "tm"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/plan" with body
      """
      {"sprintId": {sprint:S1}}
      """
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Idea}/accept"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A}/unplan"
    Then the backlog of project "KAN" is ranked "A, B, C, Idea"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:B}/return-to-sandbox"
    Then the backlog of project "KAN" is ranked "A, C, Idea"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/stories/{story:C}"
    Then the response status is 204
    And the backlog of project "KAN" is ranked "A, Idea"

  Scenario: Closing the last sprint puts its unfinished stories on top of a contiguous backlog
    Given the sprint "Live" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state IN_PROGRESS
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:B}/plan" with body
      """
      {"sprintId": {sprint:Live}}
      """
    And the backlog of project "KAN" is ranked "A, C"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:Live}/close"
    Then the response status is 200
    And the backlog of project "KAN" is ranked "B, A, C"

  Scenario: The V31 migration renumbers each backlog once, in its current order
    Given a separate database migrated to version 30
    And the separate database contains
      """
      insert into app_user (id, created_at, updated_at, username, email, first_name, last_name, language)
        values (1, current_timestamp, current_timestamp, 'owner', 'o@x.test', 'N', 'N', 'en');
      insert into team (id, created_at, updated_at, name, owner_id)
        values (1, current_timestamp, current_timestamp, 'Team', 1);
      insert into project (id, created_at, updated_at, pkey, name, start_date, team_id)
        values (10, current_timestamp, current_timestamp, 'AAA', 'First', current_date, 1),
               (11, current_timestamp, current_timestamp, 'BBB', 'Second', current_date, 1);
      insert into story (id, created_at, updated_at, project_id, uid, name, state, rank)
        values (100, current_timestamp, current_timestamp, 10, 1, 'a-late', 'ESTIMATED', 17),
               (101, current_timestamp, current_timestamp, 10, 2, 'a-tie-lower-id', 'ACCEPTED', 15),
               (102, current_timestamp, current_timestamp, 10, 3, 'a-tie-higher-id', 'ESTIMATED', 15),
               (103, current_timestamp, current_timestamp, 10, 4, 'a-first', 'ACCEPTED', 10),
               (104, current_timestamp, current_timestamp, 10, 5, 'a-sandbox', 'SUGGESTED', 7),
               (105, current_timestamp, current_timestamp, 10, 6, 'a-done', 'DONE', 15),
               (110, current_timestamp, current_timestamp, 11, 1, 'b-only', 'ESTIMATED', 16)
      """
    When the separate database is migrated to the latest version
    Then the separate database query "select name, rank from story order by id" returns "a-late|4, a-tie-lower-id|2, a-tie-higher-id|3, a-first|1, a-sandbox|7, a-done|15, b-only|1"
