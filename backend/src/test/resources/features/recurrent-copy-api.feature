Feature: Copy recurrent tasks from the previous sprint

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And the project "KAN" has the tags "Ritual"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT

  Scenario: The recurrent tasks of the previous sprint are copied as new to-do tasks
    Given the client is logged in as "tm"
    And the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks" with body
      """
      {"name": "Daily meeting", "type": "RECURRENT", "estimation": 2, "tags": ["Ritual"]}
      """
    And the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks" with body
      """
      {"name": "Fix prod", "type": "URGENT"}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S2}/tasks/copy-recurrent"
    Then the response status is 201
    And the response field "$" has 1 items
    And the response field "$[0].name" is "Daily meeting"
    And the response field "$[0].type" is "RECURRENT"
    And the response field "$[0].state" is "TODO"
    And the response field "$[0].estimation" is the number 2
    And the response field "$[0].tags[0]" is "Ritual"
    And the response field "$[0].sprintId" is the id "{sprint:S2}"

  Scenario: The first sprint has nothing to copy from
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/tasks/copy-recurrent"
    Then the response status is 409
    And the response field "$.code" is "NO_PREVIOUS_SPRINT"

  Scenario: A previous sprint without recurrent task is refused
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S2}/tasks/copy-recurrent"
    Then the response status is 409
    And the response field "$.code" is "NO_RECURRENT_TASK"

  Scenario: A done sprint receives no copy
    Given the sprint "S0" exists in the release "R1" from "2030-01-29" to "2030-02-11" with state DONE
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S0}/tasks/copy-recurrent"
    Then the response status is 409
    And the response field "$.code" is "SPRINT_DONE"

  Scenario Outline: Copying recurrent tasks
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S2}/tasks/copy-recurrent"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 409    |
      | tm   | 409    |
      | sh   | 403    |
      | out  | 404    |
