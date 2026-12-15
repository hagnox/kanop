@mcp
Feature: MCP project import tool

  Background:
    Given the user "alice" exists
    And the user "tm" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KAN"
    And the story "Login" exists in project "KAN" created by "tm"
    And the file "spec.pdf" is attached to the story "Login"
    And the client is logged in as "alice"
    And the client calls GET "/api/v1/projects/{project:KAN}/export"
    And the client keeps the response body as the export "original"

  Scenario: The import tool is listed and is not destructive
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP method "tools/list"
    Then the MCP tool list contains
      | import_project |
    And the MCP tool "import_project" is not marked destructive
    And the MCP tool "import_project" has the parameters "content,dryRun,pkey,name,teamId,users"

  Scenario: A dry run answers the preview and creates nothing
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "import_project" with the export "original" and arguments
      """
      {"dryRun": true}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.keyTaken" is "true"
    And the MCP tool result field "$.counts.stories" is "1"
    And no project has the key "KAN2"

  Scenario: An iceScrum export goes through the same tool
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "import_project" with the iceScrum file "icescrum-v7.xml" and arguments
      """
      {"dryRun": true}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.source" is "ICESCRUM"
    And the MCP tool result field "$.counts.stories" is "3"
    And no project has the key "ICE"

  Scenario: The import creates the project with the given key and people
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "import_project" with the export "original" and arguments
      """
      {"dryRun": false, "pkey": "KAN2", "users": [{"fileUserId": {user:tm}, "userId": {user:tm}}]}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.pkey" is "KAN2"

  Scenario: Importing into a team of someone else is refused
    Given the team "Others" exists with owner "out"
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "import_project" with the export "original" and arguments
      """
      {"dryRun": false, "pkey": "KAN2", "teamId": {team:Others}}
      """
    Then the MCP tool call fails with "TEAM_NOT_FOUND"

  Scenario: A token limited to some projects cannot import
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "kan only", "projectIds": [{project:KAN}]}
      """
    And the client uses the token of the last response as bearer
    And the client calls the MCP tool "import_project" with the export "original" and arguments
      """
      {"dryRun": true}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: An unauthenticated call is refused
    Given the client drops its credentials
    When the client calls the MCP tool "import_project" with the export "original" and arguments
      """
      {"dryRun": true}
      """
    Then the response status is 401
