Feature: Story followers API

  Background:
    Given the user "alice" exists
    And the user "po" exists with first name "Paula" and last name "Owner"
    And the user "sm" exists
    And the user "tm" exists with first name "Tom" and last name "Member"
    And the user "sh" exists
    And the user "out" exists
    And the administrator "root" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the story "Login" exists in project "KAN" created by "tm"

  Scenario Outline: Listing the followers of a story
    Given "tm" already follows the story "Login"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/followers"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | sm   | 200    |
      | tm   | 200    |
      | sh   | 200    |
      | root | 200    |
      | out  | 404    |

  Scenario: The list gives the count, the names and whether the caller follows
    Given "tm" already follows the story "Login"
    And "po" already follows the story "Login"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/followers"
    Then the response status is 200
    And the response field "$.count" is the number 2
    And the response field "$.following" is true
    And the response field "$.followers[0].firstName" is "Paula"
    And the response field "$.followers[1].firstName" is "Tom"
    And the response field "$.followers[0].email" is absent

  Scenario Outline: Following a story
    Given the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/follow"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | sm   | 200    |
      | tm   | 200    |
      | sh   | 200    |
      | root | 200    |
      | out  | 404    |

  Scenario: A non-member cannot follow a story of a public project
    Given the project "KAN" is public
    And the client is logged in as "out"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/follow"
    Then the response status is 403
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/followers"
    Then the response status is 200

  Scenario: Following is idempotent
    Given the client is logged in as "sh"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/follow"
    And the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/follow"
    Then the response status is 200
    And the response field "$.count" is the number 1
    And the response field "$.following" is true
    And "sh" follows the story "Login"

  Scenario: Unfollowing is idempotent
    Given "sh" already follows the story "Login"
    And the client is logged in as "sh"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/stories/{story:Login}/follow"
    And the client calls DELETE "/api/v1/projects/{project:KAN}/stories/{story:Login}/follow"
    Then the response status is 200
    And the response field "$.count" is the number 0
    And the response field "$.following" is false
    And "sh" does not follow the story "Login"

  Scenario: Nobody follows or unfollows in an archived project
    Given "sh" already follows the story "Login"
    And the project "KAN" is archived
    And the client is logged in as "sh"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/follow"
    Then the response status is 403
    When the client calls DELETE "/api/v1/projects/{project:KAN}/stories/{story:Login}/follow"
    Then the response status is 403
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/followers"
    Then the response status is 200

  Scenario: An unknown story is not found
    Given the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/999999/follow"
    Then the response status is 404
    And the response field "$.code" is "STORY_NOT_FOUND"

  Scenario: Following requires authentication
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/followers"
    Then the response status is 401

  Scenario: The creator of a story follows it
    Given the client is logged in as "sh"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Signup", "type": "USER_STORY"}
      """
    Then the response status is 201
    And "sh" follows the story "Signup"

  Scenario: Commenting a story follows it
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments" with body
      """
      {"body": "Needs a captcha"}
      """
    Then the response status is 201
    And "po" follows the story "Login"

  Scenario: Commenting a task follows nothing
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/comments" with body
      """
      {"body": "Use the design system"}
      """
    Then the response status is 201
    And "po" does not follow the story "Login"

  @mcp
  Scenario: The follow tools are listed with stable names
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_story_followers |
      | follow_story         |
      | unfollow_story       |

  @mcp
  Scenario: A stakeholder follows and unfollows a story through MCP
    Given the client has an MCP token for the user "sh"
    When the client calls the MCP tool "follow_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.following" is "true"
    When the client calls the MCP tool "list_story_followers" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.count" is "1"
    When the client calls the MCP tool "unfollow_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.following" is "false"

  @mcp
  Scenario: A non-member cannot follow through MCP
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "follow_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"

  @mcp
  Scenario: An unauthenticated follow tool call is rejected
    When the client calls the MCP tool "list_story_followers" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the response status is 401
