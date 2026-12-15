@mcp
Feature: MCP story template tools

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "tm" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And the story "Login" exists in project "KAN" created by "tm" with state ACCEPTED

  Scenario: The story template tools are listed with stable names
    Given the client has an MCP token for the user "po"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_story_templates  |
      | get_story_template    |
      | create_story_template |
      | update_story_template |
      | delete_story_template |
      | apply_story_template  |
    And the MCP tool "delete_story_template" is marked destructive

  Scenario: A Product Owner manages a template and a team member applies it
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "create_story_template" with arguments
      """
      {"projectId": {project:KAN}, "name": "Feature", "description": "Flow", "storyType": "USER_STORY", "tasks": [{"name": "Analyse", "estimation": 2}, {"name": "Code"}]}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.tasks[1].name" is "Code"
    When the client calls the MCP tool "update_story_template" with arguments
      """
      {"projectId": {project:KAN}, "templateId": {template:Feature}, "description": ""}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "Feature"
    And the MCP tool result field "$.storyType" is "USER_STORY"
    And the MCP tool result field "$.tasks[0].name" is "Analyse"
    When the client calls the MCP tool "list_story_templates" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool result has 1 items
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "apply_story_template" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "templateId": {template:Feature}}
      """
    Then the MCP tool call succeeds
    And the task "Analyse" has the estimation 2
    And the task "Code" has the state TODO
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "delete_story_template" with arguments
      """
      {"projectId": {project:KAN}, "templateId": {template:Feature}}
      """
    Then the MCP tool call succeeds

  Scenario: A story is created from a template through the tool
    Given the client has an MCP token for the user "po"
    And the client calls the MCP tool "create_story_template" with arguments
      """
      {"projectId": {project:KAN}, "name": "Defect", "storyType": "DEFECT", "tasks": [{"name": "Fix"}]}
      """
    When the client calls the MCP tool "create_story" with arguments
      """
      {"projectId": {project:KAN}, "name": "Crash", "templateId": {template:Defect}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.type" is "DEFECT"
    And the task "Fix" has the state TODO

  Scenario: A team member cannot create a template
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "create_story_template" with arguments
      """
      {"projectId": {project:KAN}, "name": "Feature"}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: An outsider sees nothing
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_story_templates" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"

  Scenario: A template color goes to the stories created from it through the tools
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "create_story_template" with arguments
      """
      {"projectId": {project:KAN}, "name": "Delivery", "storyType": "TECHNICAL", "color": "#00aa55"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.color" is "#00aa55"
    When the client calls the MCP tool "update_story_template" with arguments
      """
      {"projectId": {project:KAN}, "templateId": {template:Delivery}, "description": "Ship it"}
      """
    Then the MCP tool result field "$.color" is "#00aa55"
    When the client calls the MCP tool "create_story" with arguments
      """
      {"projectId": {project:KAN}, "name": "Ship 1.2", "templateId": {template:Delivery}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.color" is "#00aa55"
    When the client calls the MCP tool "update_story_template" with arguments
      """
      {"projectId": {project:KAN}, "templateId": {template:Delivery}, "color": ""}
      """
    Then the MCP tool result field "$.color" is "null"
