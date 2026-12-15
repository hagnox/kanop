@mcp @teams
Feature: MCP team tools

  Background:
    Given the user "alice" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "po" exists
    And the user "newbie" exists
    And the administrator "root" exists
    And the project "KAN" exists with owner "alice"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "po" is PRODUCT_OWNER of project "KAN"

  Scenario: The team tools are listed and the removals are destructive
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_teams           |
      | get_team             |
      | create_team          |
      | update_team          |
      | delete_team          |
      | set_team_member_role |
      | remove_team_member   |
      | leave_team           |
      | change_project_team  |
      | change_team_owner    |
    And the MCP tool "delete_team" is marked destructive
    And the MCP tool "remove_team_member" is marked destructive
    And the MCP tool "leave_team" is marked destructive

  Scenario: A user creates a team, staffs it, renames it and moves a project into it
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "create_team" with arguments
      """
      {"name": "Rocket", "description": "Platform"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.owner.username" is "alice"
    When the client calls the MCP tool "set_team_member_role" with arguments
      """
      {"teamId": {team:Rocket}, "userId": {user:newbie}, "role": "TEAM_MEMBER"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.members[1].user.username" is "newbie"
    When the client calls the MCP tool "update_team" with arguments
      """
      {"teamId": {team:Rocket}, "name": "Rockets"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "Rockets"
    And the MCP tool result field "$.description" is "Platform"
    When the client calls the MCP tool "change_project_team" with arguments
      """
      {"projectId": {project:KAN}, "teamId": {team:Rockets}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.projects[0].pkey" is "KAN"
    When the client calls the MCP tool "list_teams" with arguments
      """
      {}
      """
    Then the MCP tool result has 2 items
    When the client calls the MCP tool "delete_team" with arguments
      """
      {"teamId": {team:Team KAN}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "get_team" with arguments
      """
      {"teamId": {team:Rockets}}
      """
    Then the MCP tool result field "$.projects[0].pkey" is "KAN"

  Scenario: create_project joins an owned team or creates one
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "create_project" with arguments
      """
      {"pkey": "WEB", "name": "Website", "startDate": "2026-01-05", "privateProject": true, "teamId": {team:Team KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.team.name" is "Team KAN"
    When the client calls the MCP tool "create_project" with arguments
      """
      {"pkey": "APP", "name": "App", "startDate": "2026-01-05", "privateProject": true}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.team.name" is "App"
    Given the client has an MCP token for the user "sm"
    When the client calls the MCP tool "create_project" with arguments
      """
      {"pkey": "OPS", "name": "Ops", "startDate": "2026-01-05", "privateProject": true, "teamId": {team:Team KAN}}
      """
    Then the MCP tool call fails with exactly "FORBIDDEN: Access denied"

  Scenario: A member leaves the team and loses the project
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "leave_team" with arguments
      """
      {"teamId": {team:Team KAN}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "get_project" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"

  Scenario: set_member_roles writes Scrum Master on the team and Product Owner on the project
    Given the client has an MCP token for the user "sm"
    When the client calls the MCP tool "set_member_roles" with arguments
      """
      {"projectId": {project:KAN}, "userId": {user:po}, "roles": ["TEAM_MEMBER"]}
      """
    Then the MCP tool call succeeds
    And "po" has the team role TEAM_MEMBER in the team "Team KAN"
    And "po" has no project role in project "KAN"

  Scenario: Domain rules are reported with their codes
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "delete_team" with arguments
      """
      {"teamId": {team:Team KAN}}
      """
    Then the MCP tool call fails with "TEAM_HAS_PROJECTS"
    When the client calls the MCP tool "create_team" with arguments
      """
      {"name": "TEAM KAN"}
      """
    Then the MCP tool call fails with "TEAM_NAME_TAKEN"
    When the client calls the MCP tool "remove_team_member" with arguments
      """
      {"teamId": {team:Team KAN}, "userId": {user:alice}}
      """
    Then the MCP tool call fails with "OWNER_NOT_REMOVABLE"
    When the client calls the MCP tool "get_team" with arguments
      """
      {"teamId": 999999}
      """
    Then the MCP tool call fails with "TEAM_NOT_FOUND"

  Scenario Outline: A user without the right is refused
    Given the client has an MCP token for the user "<user>"
    When the client calls the MCP tool "<tool>" with arguments
      """
      <arguments>
      """
    Then the MCP tool call fails with "<code>"

    Examples:
      | user  | tool                 | arguments                                                                 | code           |
      | tm    | get_team             | {"teamId": {team:Team KAN}}                                               | FORBIDDEN      |
      | tm    | update_team          | {"teamId": {team:Team KAN}, "name": "Hacked"}                             | FORBIDDEN      |
      | tm    | set_team_member_role | {"teamId": {team:Team KAN}, "userId": {user:newbie}, "role": "SCRUM_MASTER"} | FORBIDDEN   |
      | tm    | remove_team_member   | {"teamId": {team:Team KAN}, "userId": {user:sm}}                          | FORBIDDEN      |
      | sm    | delete_team          | {"teamId": {team:Team KAN}}                                               | FORBIDDEN      |
      | alice | change_team_owner    | {"teamId": {team:Team KAN}, "userId": {user:newbie}}                      | FORBIDDEN      |
      | sm    | change_project_team  | {"projectId": {project:KAN}, "teamId": {team:Team KAN}}                   | FORBIDDEN      |
      | po    | get_team             | {"teamId": {team:Team KAN}}                                               | TEAM_NOT_FOUND |

  Scenario: An administrator changes the owner of a team
    Given the client has an MCP token for the user "root"
    When the client calls the MCP tool "change_team_owner" with arguments
      """
      {"teamId": {team:Team KAN}, "userId": {user:newbie}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.owner.username" is "newbie"

  Scenario: An unauthenticated call is rejected
    When the client calls the MCP tool "list_teams" with arguments
      """
      {}
      """
    Then the response status is 401
    And the response header "WWW-Authenticate" contains "resource_metadata"
