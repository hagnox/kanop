@mcp
Feature: MCP forge tools

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "tm" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And the story "Login" exists in project "KAN" created by "po" with state ACCEPTED
    And the task "Login API" exists in the story "Login" with state TODO and estimation 3
    And the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-github-secret-0001"
    And the repository "octo-org/backend" is linked to the connection "GitHub"
    And GitHub sends the "push" event "push.json" to the connection "GitHub" as delivery "gh-push-1"
    And the forge deliveries are processed

  Scenario: The forge tools are listed with stable names and no secret parameter
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_repositories     |
      | list_dev_links        |
      | get_scm_settings      |
      | update_scm_settings   |
      | get_scm_rules         |
      | update_scm_rules      |
      | list_git_tags         |
      | create_story_branches |
      | list_scm_connections  |
      | get_scm_connection    |
      | update_scm_connection |
      | delete_scm_connection |
      | link_repository       |
      | unlink_repository     |
    And the MCP tool "delete_scm_connection" is marked destructive
    And the MCP tool "update_scm_connection" is marked destructive
    And the MCP tool "unlink_repository" is marked destructive
    And no MCP tool has a parameter whose name contains "secret"
    And no MCP tool has a parameter whose name contains "credential"

  Scenario: A team member lists the repositories and the development links
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "list_repositories" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items
    And the MCP tool result item 0 field "$.fullPath" is "octo-org/backend"
    When the client calls the MCP tool "list_dev_links" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 4 items
    When the client calls the MCP tool "list_dev_links" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Login API}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items
    And the MCP tool result item 0 field "$.kind" is "COMMIT"
    And the MCP tool result item 0 field "$.verified" is "true"

  Scenario: The development links carry the CI result of their commit
    Given GitHub sends the "status" event to the connection "GitHub" as delivery "gh-status-1" with the body
      """
      {"sha": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "state": "failure", "context": "ci/build",
       "target_url": "https://ci.example.test/build/9", "updated_at": "2026-11-10T09:20:00Z",
       "repository": {"full_name": "octo-org/backend"}}
      """
    And the forge deliveries are processed
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "list_dev_links" with arguments
      """
      {"projectId": {project:KAN}, "taskId": {task:Login API}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result item 0 field "$.ci.status" is "FAILED"
    And the MCP tool result item 0 field "$.ci.url" is "https://ci.example.test/build/9"

  Scenario: Members list the release tags, the Product Owner sets the release tag pattern
    Given the release "2.0" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the client has an MCP token for the user "po"
    When the client calls the MCP tool "update_scm_settings" with arguments
      """
      {"projectId": {project:KAN}, "releaseTagPattern": "rel/{version}"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.releaseTagPattern" is "rel/{version}"
    Given GitHub sends the "push" event to the connection "GitHub" as delivery "gh-tag-1" with the body
      """
      {"ref": "refs/tags/rel/2.0", "after": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "created": true,
       "deleted": false, "commits": [],
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"}}
      """
    And the forge deliveries are processed
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "list_git_tags" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:2.0}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items
    And the MCP tool result item 0 field "$.name" is "rel/2.0"
    And the MCP tool result item 0 field "$.url" is "https://github.com/octo-org/backend/releases/tag/rel/2.0"

  Scenario: Exactly one target is required
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "list_dev_links" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "taskId": {task:Login API}}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"
    When the client calls the MCP tool "list_dev_links" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario: An outsider sees nothing
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_repositories" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"
    When the client calls the MCP tool "list_dev_links" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"

  Scenario: The Product Owner partially updates the forge settings
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "update_scm_settings" with arguments
      """
      {"projectId": {project:KAN}, "branchTemplate": "work/{ref}", "commentOnReviews": true}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.branchTemplate" is "work/{ref}"
    And the MCP tool result field "$.storyPattern" is "{prefix}-{uid}"
    When the client calls the MCP tool "update_scm_settings" with arguments
      """
      {"projectId": {project:KAN}, "prefix": "WEB"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.effectivePrefix" is "WEB"
    And the MCP tool result field "$.branchTemplate" is "work/{ref}"
    When the client calls the MCP tool "get_scm_settings" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.prefix" is "WEB"
    When the client calls the MCP tool "update_scm_settings" with arguments
      """
      {"projectId": {project:KAN}, "branchTemplate": "work/{slug}"}
      """
    Then the MCP tool call fails with "INVALID_BRANCH_TEMPLATE"

  Scenario: The Product Owner turns the automatic transition rules on, a team member cannot
    Given the app "forge-automation" is enabled in the project "KAN"
    And the client has an MCP token for the user "po"
    When the client calls the MCP tool "get_scm_rules" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.closeTasksOnMerge" is "false"
    When the client calls the MCP tool "update_scm_rules" with arguments
      """
      {"projectId": {project:KAN}, "closeTasksOnMerge": true, "closeStoryOnMerge": true}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.closeTasksOnMerge" is "true"
    And the MCP tool result field "$.closeStoryOnMerge" is "true"
    And the MCP tool result field "$.startStoryOnBranch" is "false"
    When the client calls the MCP tool "update_scm_rules" with arguments
      """
      {"projectId": {project:KAN}, "startStoryOnBranch": true}
      """
    Then the MCP tool call fails with "PROJECT_TYPE_MISMATCH"
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "update_scm_rules" with arguments
      """
      {"projectId": {project:KAN}, "closeTasksOnMerge": false}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "get_scm_rules" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: The rules cannot be written while the forge automation app is off, and are still read
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "update_scm_rules" with arguments
      """
      {"projectId": {project:KAN}, "closeTasksOnMerge": true}
      """
    Then the MCP tool call fails with "APP_DISABLED"
    When the client calls the MCP tool "get_scm_rules" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.closeTasksOnMerge" is "false"

  Scenario: A team member creates the story branches but cannot change the settings
    Given the forge answers 200 to GET "/api/v3/repos/octo-org/backend/git/ref/heads/main" with
      """
      {"object": {"sha": "1111111111111111111111111111111111111111"}}
      """
    And the forge answers 201 to POST "/api/v3/repos/octo-org/backend/git/refs" with
      """
      {}
      """
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend" with
      """
      {"id": 1, "full_name": "octo-org/backend", "default_branch": "main", "html_url": "https://github.example.test/octo-org/backend"}
      """
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "create_story_branches" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items
    And the MCP tool result item 0 field "$.status" is "CREATED"
    And the MCP tool result item 0 field "$.branch" is "feature/KAN-1-login"
    When the client calls the MCP tool "update_scm_settings" with arguments
      """
      {"projectId": {project:KAN}, "commentOnReviews": true}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: An outsider cannot create branches
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "create_story_branches" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool call fails with "PROJECT_NOT_FOUND"

  Scenario: An unauthenticated call is rejected
    When the client calls the MCP tool "list_dev_links" with arguments
      """
      {"projectId": 1, "storyId": 1}
      """
    Then the response status is 401

  Scenario: The Product Owner reads and renames a connection without seeing or changing its secrets
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "list_scm_connections" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 1 items
    And the MCP tool result item 0 field "$.name" is "GitHub"
    And the MCP tool result item 0 field "$.hasWebhookSecret" is "true"
    And the MCP tool result body does not contain "test-only-github-secret-0001"
    When the client calls the MCP tool "update_scm_connection" with arguments
      """
      {"projectId": {project:KAN}, "connectionId": {connection:KAN/GitHub}, "name": "GitHub Octo"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "GitHub Octo"
    And the MCP tool result field "$.hasWebhookSecret" is "true"
    And the MCP tool result field "$.secretsCleared" is "false"
    And the connection "GitHub Octo" decrypts its webhook secret to "test-only-github-secret-0001"
    When the client calls the MCP tool "get_scm_connection" with arguments
      """
      {"projectId": {project:KAN}, "connectionId": {connection:KAN/GitHub Octo}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.type" is "GITHUB"
    And the MCP tool result body does not contain "test-only-github-secret-0001"
    When the client calls the MCP tool "update_scm_connection" with arguments
      """
      {"projectId": {project:KAN}, "connectionId": {connection:KAN/GitHub Octo}, "baseUrl": "https://github.com"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.baseUrl" is "https://github.com"
    And the MCP tool result field "$.hasWebhookSecret" is "false"
    And the MCP tool result field "$.secretsCleared" is "true"
    And the connection "GitHub Octo" has no stored secret

  Scenario: The Product Owner links and unlinks a repository, then deletes the connection
    Given the forge answers 200 to GET "/api/v3/repos/octo-org/frontend" with
      """
      {"id": 835123457, "full_name": "octo-org/frontend", "default_branch": "main", "html_url": "https://github.example.test/octo-org/frontend", "private": false}
      """
    And the client has an MCP token for the user "po"
    When the client calls the MCP tool "link_repository" with arguments
      """
      {"projectId": {project:KAN}, "connectionId": {connection:KAN/GitHub}, "fullPath": "octo-org/frontend"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.fullPath" is "octo-org/frontend"
    And the MCP tool result field "$.defaultBranch" is "main"
    When the client calls the MCP tool "link_repository" with arguments
      """
      {"projectId": {project:KAN}, "connectionId": {connection:KAN/GitHub}, "fullPath": "octo-org/frontend"}
      """
    Then the MCP tool call fails with "SCM_REPOSITORY_ALREADY_LINKED"
    When the client calls the MCP tool "unlink_repository" with arguments
      """
      {"projectId": {project:KAN}, "repositoryId": {repository:octo-org/frontend}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "list_repositories" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool result has 1 items
    When the client calls the MCP tool "delete_scm_connection" with arguments
      """
      {"projectId": {project:KAN}, "connectionId": {connection:KAN/GitHub}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "list_repositories" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool result has 0 items

  Scenario: The connection tools report the domain errors
    Given the project "KAN" has a GITHUB connection "Other" with the webhook secret "test-only-github-secret-0002"
    And the client has an MCP token for the user "po"
    When the client calls the MCP tool "update_scm_connection" with arguments
      """
      {"projectId": {project:KAN}, "connectionId": {connection:KAN/Other}, "name": "github"}
      """
    Then the MCP tool call fails with "SCM_CONNECTION_NAME_TAKEN"
    When the client calls the MCP tool "get_scm_connection" with arguments
      """
      {"projectId": {project:KAN}, "connectionId": 999999}
      """
    Then the MCP tool call fails with "SCM_CONNECTION_NOT_FOUND"
    When the client calls the MCP tool "link_repository" with arguments
      """
      {"projectId": {project:KAN}, "connectionId": {connection:KAN/GitHub}, "fullPath": "not a path"}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario: A team member cannot read or change the connections nor link repositories
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "list_scm_connections" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "update_scm_connection" with arguments
      """
      {"projectId": {project:KAN}, "connectionId": {connection:KAN/GitHub}, "name": "Mine"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "delete_scm_connection" with arguments
      """
      {"projectId": {project:KAN}, "connectionId": {connection:KAN/GitHub}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "link_repository" with arguments
      """
      {"projectId": {project:KAN}, "connectionId": {connection:KAN/GitHub}, "fullPath": "octo-org/frontend"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "unlink_repository" with arguments
      """
      {"projectId": {project:KAN}, "repositoryId": {repository:octo-org/backend}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "get_scm_connection" with arguments
      """
      {"projectId": {project:KAN}, "connectionId": {connection:KAN/GitHub}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"

  Scenario: An unauthenticated connection call is rejected
    When the client calls the MCP tool "list_scm_connections" with arguments
      """
      {"projectId": 1}
      """
    Then the response status is 401
