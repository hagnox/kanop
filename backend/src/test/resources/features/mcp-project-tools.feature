@mcp
Feature: MCP project tools

  Background:
    Given the user "alice" exists
    And the user "sh" exists
    And the user "out" exists
    And the user "newbie" exists
    And the project "KAN" exists with owner "alice"
    And "sh" is STAKEHOLDER of project "KAN"

  Scenario: The project tools are listed with stable names
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_projects    |
      | get_project      |
      | create_project   |
      | update_project   |
      | list_members     |
      | set_member_roles |
      | remove_member    |
      | archive_project   |
      | unarchive_project |
      | delete_project    |
      | get_project_team  |
      | get_project_preferences    |
      | update_project_preferences |
      | create_sample_project      |
    And the MCP tool "remove_member" is marked destructive
    And the MCP tool "delete_project" is marked destructive

  Scenario: A member lists and reads the project
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "list_projects" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items
    And the MCP tool result item 0 field "$.pkey" is "KAN"
    When the client calls the MCP tool "get_project" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.pkey" is "KAN"

  Scenario: A user creates a project through the tool
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "create_project" with arguments
      """
      {"pkey": "NEW", "name": "New project", "startDate": "2030-01-01", "privateProject": true}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.pkey" is "NEW"

  Scenario: Invalid arguments are reported with the validation code
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "create_project" with arguments
      """
      {"pkey": "bad key", "name": "New project", "startDate": "2030-01-01", "privateProject": true}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario: The product owner manages members through the tools
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "set_member_roles" with arguments
      """
      {"projectId": {project:KAN}, "userId": {user:newbie}, "roles": ["TEAM_MEMBER"]}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "list_members" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool result has 3 items
    When the client calls the MCP tool "remove_member" with arguments
      """
      {"projectId": {project:KAN}, "userId": {user:newbie}}
      """
    Then the MCP tool call succeeds

  Scenario: A scrum master archives the project
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "archive_project" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.archived" is "true"

  Scenario: A stakeholder cannot change the project
    Given the client has an MCP token for the user "sh"
    When the client calls the MCP tool "archive_project" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "set_member_roles" with arguments
      """
      {"projectId": {project:KAN}, "userId": {user:newbie}, "roles": ["TEAM_MEMBER"]}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: A non-member does not see the project
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "get_project" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"
    When the client calls the MCP tool "list_projects" with arguments
      """
      {}
      """
    Then the MCP tool result has 0 items

  Scenario: An unauthenticated call is rejected
    When the client calls the MCP tool "list_projects" with arguments
      """
      {}
      """
    Then the response status is 401
    And the response header "WWW-Authenticate" contains "resource_metadata"

  Scenario: The project type is chosen, changed and enforced through the tools
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "create_project" with arguments
      """
      {"pkey": "FLOW", "name": "Flow", "startDate": "2030-01-01", "privateProject": true, "type": "KANBAN"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.type" is "KANBAN"
    When the client calls the MCP tool "list_releases" with arguments
      """
      {"projectId": {project:FLOW}}
      """
    Then the MCP tool call fails with "PROJECT_TYPE_MISMATCH"
    When the client calls the MCP tool "update_project" with arguments
      """
      {"projectId": {project:FLOW}, "name": "Flow", "startDate": "2030-01-01", "privateProject": true, "planningPoker": "FIBONACCI", "type": "SCRUM"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.type" is "SCRUM"
    When the client calls the MCP tool "list_kanban_stories" with arguments
      """
      {"projectId": {project:FLOW}}
      """
    Then the MCP tool call fails with "PROJECT_TYPE_MISMATCH"

  Scenario: An administrator unarchives a project, the owner deletes it
    Given the administrator "root" exists
    And the project "KAN" is archived
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "unarchive_project" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "root"
    When the client calls the MCP tool "unarchive_project" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.archived" is "false"
    Given the client has an MCP token for the user "sh"
    When the client calls the MCP tool "delete_project" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "delete_project" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "get_project" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"

  Scenario: Anyone reading a project reads its team, outsiders do not
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "get_project_team" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "Team KAN"
    And the MCP tool result field "$.owner.username" is "alice"
    And the MCP tool result field "$.members[0].user.username" is "alice"
    Given the client has an MCP token for the user "sh"
    When the client calls the MCP tool "get_project_team" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.members" is "[]"
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "get_project_team" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"
    When the client calls the MCP tool "delete_project" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"

  Scenario: Members read the preferences, the Product Owner and the Scrum Master change them
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "update_project_preferences" with arguments
      """
      {"projectId": {project:KAN}, "timeZone": "Europe/Paris", "urgentTaskLimit": 3}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.timeZone" is "Europe/Paris"
    Given the client has an MCP token for the user "sh"
    When the client calls the MCP tool "get_project_preferences" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.effectiveTimeZone" is "Europe/Paris"
    When the client calls the MCP tool "update_project_preferences" with arguments
      """
      {"projectId": {project:KAN}, "urgentTaskLimit": 1}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "get_project_preferences" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"

  Scenario: A user creates the sample project
    Given the client has an MCP token for the user "newbie"
    When the client calls the MCP tool "create_sample_project" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.pkey" is "PETNEWBIE"
    And the MCP tool result field "$.name" is "Peetic newbie"
