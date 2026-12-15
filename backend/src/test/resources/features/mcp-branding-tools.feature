@mcp @branding
Feature: MCP branding tools

  Background:
    Given the user "alice" exists
    And the administrator "root" exists

  Scenario: Only the read tools are listed: the branding is set in the configuration folder
    Given the client has an MCP token for the user "root"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | get_branding          |
      | check_branding_folder |
    And the MCP tool list does not contain
      | update_branding       |

  Scenario: Any signed-in user reads the Kanop defaults when nothing is branded
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "get_branding" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.productName" is "Kanop"
    And the MCP tool result field "$.brandColor" is "null"
    And the MCP tool result field "$.logoDark" is "null"

  Scenario: The branding of the folder is read
    Given the branding folder holds the product name "Acme Boards"
    And Kanop starts with the branding folder
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "get_branding" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.productName" is "Acme Boards"

  Scenario: An administrator checks the branding folder, other users cannot
    Given the branding folder holds the product name "Acme Boards"
    And Kanop starts with the branding folder
    And the client has an MCP token for the user "root"
    When the client calls the MCP tool "check_branding_folder" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.branding.productName" is "Acme Boards"
    And the MCP tool result field "$.items.productName.source" is "FILE"
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "check_branding_folder" with arguments
      """
      {}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: The former write tool is unknown, for an administrator too
    Given the client has an MCP token for the user "root"
    When the client calls the MCP tool "update_branding" with arguments
      """
      {"productName": "Hacked"}
      """
    Then the MCP tool call is refused as unknown
    Given the client no longer sends a bearer token
    When the client calls GET "/api/v1/branding"
    Then the response field "$.productName" is "Kanop"

  Scenario: An unauthenticated call is rejected
    When the client calls the MCP tool "get_branding" with arguments
      """
      {}
      """
    Then the response status is 401
    And the response header "WWW-Authenticate" contains "resource_metadata"
