@scim
Feature: SCIM provisioning from Entra ID and Okta

  The payloads under src/test/resources/scim/ follow the requests each directory sends, with its quirks: Entra ID
  capitalizes the patch op, sends booleans as strings, the enterprise extension and attributes Kanop does not keep,
  and maps userName to the mail nickname; Okta sends the whole profile on PUT, a password when password sync is on,
  and deactivates with a patch without path. For groups, Entra ID creates the group empty, then adds and removes
  members with a value list on the members path and reads groups without their members; Okta renames with a
  patch without path, removes a member with a filtered path and replaces the whole group with PUT.

  Background:
    Given the administrator "root" exists
    And the identity provider uses a SCIM token of "root"

  Scenario: Entra ID tests the connection with a filter on a user that does not exist
    When the identity provider calls GET "/scim/v2/Users?filter=userName eq \"0b6a8f5e-91b4-4f52-8c1d-3b0c2a6f3c1e\""
    Then the response status is 200
    And the response field "$.totalResults" is the number 0
    And the response field "$.Resources" has 0 items

  Scenario: Entra ID creates an account, finds it, updates it and renames it
    When the identity provider calls POST "/scim/v2/Users" with the payload "entra/create-user.json"
    Then the response status is 201
    And the response field "$.userName" is "adelev"
    And the response field "$.externalId" is "AdeleV"
    And the response field "$.emails[0].value" is "adelev@contoso.example"
    When the identity provider calls GET "/scim/v2/Users?filter=userName eq \"AdeleV\""
    Then the response field "$.totalResults" is the number 1
    And the response field "$.Resources[0].userName" is "adelev"
    When the identity provider calls PATCH "/scim/v2/Users/{user:adelev}" with the payload "entra/update-user.json"
    Then the response status is 200
    And the response field "$.emails[0].value" is "adele.vance@contoso.example"
    And the response field "$.name.familyName" is "Vance-Ortiz"
    And the response field "$.name.givenName" is "Adele"
    When the identity provider calls PATCH "/scim/v2/Users/{user:adelev}" with the payload "entra/rename-user.json"
    Then the response status is 200
    And the response field "$.userName" is "adelevo"
    And the account "adelevo" is enabled with the external id "AdeleV"

  Scenario: Entra ID disables an account with the string False, then enables it with a boolean
    Given the identity provider calls POST "/scim/v2/Users" with the payload "entra/create-user.json"
    When the identity provider calls PATCH "/scim/v2/Users/{user:adelev}" with the payload "entra/disable-user.json"
    Then the response status is 200
    And the response field "$.active" is false
    And the account "adelev" is disabled with the external id "AdeleV"
    When the identity provider calls PATCH "/scim/v2/Users/{user:adelev}" with the payload "entra/enable-user.json"
    Then the response field "$.active" is true
    And the account "adelev" is enabled with the external id "AdeleV"

  Scenario: Entra ID deleting an account disables it, and the account stays found
    Given the identity provider calls POST "/scim/v2/Users" with the payload "entra/create-user.json"
    When the identity provider calls DELETE "/scim/v2/Users/{user:adelev}"
    Then the response status is 204
    And the account "adelev" is disabled with the external id "AdeleV"
    When the identity provider calls GET "/scim/v2/Users?filter=externalId eq \"AdeleV\""
    Then the response field "$.Resources[0].active" is false

  Scenario: Entra ID with the default userName mapping is told to map the nickname
    When the identity provider calls POST "/scim/v2/Users" with body
      """
      {"schemas": ["urn:ietf:params:scim:schemas:core:2.0:User"], "externalId": "AdeleV",
       "userName": "AdeleV@contoso.example", "active": true,
       "emails": [{"primary": true, "type": "work", "value": "AdeleV@contoso.example"}],
       "name": {"familyName": "Vance", "givenName": "Adele"}}
      """
    Then the response is a SCIM error with status 400
    And the response field "$.scimType" is "invalidValue"
    And the SCIM error detail contains "map userName to the user's nickname"

  Scenario: Okta looks the account up, creates it with a password that Kanop does not keep, then replaces it
    When the identity provider calls GET "/scim/v2/Users?filter=userName eq \"jane.doe\"&startIndex=1&count=100"
    Then the response field "$.totalResults" is the number 0
    When the identity provider calls POST "/scim/v2/Users" with the payload "okta/create-user.json"
    Then the response status is 201
    And the response field "$.userName" is "jane.doe"
    And the response field "$.password" is absent
    And the account "jane.doe" is enabled with the external id "00u1ab2cd3EfGh4iJ5k6"
    And the user "jane.doe" has no password and is not an administrator
    When the identity provider calls PUT "/scim/v2/Users/{user:jane.doe}" with the payload "okta/replace-user.json"
    Then the response status is 200
    And the response field "$.name.familyName" is "Smith"
    And the response field "$.emails[0].value" is "jane.smith@okta.example"
    And the account "jane.doe" is enabled with the external id "00u1ab2cd3EfGh4iJ5k6"

  Scenario: Okta deactivates and reactivates an account with patches without path
    Given the identity provider calls POST "/scim/v2/Users" with the payload "okta/create-user.json"
    When the identity provider calls PATCH "/scim/v2/Users/{user:jane.doe}" with the payload "okta/deactivate-user.json"
    Then the response status is 200
    And the response field "$.active" is false
    And the account "jane.doe" is disabled with the external id "00u1ab2cd3EfGh4iJ5k6"
    When the identity provider calls PATCH "/scim/v2/Users/{user:jane.doe}" with the payload "okta/reactivate-user.json"
    Then the response field "$.active" is true
    And the account "jane.doe" is enabled with the external id "00u1ab2cd3EfGh4iJ5k6"

  Scenario: An Okta password change is accepted and ignored
    Given the identity provider calls POST "/scim/v2/Users" with the payload "okta/create-user.json"
    When the identity provider calls PATCH "/scim/v2/Users/{user:jane.doe}" with the payload "okta/change-password.json"
    Then the response status is 200
    And the user "jane.doe" has no password and is not an administrator

  Scenario: Entra ID creates a group, adds and removes a member, renames it and reads it without members
    Given the identity provider calls POST "/scim/v2/Users" with the payload "entra/create-user.json"
    When the identity provider calls GET "/scim/v2/Groups?excludedAttributes=members&filter=displayName eq \"Mobile Apps\""
    Then the response field "$.totalResults" is the number 0
    When the identity provider calls POST "/scim/v2/Groups" with the payload "entra/create-group.json"
    Then the response status is 201
    And the response field "$.externalId" is "8aa1a0c0-c4c3-4bc0-b4a5-2ef676900159"
    And the response field "$.members" has 0 items
    When the identity provider calls PATCH "/scim/v2/Groups/{team:Mobile Apps}" with the payload "entra/add-member.json"
    Then the response status is 200
    And "adelev" has the team role TEAM_MEMBER in the team "Mobile Apps"
    When the identity provider calls GET "/scim/v2/Groups/{team:Mobile Apps}?excludedAttributes=members"
    Then the response field "$.displayName" is "Mobile Apps"
    And the response field "$.members" is absent
    When the identity provider calls GET "/scim/v2/Users/{user:adelev}"
    Then the response field "$.groups[0].display" is "Mobile Apps"
    When the identity provider calls PATCH "/scim/v2/Groups/{team:Mobile Apps}" with the payload "entra/rename-group.json"
    Then the response field "$.displayName" is "Mobile Apps EMEA"
    When the identity provider calls PATCH "/scim/v2/Groups/{team:Mobile Apps EMEA}" with the payload "entra/remove-member.json"
    Then the response field "$.members" has 0 items
    And "adelev" is not in the team "Mobile Apps EMEA"

  Scenario: Okta pushes a group with its members, renames it, changes its members and replaces it
    Given the identity provider calls POST "/scim/v2/Users" with the payload "okta/create-user.json"
    And the identity provider calls POST "/scim/v2/Users" with body
      """
      {"schemas": ["urn:ietf:params:scim:schemas:core:2.0:User"], "userName": "john.roe",
       "name": {"givenName": "John", "familyName": "Roe"},
       "emails": [{"primary": true, "value": "john.roe@okta.example", "type": "work"}], "active": true}
      """
    When the identity provider calls GET "/scim/v2/Groups?filter=displayName eq \"Engineering\"&startIndex=1&count=100"
    Then the response field "$.totalResults" is the number 0
    When the identity provider calls POST "/scim/v2/Groups" with the payload "okta/create-group.json"
    Then the response status is 201
    And the response field "$.members[0].display" is "jane.doe"
    When the identity provider calls PATCH "/scim/v2/Groups/{team:Engineering}" with the payload "okta/rename-group.json"
    Then the response status is 200
    And the response field "$.displayName" is "Engineering EMEA"
    And the response field "$.members" has 1 items
    When the identity provider calls PATCH "/scim/v2/Groups/{team:Engineering EMEA}" with the payload "okta/add-member.json"
    Then the response field "$.members" has 2 items
    When the identity provider calls PATCH "/scim/v2/Groups/{team:Engineering EMEA}" with the payload "okta/remove-member.json"
    Then the response field "$.members" has 1 items
    And the response field "$.members[0].display" is "john.roe"
    And "jane.doe" is not in the team "Engineering EMEA"
    When the identity provider calls PUT "/scim/v2/Groups/{team:Engineering EMEA}" with the payload "okta/replace-group.json"
    Then the response status is 200
    And "jane.doe" has the team role TEAM_MEMBER in the team "Engineering EMEA"
    And "john.roe" is not in the team "Engineering EMEA"
