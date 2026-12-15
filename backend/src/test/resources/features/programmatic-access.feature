@programmatic-access
Feature: Programmatic access switches

  An administrator turns personal access tokens (REST API, command line, MCP with a personal token) and the MCP
  server (every MCP client, OAuth included) on or off for the whole instance. The web application keeps its
  session either way. Tokens are kept while off. A switch is turned off from the web application, MCP or the
  configuration, and on again only from the web application or the configuration. The scenarios start with both
  switches on, as on an upgraded instance.

  Background:
    Given the user "alice" exists
    And the administrator "root" exists

  Scenario: A personal token is refused while personal tokens are off, kept, and accepted again once they are on
    Given the user "alice" holds a personal access token with the scopes "kanop.mcp, kanop.api"
    And the client remembers its bearer token as "laptop"
    And personal access tokens are turned off
    When the client calls GET "/api/v1/me"
    Then the response status is 403
    And the response field "$.code" is "PERSONAL_TOKENS_DISABLED"
    And the response field "$.message" is "API and command line access with personal access tokens is disabled by the administrator"
    When the client calls the MCP method "tools/list"
    Then the response status is 403
    And the response field "$.code" is "PERSONAL_TOKENS_DISABLED"
    Given the client no longer sends a bearer token
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/me/tokens"
    Then the response status is 200
    And the response field "$[0].revoked" is false
    Given the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/programmatic-access" with body
      """
      {"personalTokensEnabled": true, "mcpEnabled": true}
      """
    Then the response status is 200
    And the response field "$.personalTokensEnabled" is true
    When the client uses the remembered bearer token "laptop"
    And the client calls GET "/api/v1/me"
    Then the response status is 200
    And the response field "$.username" is "alice"

  Scenario: A token that is invalid besides is still refused as invalid while personal tokens are off
    Given the user "alice" holds a personal access token with the scopes "kanop.mcp"
    And personal access tokens are turned off
    When the client calls GET "/api/v1/me"
    Then the response status is 401
    And the response header "WWW-Authenticate" contains "invalid_token"

  Scenario: With personal tokens off, MCP over OAuth still works and the web application keeps its session
    Given personal access tokens are turned off
    And the client has an MCP token for the user "alice"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    Given the client no longer sends a bearer token
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/me"
    Then the response status is 200

  Scenario: With personal tokens off, the API takes no OAuth bearer token either
    Given personal access tokens are turned off
    And the client "kanop-api-test" obtains tokens for the user "alice" with scope "openid kanop.api"
    And the client uses the OAuth access token as bearer
    When the client calls GET "/api/v1/me"
    Then the response status is 403
    And the response field "$.code" is "PERSONAL_TOKENS_DISABLED"

  Scenario: The MCP server off answers 404 whatever the token, and personal tokens keep working on the API
    Given the user "alice" holds a personal access token with the scopes "kanop.mcp, kanop.api"
    And the client remembers its bearer token as "laptop"
    And the MCP server is turned off
    When the client calls the MCP method "tools/list"
    Then the response status is 404
    And the response field "$.code" is "MCP_SERVER_DISABLED"
    And the response field "$.message" is "The MCP server is disabled by the administrator"
    When the client calls GET "/api/v1/me"
    Then the response status is 200
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP method "tools/list"
    Then the response status is 404
    Given the client no longer sends a bearer token
    When the client calls the MCP method "tools/list"
    Then the response status is 404
    When the client calls GET "/.well-known/oauth-protected-resource/mcp"
    Then the response status is 404

  Scenario: The MCP server off closes the OAuth flow of MCP clients only
    Given the user "consent.closed" exists
    And the MCP server is turned off
    And the client is logged in as "consent.closed"
    When the client calls GET "/api/v1/oauth/consent?client_id=kanop-mcp&scope=openid kanop.mcp"
    Then the response status is 404
    And the response field "$.code" is "MCP_SERVER_DISABLED"
    When the client "kanop-mcp" asks the user "consent.closed" to consent to the scope "openid kanop.mcp"
    Then the response status is 404
    And the response field "$.code" is "MCP_SERVER_DISABLED"
    When the client submits the form POST "/oauth2/token" with
      | grant_type    | authorization_code                   |
      | code          | any                                  |
      | redirect_uri  | http://127.0.0.1:6274/oauth/callback |
      | client_id     | kanop-mcp                            |
      | code_verifier | any                                  |
    Then the response status is 404
    Given the client is logged in as "consent.closed"
    When the client calls GET "/api/v1/oauth/consent?client_id=kanop-api-test&scope=openid kanop.api"
    Then the response status is 200
    And the client "kanop-api-test" obtains tokens for the user "consent.closed" with scope "openid kanop.api"

  Scenario: Provisioning is not stopped by the personal tokens switch
    Given the identity provider uses a SCIM token of "root"
    And personal access tokens are turned off
    And the MCP server is turned off
    When the identity provider calls GET "/scim/v2/Users"
    Then the response status is 200
    And the response is SCIM JSON

  Scenario: An administrator reads the switches with the active personal tokens each one stops
    Given the user "alice" holds a personal access token with the scopes "kanop.mcp, kanop.api"
    And the user "alice" holds a personal access token with the scopes "kanop.api"
    And the administrator "root" holds a token with the scopes "kanop.scim"
    And the client no longer sends a bearer token
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/programmatic-access"
    Then the response status is 200
    And the response field "$" has exactly the keys "personalTokensEnabled,personalTokensLockedBy,mcpEnabled,mcpLockedBy,activePersonalTokens,activeMcpTokens"
    And the response field "$.personalTokensEnabled" is true
    And the response field "$.personalTokensLockedBy" is null
    And the response field "$.mcpEnabled" is true
    And the response field "$.mcpLockedBy" is null
    And the response field "$.activePersonalTokens" is the number 2
    And the response field "$.activeMcpTokens" is the number 1

  Scenario: Switches turned off and on in the web application are audited with their source
    Given the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/programmatic-access" with body
      """
      {"personalTokensEnabled": false, "mcpEnabled": true}
      """
    Then the response status is 200
    And the response field "$.personalTokensEnabled" is false
    And the response field "$.mcpEnabled" is true
    When the client calls PUT "/api/v1/admin/programmatic-access" with body
      """
      {"personalTokensEnabled": false, "mcpEnabled": true}
      """
    And the client calls PUT "/api/v1/admin/programmatic-access" with body
      """
      {"personalTokensEnabled": true, "mcpEnabled": false}
      """
    And the client calls GET "/api/v1/admin/audit-events"
    Then the response status is 200
    And the response field "$.total" is the number 3
    And the response field "$.items[0].action" is "PROGRAMMATIC_ACCESS_TURNED_OFF"
    And the response field "$.items[0].targetLabel" is "MCP server"
    And the response field "$.items[0].detail" is "source: UI"
    And the response field "$.items[0].actorName" is "root"
    And the response field "$.items[1].action" is "PROGRAMMATIC_ACCESS_TURNED_ON"
    And the response field "$.items[1].targetLabel" is "personal access tokens"
    And the response field "$.items[2].action" is "PROGRAMMATIC_ACCESS_TURNED_OFF"
    And the response field "$.items[2].targetLabel" is "personal access tokens"
    And the response field "$.items[2].detail" is "source: UI"

  Scenario: An administrator turns a switch off through MCP but cannot turn it on again with a token
    Given the user "root" holds a personal access token with the scopes "kanop.mcp, kanop.api"
    And the client remembers its bearer token as "root laptop"
    When the client calls the MCP tool "disable_programmatic_access" with arguments
      """
      {"access": "MCP"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.mcpEnabled" is "false"
    And the MCP tool result field "$.personalTokensEnabled" is "true"
    When the client calls the MCP method "tools/list"
    Then the response status is 404
    When the client calls GET "/api/v1/admin/programmatic-access"
    Then the response status is 200
    And the response field "$.mcpEnabled" is false
    When the client calls PUT "/api/v1/admin/programmatic-access" with body
      """
      {"personalTokensEnabled": true, "mcpEnabled": true}
      """
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"
    And the response field "$.message" is "The programmatic access switches are changed in the web application"
    Given the client no longer sends a bearer token
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/audit-events?action=PROGRAMMATIC_ACCESS_TURNED_OFF"
    Then the response field "$.total" is the number 1
    And the response field "$.items[0].action" is "PROGRAMMATIC_ACCESS_TURNED_OFF"
    And the response field "$.items[0].targetLabel" is "MCP server"
    And the response field "$.items[0].detail" is "source: MCP"

  Scenario: The MCP tools read the switches and turn off personal tokens
    Given the client has an MCP token for the user "root"
    When the client calls the MCP tool "get_programmatic_access" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.personalTokensEnabled" is "true"
    When the client calls the MCP tool "disable_programmatic_access" with arguments
      """
      {"access": "PERSONAL_TOKENS"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.personalTokensEnabled" is "false"
    And the MCP tool result field "$.mcpEnabled" is "true"
    When the client calls the MCP method "tools/list"
    Then the MCP tool "disable_programmatic_access" is marked destructive
    And the MCP tool "get_programmatic_access" is not marked destructive
    And the MCP tool "disable_programmatic_access" has the parameters "access"

  Scenario: A user who is not an administrator changes nothing
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/admin/programmatic-access"
    Then the response status is 403
    When the client calls PUT "/api/v1/admin/programmatic-access" with body
      """
      {"personalTokensEnabled": false, "mcpEnabled": false}
      """
    Then the response status is 403
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "disable_programmatic_access" with arguments
      """
      {"access": "MCP"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "get_programmatic_access" with arguments
      """
      {}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client no longer sends a bearer token
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/programmatic-access"
    Then the response field "$.personalTokensEnabled" is true
    And the response field "$.mcpEnabled" is true

  Scenario: A switch forced off by the configuration is locked, refuses to be turned on, and is audited
    Given the user "alice" holds a personal access token with the scopes "kanop.mcp, kanop.api"
    And the client remembers its bearer token as "laptop"
    And Kanop starts with the configuration forcing off "personal tokens"
    When the client calls GET "/api/v1/me"
    Then the response status is 403
    And the response field "$.code" is "PERSONAL_TOKENS_DISABLED"
    Given the client no longer sends a bearer token
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/programmatic-access"
    Then the response field "$.personalTokensEnabled" is false
    And the response field "$.personalTokensLockedBy" is "kanop.programmatic-access.force-personal-tokens-off"
    And the response field "$.mcpLockedBy" is null
    When the client calls PUT "/api/v1/admin/programmatic-access" with body
      """
      {"personalTokensEnabled": true, "mcpEnabled": true}
      """
    Then the response status is 409
    And the response field "$.code" is "PROGRAMMATIC_ACCESS_LOCKED"
    And the response field "$.message" is "The switch 'personal access tokens' is forced off by the configuration property kanop.programmatic-access.force-personal-tokens-off"
    Given Kanop starts without forcing any access off
    When the client calls GET "/api/v1/admin/programmatic-access"
    Then the response field "$.personalTokensEnabled" is true
    And the response field "$.personalTokensLockedBy" is null
    When the client calls GET "/api/v1/admin/audit-events"
    Then the response field "$.total" is the number 3
    And the response field "$.items[0].action" is "PROGRAMMATIC_ACCESS_TURNED_ON"
    And the response field "$.items[0].targetLabel" is "personal access tokens"
    And the response field "$.items[0].detail" is "source: CONFIG"
    And the response field "$.items[0].actorName" is null
    And the response field "$.items[1].action" is "PROGRAMMATIC_ACCESS_TURNED_OFF"
    And the response field "$.items[1].targetLabel" is "personal access tokens"
    And the response field "$.items[1].detail" is "source: CONFIG"
    When the client uses the remembered bearer token "laptop"
    And the client calls GET "/api/v1/me"
    Then the response status is 200

  Scenario: A switch turned off under the configuration lock stays off once the lock is lifted
    Given Kanop starts with the configuration forcing off "personal tokens"
    And the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/programmatic-access" with body
      """
      {"personalTokensEnabled": false, "mcpEnabled": true}
      """
    Then the response status is 200
    And the response field "$.personalTokensEnabled" is false
    Given Kanop starts without forcing any access off
    When the client calls GET "/api/v1/admin/programmatic-access"
    Then the response field "$.personalTokensEnabled" is false
    And the response field "$.personalTokensLockedBy" is null
    When the client calls GET "/api/v1/admin/audit-events"
    Then the response field "$.total" is the number 2
    And the response field "$.items[0].action" is "PROGRAMMATIC_ACCESS_TURNED_OFF"
    And the response field "$.items[0].detail" is "source: UI"
    And the response field "$.items[0].actorName" is "root"
    And the response field "$.items[1].action" is "PROGRAMMATIC_ACCESS_TURNED_OFF"
    And the response field "$.items[1].detail" is "source: CONFIG"

  Scenario: Tokens of MCP clients get nothing from the authorization server while the MCP server is off
    Given the user "userinfo.closed" exists
    And the client "kanop-mcp" obtains tokens for the user "userinfo.closed" with scope "openid kanop.mcp"
    And the client uses the OAuth access token as bearer
    When the client calls GET "/userinfo"
    Then the response status is 200
    Given the MCP server is turned off
    When the client calls GET "/userinfo"
    Then the response status is 404
    And the response field "$.code" is "MCP_SERVER_DISABLED"
    When the client calls GET "/userinfo?client_id=kanop-api-test"
    Then the response status is 404
    And the response field "$.code" is "MCP_SERVER_DISABLED"
    Given the client "kanop-api-test" obtains tokens for the user "userinfo.closed" with scope "openid kanop.api"
    And the client uses the OAuth access token as bearer
    When the client calls GET "/userinfo"
    Then the response status is 200

  Scenario: Without its settings row every switch is off
    Given the user "alice" holds a personal access token with the scopes "kanop.mcp, kanop.api"
    And Kanop has no programmatic access settings
    When the client calls GET "/api/v1/me"
    Then the response status is 403
    When the client calls the MCP method "tools/list"
    Then the response status is 404
    Given the client no longer sends a bearer token
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/programmatic-access"
    Then the response field "$.personalTokensEnabled" is false
    And the response field "$.mcpEnabled" is false
    When the client calls PUT "/api/v1/admin/programmatic-access" with body
      """
      {"personalTokensEnabled": true, "mcpEnabled": true}
      """
    Then the response status is 200
    And the response field "$.personalTokensEnabled" is true
    And the response field "$.mcpEnabled" is true

  Scenario: A new installation starts with both switches off
    Given an empty separate database
    When the separate database is migrated to the latest version
    Then the separate database query "select personal_tokens_enabled, mcp_enabled, personal_tokens_forced_off, mcp_forced_off from programmatic_access_settings" returns "false|false|false|false"

  Scenario: An upgraded installation keeps both switches on
    Given a separate database migrated to version 65
    And the separate database contains
      """
      insert into app_user (id, created_at, updated_at, username, email, first_name, last_name, language)
        values (1, current_timestamp, current_timestamp, 'owner', 'o@x.test', 'N', 'N', 'en');
      """
    When the separate database is migrated to the latest version
    Then the separate database query "select personal_tokens_enabled, mcp_enabled from programmatic_access_settings" returns "true|true"

  Scenario: A user reads whether personal tokens and the MCP server are on, without locks or counts
    Given personal access tokens are turned off
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/me/tokens/access"
    Then the response status is 200
    And the response field "$.personalTokensEnabled" is false
    And the response field "$.mcpEnabled" is true
    And the response field "$.personalTokensLockedBy" is absent
    And the response field "$.activePersonalTokens" is absent

  Scenario: An anonymous caller cannot read the state of the switches
    When the client calls GET "/api/v1/me/tokens/access"
    Then the response status is 401
