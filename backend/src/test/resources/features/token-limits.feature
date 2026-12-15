@mcp @token-limits
Feature: Personal access token limits
  A personal access token reads only or reads and writes, on every project of its owner or on some of them,
  never beyond its owner's rights. The stored token decides, not the claims it carries.

  Background:
    Given the user "alice" exists
    And the user "bob" exists
    And the administrator "root" exists
    And a private project "PRV" owned by "alice"
    And a private project "ALT" owned by "alice"
    And a private project "BOB" owned by "bob"
    And the story "Login page" exists in project "PRV" created by "alice"
    And the story "Login elsewhere" exists in project "ALT" created by "alice"

  Scenario: The level and the projects are chosen at creation and listed afterwards
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "reader", "scopes": ["kanop.mcp", "kanop.api"], "level": "READ", "projectIds": [{project:PRV}]}
      """
    Then the response status is 201
    And the response field "$.level" is "READ"
    And the response field "$.projects" has 1 items
    And the response field "$.projects[0].pkey" is "PRV"
    And the response field "$.token" is not null
    When the client calls GET "/api/v1/me/tokens"
    Then the response field "$[0].level" is "READ"
    And the response field "$[0].projects[0].pkey" is "PRV"
    And the response field "$[0].projects[0].name" is not null

  Scenario: Without a level or projects a token writes on every project, as before
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop"}
      """
    Then the response status is 201
    And the response field "$.level" is "WRITE"
    And the response field "$.projects" is null

  Scenario: A token cannot be limited to a project its owner cannot read
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "sneaky", "projectIds": [{project:BOB}]}
      """
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "missing", "projectIds": [999999]}
      """
    Then the response status is 404

  Scenario: A SCIM token cannot be limited to projects
    Given the client is logged in as "root"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "scim", "scopes": ["kanop.scim"], "projectIds": [{project:PRV}]}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario: A read-only token reads through the REST API
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "reader", "scopes": ["kanop.api"], "level": "READ"}
      """
    And the client uses the token of the last response as bearer
    And the client calls GET "/api/v1/projects/{project:PRV}"
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:PRV}/stories"
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:PRV}/docs/references/resolve" with body
      """
      {"references": ["PRV-1"]}
      """
    Then the response status is 200

  Scenario Outline: A read-only token is refused every REST write
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "reader", "scopes": ["kanop.api"], "level": "READ"}
      """
    And the client uses the token of the last response as bearer
    And the client calls <method> "<path>" with body
      """
      <body>
      """
    Then the response status is 403
    And the response field "$.code" is "TOKEN_READ_ONLY"

    Examples:
      | method | path                                                     | body                                            |
      | POST   | /api/v1/projects/{project:PRV}/stories                   | {"name": "New", "type": "USER_STORY"}           |
      | PUT    | /api/v1/projects/{project:PRV}/stories/{story:Login page} | {"name": "Renamed", "type": "USER_STORY"}       |
      | DELETE | /api/v1/projects/{project:PRV}/stories/{story:Login page} | {}                                              |
      | POST   | /api/v1/projects/{project:PRV}/releases                  | {"name": "R1", "startDate": "2030-01-01", "endDate": "2030-03-01"} |
      | POST   | /api/v1/projects                                         | {"pkey": "NEW", "name": "New", "startDate": "2030-01-01", "privateProject": true} |
      | PUT    | /api/v1/me                                               | {"firstName": "Al"}                             |

  Scenario: A read-only token reads through MCP and may end itself
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "reader", "level": "READ"}
      """
    And the client uses the token of the last response as bearer
    And the client calls the MCP tool "get_project" with arguments
      """
      {"projectId": {project:PRV}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "list_stories" with arguments
      """
      {"projectId": "PRV"}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "search_items" with arguments
      """
      {"query": "login"}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "revoke_current_token" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds

  Scenario Outline: A read-only token is refused every family of MCP write tools
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "reader", "level": "READ"}
      """
    And the client uses the token of the last response as bearer
    And the client calls the MCP tool "<tool>" with arguments
      """
      <arguments>
      """
    Then the MCP tool call fails with "TOKEN_READ_ONLY"

    Examples:
      | tool                 | arguments                                                    |
      | create_project       | {"pkey": "NEW", "name": "New", "startDate": "2030-01-01", "privateProject": true} |
      | archive_project      | {"projectId": {project:PRV}}                                 |
      | create_story         | {"projectId": {project:PRV}, "name": "New"}                  |
      | delete_story         | {"projectId": {project:PRV}, "storyId": {story:Login page}}  |
      | create_feature       | {"projectId": {project:PRV}, "name": "Area"}                 |
      | create_release       | {"projectId": {project:PRV}, "name": "R1", "startDate": "2030-01-01", "endDate": "2030-03-01"} |
      | create_task          | {"projectId": {project:PRV}, "name": "Do"}                   |
      | add_comment          | {"projectId": {project:PRV}, "targetType": "STORY", "targetId": {story:Login page}, "body": "Hi"} |
      | follow_story         | {"projectId": {project:PRV}, "storyId": {story:Login page}}  |
      | create_doc_page      | {"projectId": {project:PRV}, "title": "Guide"}               |
      | create_tag           | {"projectId": {project:PRV}, "name": "ux", "color": "#3366ff"} |
      | create_team          | {"name": "Team"}                                             |
      | create_portfolio     | {"key": "PF", "name": "Portfolio"}                           |
      | update_preferences   | {"language": "fr"}                                           |
      | set_user_enabled     | {"userId": {user:bob}, "enabled": false}                     |

  Scenario: A token never exceeds the rights of its owner
    Given "bob" is STAKEHOLDER of project "PRV"
    And the client is logged in as "bob"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "writer", "scopes": ["kanop.api", "kanop.mcp"]}
      """
    And the client uses the token of the last response as bearer
    And the client calls POST "/api/v1/projects/{project:PRV}/features" with body
      """
      {"name": "Area"}
      """
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"
    When the client calls GET "/api/v1/projects/{project:BOB}"
    Then the response status is 200

  Scenario: A token limited to a project sees only that project
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "prv only", "scopes": ["kanop.mcp", "kanop.api"], "projectIds": [{project:PRV}]}
      """
    And the client uses the token of the last response as bearer
    And the client calls GET "/api/v1/projects"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].pkey" is "PRV"
    When the client calls GET "/api/v1/projects/{project:ALT}"
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"
    When the client calls GET "/api/v1/projects/ALT/stories"
    Then the response status is 404
    When the client calls POST "/api/v1/projects/{project:ALT}/stories" with body
      """
      {"name": "New", "type": "USER_STORY"}
      """
    Then the response status is 404
    When the client calls GET "/api/v1/search?q=login"
    Then the response status is 200
    And the response field "$.stories.items" has 1 items
    And the response field "$.stories.items[0].name" is "Login page"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Allowed", "type": "USER_STORY"}
      """
    Then the response status is 201

  Scenario: A token limited to a project sees only that project through MCP
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "prv only", "projectIds": [{project:PRV}]}
      """
    And the client uses the token of the last response as bearer
    And the client calls the MCP tool "list_projects" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items
    And the MCP tool result item 0 field "$.pkey" is "PRV"
    When the client calls the MCP tool "get_project" with arguments
      """
      {"projectId": {project:ALT}}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"
    When the client calls the MCP tool "list_stories" with arguments
      """
      {"projectId": "ALT"}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"
    When the client calls the MCP tool "create_project" with arguments
      """
      {"pkey": "NEW", "name": "New", "startDate": "2030-01-01", "privateProject": true}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "search_items" with arguments
      """
      {"query": "elsewhere"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result text does not contain "Login elsewhere"

  Scenario: A token of an administrator limited to projects leaves the administration out
    Given "root" is STAKEHOLDER of project "PRV"
    And the client is logged in as "root"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "not a member", "projectIds": [{project:BOB}]}
      """
    Then the response status is 404
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "admin prv", "scopes": ["kanop.api"], "projectIds": [{project:PRV}]}
      """
    And the client uses the token of the last response as bearer
    And the client calls GET "/api/v1/admin/users"
    Then the response status is 403
    When the client calls GET "/api/v1/admin/portfolios"
    Then the response status is 403
    When the client calls GET "/api/v1/portfolios"
    Then the response status is 403
    When the client calls GET "/api/v1/portfolios/key-availability?key=PF"
    Then the response status is 403
    When the client calls GET "/api/v1/projects/{project:BOB}"
    Then the response status is 404
    When the client calls GET "/api/v1/projects/{project:PRV}"
    Then the response status is 200

  Scenario: The event stream of a project-limited token carries nothing of the other projects
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "prv stream", "scopes": ["kanop.api"], "projectIds": [{project:PRV}]}
      """
    And the client uses the token of the last response as bearer
    And "alice" opens an event stream with the client credentials
    Then the response status is 200
    Given the client no longer sends a bearer token
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:ALT}/stories" with body
      """
      {"name": "Hidden", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the event stream of "alice" receives no event
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Shown", "type": "USER_STORY"}
      """
    Then the event stream of "alice" receives "story.created"

  Scenario: A token created before the limits keeps writing everywhere
    Given the client uses a personal access token "old" of "alice" created before token limits
    When the client calls POST "/api/v1/projects/{project:ALT}/stories" with body
      """
      {"name": "Still works", "type": "USER_STORY"}
      """
    Then the response status is 201
    When the client calls the MCP tool "get_current_token" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.type" is "PERSONAL_ACCESS_TOKEN"
    And the MCP tool result field "$.level" is "WRITE"
    And the MCP tool result field "$.name" is "old"

  Scenario: The stored token decides, not the claims it carries
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "changed", "scopes": ["kanop.api"]}
      """
    And the client uses the token of the last response as bearer
    And the personal access token "changed" is made read-only in the database
    And the client calls GET "/api/v1/me"
    Then the response status is 401

  Scenario: A token whose stored row widened its projects is refused
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "widened", "scopes": ["kanop.api"], "projectIds": [{project:PRV}]}
      """
    And the client uses the token of the last response as bearer
    And the personal access token "widened" loses its projects in the database
    And the client calls GET "/api/v1/me"
    Then the response status is 401

  Scenario: The current token shows its limits
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "cli", "scopes": ["kanop.mcp", "kanop.api"], "level": "READ", "projectIds": [{project:PRV}]}
      """
    And the client uses the token of the last response as bearer
    And the client calls GET "/api/v1/me/tokens/current"
    Then the response status is 200
    And the response field "$.type" is "PERSONAL_ACCESS_TOKEN"
    And the response field "$.name" is "cli"
    And the response field "$.level" is "READ"
    And the response field "$.projects[0].pkey" is "PRV"
    When the client calls the MCP tool "get_current_token" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.level" is "READ"
    And the MCP tool result field "$.projects[0].pkey" is "PRV"

  Scenario: A browser session reports its full rights
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/me/tokens/current"
    Then the response status is 200
    And the response field "$.type" is "BROWSER_SESSION"
    And the response field "$.level" is "WRITE"
    And the response field "$.projects" is null

  Scenario: The activity feed of a project-limited token holds only its projects
    Given "bob" is PRODUCT_OWNER of project "PRV"
    And "bob" is PRODUCT_OWNER of project "ALT"
    And the client is logged in as "bob"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Seen", "type": "USER_STORY"}
      """
    And the client calls POST "/api/v1/projects/{project:ALT}/stories" with body
      """
      {"name": "Unseen", "type": "USER_STORY"}
      """
    And the client is logged in as "alice"
    And the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "prv feed", "scopes": ["kanop.api"], "projectIds": [{project:PRV}]}
      """
    And the client uses the token of the last response as bearer
    And the client calls GET "/api/v1/me/activities"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].storyName" is "Seen"
    When the client calls GET "/api/v1/me/activities/unread-count"
    Then the response field "$.count" is the number 1

  Scenario: Teams seen through a project-limited token show only its projects and cannot be managed
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "prv teams", "scopes": ["kanop.api"], "projectIds": [{project:PRV}]}
      """
    And the client uses the token of the last response as bearer
    And the client calls GET "/api/v1/teams"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].projects" has 1 items
    And the response field "$[0].projects[0].pkey" is "PRV"
    And the response field "$[0].members" has 0 items
    When the client calls GET "/api/v1/projects/{project:PRV}/team"
    Then the response status is 200
    And the response field "$.projects[0].pkey" is "PRV"
    When the client calls POST "/api/v1/teams" with body
      """
      {"name": "Another team"}
      """
    Then the response status is 403
