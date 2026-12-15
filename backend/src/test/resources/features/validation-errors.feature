@mcp
Feature: Validation errors name the field and the limit

  Background:
    Given the user "alice" exists
    And the project "KAN" exists with owner "alice"
    And the story "Login" exists in project "KAN" created by "alice" with state ESTIMATED

  Scenario Outline: An MCP tool refuses an invalid value and says which field and which limit
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "<tool>" with arguments
      """
      <arguments>
      """
    Then the MCP tool call fails with exactly "VALIDATION_ERROR: <field>: <limit>"
    And the MCP tool error field "$.code" is "VALIDATION_ERROR"
    And the MCP tool error field "$.message" is "<field>: <limit>"
    And the MCP tool error field "$.fields['<field>']" is "<limit>"

    Examples:
      | tool                   | arguments                                                                                                  | field       | limit                  |
      | create_story           | {"projectId": {project:KAN}, "name": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}                                                             | name        | at most 100 characters |
      | create_task            | {"projectId": {project:KAN}, "storyId": {story:Login}, "name": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}                                   | name        | at most 100 characters |
      | create_feature         | {"projectId": {project:KAN}, "name": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}                                                             | name        | at most 100 characters |
      | create_release         | {"projectId": {project:KAN}, "name": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "startDate": "2030-01-01", "endDate": "2030-03-31"}         | name        | at most 100 characters |
      | create_acceptance_test | {"projectId": {project:KAN}, "storyId": {story:Login}, "name": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}                                   | name        | at most 255 characters |
      | create_doc_page        | {"projectId": {project:KAN}, "title": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}                                                            | title       | at most 255 characters |
      | create_task            | {"projectId": {project:KAN}, "storyId": {story:Login}, "name": "   "}                                     | name        | must not be blank      |
      | create_task            | {"projectId": {project:KAN}, "storyId": {story:Login}, "name": "Form", "estimation": -1}                  | estimation  | at least 0             |
      | create_task            | {"projectId": {project:KAN}, "storyId": {story:Login}, "name": "Form", "color": "red"}                    | color       | invalid format         |
      | create_feature         | {"projectId": {project:KAN}, "name": "Login", "tags": ["t1","t2","t3","t4","t5","t6","t7","t8","t9","t10","t11","t12","t13","t14","t15","t16","t17","t18","t19","t20","t21"]}                                             | tags        | at most 20 items       |
      | create_feature         | {"projectId": {project:KAN}, "name": "Login", "tags": ["ok", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]}                                     | tags[1]     | at most 50 characters  |

  Scenario: Every invalid field is named, in alphabetical order, without the rejected value
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "create_task" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "name": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "estimation": -1}
      """
    Then the MCP tool call fails with exactly "VALIDATION_ERROR: estimation: at least 0; name: at most 100 characters"
    And the MCP tool error field "$.fields.estimation" is "at least 0"
    And the MCP tool error field "$.fields.name" is "at most 100 characters"
    And the MCP tool result text does not contain "aaaa"
    And the task "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" does not exist

  Scenario: The REST API names the field and the limit in the same words
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/tasks" with body
      """
      {"name": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "estimation": -1}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"
    And the response field "$.message" is "Validation failed"
    And the response field "$.fields.name" is "at most 100 characters"
    And the response field "$.fields.estimation" is "at least 0"
