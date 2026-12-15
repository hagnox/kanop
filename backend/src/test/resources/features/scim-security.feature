@scim
Feature: SCIM provisioning access

  The directory calls /scim/v2 with a personal access token of an administrator that holds the kanop.scim scope.

  Background:
    Given the administrator "root" exists
    And the user "alice" exists

  Scenario: Only an administrator can ask for the kanop.scim scope
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "directory", "scopes": ["kanop.scim"]}
      """
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"
    Given the client is logged in as "root"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "directory", "expiresInDays": 365, "scopes": ["kanop.scim"]}
      """
    Then the response status is 201
    And the response field "$.scopes[0]" is "kanop.scim"

  Scenario: A SCIM token lives at most 365 days
    Given the client is logged in as "root"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "directory", "expiresInDays": 366, "scopes": ["kanop.scim"]}
      """
    Then the response status is 400

  Scenario: A request without a token is refused in the SCIM format
    When the identity provider calls GET "/scim/v2/Users"
    Then the response is a SCIM error with status 401
    And the response header "WWW-Authenticate" contains "Bearer"

  Scenario: A token that is not a Kanop token is refused
    Given the client sends the header "Authorization" with value "Bearer not-a-token"
    When the identity provider calls GET "/scim/v2/Users"
    Then the response is a SCIM error with status 401
    And the SCIM error detail contains "not valid"

  Scenario: A token without the kanop.scim scope is refused
    Given the administrator "root" holds a token with the scopes "kanop.api, kanop.mcp"
    When the identity provider calls GET "/scim/v2/Users"
    Then the response is a SCIM error with status 403
    And the SCIM error detail contains "kanop.scim"

  Scenario: The token stops working when its owner is no longer an administrator
    Given the identity provider uses a SCIM token of "root"
    And the user "root" is no longer an administrator
    When the identity provider calls GET "/scim/v2/Users"
    Then the response is a SCIM error with status 403
    And the SCIM error detail contains "not an administrator"

  Scenario: The token stops working when its owner is disabled
    Given the identity provider uses a SCIM token of "root"
    And the user "root" is disabled
    When the identity provider calls GET "/scim/v2/Users"
    Then the response is a SCIM error with status 401

  Scenario: A SCIM token opens neither the REST API nor the MCP server
    Given the identity provider uses a SCIM token of "root"
    When the client calls GET "/api/v1/me"
    Then the response status is 401
    When the client calls POST "/mcp" with body
      """
      {"jsonrpc": "2.0", "id": 1, "method": "tools/list"}
      """
    Then the response status is 403

  Scenario: A SCIM request carries no session and needs no CSRF token
    Given the identity provider uses a SCIM token of "root"
    And the client does not send the CSRF token
    When the identity provider calls POST "/scim/v2/Users" with body
      """
      {"schemas": ["urn:ietf:params:scim:schemas:core:2.0:User"], "userName": "carol",
       "name": {"givenName": "Carol", "familyName": "Doe"}, "emails": [{"value": "carol@example.com"}]}
      """
    Then the response status is 201
    And no session was opened for the client

  Scenario: The discovery documents describe what the server supports
    Given the identity provider uses a SCIM token of "root"
    When the identity provider calls GET "/scim/v2/ServiceProviderConfig"
    Then the response status is 200
    And the response is SCIM JSON
    And the response field "$.patch.supported" is true
    And the response field "$.bulk.supported" is false
    And the response field "$.filter.supported" is true
    And the response field "$.authenticationSchemes[0].type" is "oauthbearertoken"
    And the response field "$.meta.location" is "http://localhost:8080/scim/v2/ServiceProviderConfig"
    When the identity provider calls GET "/scim/v2/ResourceTypes"
    Then the response status is 200
    And the response field "$.Resources[0].endpoint" is "/Users"
    When the identity provider calls GET "/scim/v2/ResourceTypes/User"
    Then the response field "$.schema" is "urn:ietf:params:scim:schemas:core:2.0:User"
    When the identity provider calls GET "/scim/v2/Schemas/urn:ietf:params:scim:schemas:core:2.0:User"
    Then the response status is 200
    And the response field "$.attributes[0].name" is "userName"
    When the identity provider calls GET "/scim/v2/Schemas/urn:unknown"
    Then the response is a SCIM error with status 404
