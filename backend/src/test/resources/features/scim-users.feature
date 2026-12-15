@scim
Feature: SCIM Users

  The directory creates, finds, changes and disables Kanop accounts. Accounts are never deleted.

  Background:
    Given the administrator "root" exists
    And the user "bob" exists with first name "Bob" and last name "Martin"
    And the identity provider uses a SCIM token of "root"

  Scenario: Creating an account returns the SCIM resource and its location
    When the identity provider calls POST "/scim/v2/Users" with body
      """
      {"schemas": ["urn:ietf:params:scim:schemas:core:2.0:User"], "userName": "Carol.Doe", "externalId": "c-42",
       "name": {"givenName": "Carol", "familyName": "Doe"}, "displayName": "Carol Doe", "title": "Engineer",
       "emails": [{"value": "carol.home@example.com", "type": "home"}, {"value": "carol@example.com", "type": "work"}],
       "active": true}
      """
    Then the response status is 201
    And the response is SCIM JSON
    And the response field "$.schemas[0]" is "urn:ietf:params:scim:schemas:core:2.0:User"
    And the response field "$.userName" is "carol.doe"
    And the response field "$.externalId" is "c-42"
    And the response field "$.name.givenName" is "Carol"
    And the response field "$.emails[0].value" is "carol@example.com"
    And the response field "$.active" is true
    And the response field "$.meta.resourceType" is "User"
    And the response header "Location" contains "http://localhost:8080/scim/v2/Users/"
    And the account "carol.doe" is enabled with the external id "c-42"

  Scenario: An account created inactive is disabled at once
    When the identity provider calls POST "/scim/v2/Users" with body
      """
      {"userName": "dave", "name": {"givenName": "Dave", "familyName": "Lee"},
       "emails": [{"value": "dave@example.com", "primary": true}], "active": false}
      """
    Then the response status is 201
    And the response field "$.active" is false
    And the account "dave" is disabled with the external id "none"

  Scenario: Finding an account by userName, case-insensitively, or by externalId
    Given the identity provider calls POST "/scim/v2/Users" with body
      """
      {"userName": "carol", "externalId": "C-42", "name": {"givenName": "Carol", "familyName": "Doe"},
       "emails": [{"value": "carol@example.com"}]}
      """
    When the identity provider calls GET "/scim/v2/Users?filter=userName eq \"CAROL\""
    Then the response status is 200
    And the response field "$.schemas[0]" is "urn:ietf:params:scim:api:messages:2.0:ListResponse"
    And the response field "$.totalResults" is the number 1
    And the response field "$.Resources[0].userName" is "carol"
    When the identity provider calls GET "/scim/v2/Users?filter=externalId eq \"C-42\""
    Then the response field "$.totalResults" is the number 1
    When the identity provider calls GET "/scim/v2/Users?filter=externalId eq \"c-42\""
    Then the response field "$.totalResults" is the number 0
    And the response field "$.Resources" has 0 items
    When the identity provider calls GET "/scim/v2/Users?filter=userName eq \"nobody\""
    Then the response field "$.totalResults" is the number 0

  Scenario: The list pages with startIndex and count
    When the identity provider calls GET "/scim/v2/Users?startIndex=2&count=1"
    Then the response status is 200
    And the response field "$.totalResults" is the number 2
    And the response field "$.startIndex" is the number 2
    And the response field "$.itemsPerPage" is the number 1
    And the response field "$.Resources[0].userName" is "bob"
    When the identity provider calls GET "/scim/v2/Users?count=0"
    Then the response field "$.totalResults" is the number 2
    And the response field "$.Resources" has 0 items

  Scenario: Only equality filters on userName and externalId are supported
    When the identity provider calls GET "/scim/v2/Users?filter=userName sw \"b\""
    Then the response is a SCIM error with status 400
    And the response field "$.scimType" is "invalidFilter"
    When the identity provider calls GET "/scim/v2/Users?filter=emails.value eq \"bob@example.com\""
    Then the response is a SCIM error with status 400
    And the response field "$.scimType" is "invalidFilter"

  Scenario: Reading an account
    When the identity provider calls GET "/scim/v2/Users/{user:bob}"
    Then the response status is 200
    And the response field "$.userName" is "bob"
    And the response field "$.name.familyName" is "Martin"
    When the identity provider calls GET "/scim/v2/Users/999999"
    Then the response is a SCIM error with status 404
    When the identity provider calls GET "/scim/v2/Users/not-a-number"
    Then the response is a SCIM error with status 404

  Scenario: Replacing an account keeps what the body leaves out
    Given the identity provider calls PATCH "/scim/v2/Users/{user:bob}" with body
      """
      {"schemas": ["urn:ietf:params:scim:api:messages:2.0:PatchOp"],
       "Operations": [{"op": "add", "path": "externalId", "value": "b-1"}]}
      """
    When the identity provider calls PUT "/scim/v2/Users/{user:bob}" with body
      """
      {"schemas": ["urn:ietf:params:scim:schemas:core:2.0:User"], "userName": "robert",
       "name": {"givenName": "Robert", "familyName": "Martin"}, "emails": [{"value": "robert@example.com"}]}
      """
    Then the response status is 200
    And the response field "$.userName" is "robert"
    And the response field "$.emails[0].value" is "robert@example.com"
    And the response field "$.externalId" is "b-1"
    And the account "robert" is enabled with the external id "b-1"

  Scenario: A patch changes the attributes Kanop keeps and drops the others
    Given the identity provider calls PATCH "/scim/v2/Users/{user:bob}" with body
      """
      {"Operations": [{"op": "add", "path": "externalId", "value": "b-1"}]}
      """
    When the identity provider calls PATCH "/scim/v2/Users/{user:bob}" with body
      """
      {"schemas": ["urn:ietf:params:scim:api:messages:2.0:PatchOp"],
       "Operations": [
         {"op": "replace", "path": "name.givenName", "value": "Bobby"},
         {"op": "replace", "path": "urn:ietf:params:scim:schemas:core:2.0:User:name.familyName", "value": "Marley"},
         {"op": "replace", "path": "emails[type eq \"work\"].value", "value": "bobby@example.com"},
         {"op": "add", "path": "urn:ietf:params:scim:schemas:extension:enterprise:2.0:User:department", "value": "R&D"},
         {"op": "replace", "path": "title", "value": "Lead"}]}
      """
    Then the response status is 200
    And the response field "$.name.givenName" is "Bobby"
    And the response field "$.name.familyName" is "Marley"
    And the response field "$.emails[0].value" is "bobby@example.com"

  Scenario: Removing a required attribute is refused, removing the externalId clears it
    Given the identity provider calls PATCH "/scim/v2/Users/{user:bob}" with body
      """
      {"Operations": [{"op": "add", "path": "externalId", "value": "b-1"}]}
      """
    When the identity provider calls PATCH "/scim/v2/Users/{user:bob}" with body
      """
      {"Operations": [{"op": "remove", "path": "userName"}]}
      """
    Then the response is a SCIM error with status 400
    And the response field "$.scimType" is "mutability"
    When the identity provider calls PATCH "/scim/v2/Users/{user:bob}" with body
      """
      {"Operations": [{"op": "remove", "path": "emails[type eq \"work\"].value"}]}
      """
    Then the response is a SCIM error with status 400
    And the response field "$.scimType" is "mutability"
    When the identity provider calls PATCH "/scim/v2/Users/{user:bob}" with body
      """
      {"Operations": [{"op": "Remove", "path": "name.formatted"},
                      {"op": "Remove", "path": "emails[type eq \"work\"].display"},
                      {"op": "remove", "path": "externalId"}]}
      """
    Then the response status is 200
    And the response field "$.externalId" is absent

  Scenario: Deleting an account disables it, ends its sessions and revokes its tokens
    Given the client no longer sends a bearer token
    And the client logs in as "bob" in the browser session "bob"
    And the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop", "scopes": ["kanop.api"]}
      """
    And the response status is 201
    And the identity provider uses a SCIM token of "root"
    When the identity provider calls DELETE "/scim/v2/Users/{user:bob}"
    Then the response status is 204
    And the account "bob" is disabled with the external id "none"
    And the user "bob" has no active personal access token
    Given the client uses the browser session "bob"
    When the client calls GET "/api/v1/me"
    Then the response status is 401
    Given the identity provider uses a SCIM token of "root"
    When the identity provider calls GET "/scim/v2/Users/{user:bob}"
    Then the response status is 200
    And the response field "$.active" is false

  Scenario: A disabled account is enabled again by active true
    Given the identity provider calls DELETE "/scim/v2/Users/{user:bob}"
    When the identity provider calls PATCH "/scim/v2/Users/{user:bob}" with body
      """
      {"schemas": ["urn:ietf:params:scim:api:messages:2.0:PatchOp"],
       "Operations": [{"op": "replace", "value": {"active": true}}]}
      """
    Then the response status is 200
    And the response field "$.active" is true
    And the account "bob" is enabled with the external id "none"

  Scenario: Administrator accounts are out of the directory's reach
    When the identity provider calls DELETE "/scim/v2/Users/{user:root}"
    Then the response is a SCIM error with status 403
    And the SCIM error detail contains "administrator accounts are managed in Kanop"
    When the identity provider calls PATCH "/scim/v2/Users/{user:root}" with body
      """
      {"Operations": [{"op": "replace", "path": "emails[type eq \"work\"].value", "value": "someone@example.com"}]}
      """
    Then the response is a SCIM error with status 403
    When the identity provider calls PUT "/scim/v2/Users/{user:root}" with body
      """
      {"userName": "root", "name": {"givenName": "Root", "familyName": "Admin"},
       "emails": [{"value": "someone@example.com", "primary": true}]}
      """
    Then the response is a SCIM error with status 403
    When the identity provider calls GET "/scim/v2/Users/{user:root}"
    Then the response field "$.emails[0].value" is "root@example.org"

  Scenario: The directory takes over an account it did not create only with the e-mail address it already has
    When the identity provider calls PATCH "/scim/v2/Users/{user:bob}" with body
      """
      {"Operations": [{"op": "replace", "path": "emails[type eq \"work\"].value", "value": "mallory@example.com"}]}
      """
    Then the response is a SCIM error with status 403
    And the SCIM error detail contains "was not created by the directory"
    When the identity provider calls PUT "/scim/v2/Users/{user:bob}" with body
      """
      {"userName": "bob", "externalId": "b-1", "name": {"givenName": "Bob", "familyName": "Martin"},
       "emails": [{"value": "BOB@example.org", "primary": true}]}
      """
    Then the response status is 200
    And the account "bob" is enabled with the external id "b-1"
    When the identity provider calls PATCH "/scim/v2/Users/{user:bob}" with body
      """
      {"Operations": [{"op": "replace", "path": "emails[type eq \"work\"].value", "value": "robert@example.com"}]}
      """
    Then the response status is 200
    And the response field "$.emails[0].value" is "robert@example.com"

  Scenario: A disabled account the directory did not create is not enabled again by the directory
    Given the user "bob" is disabled
    When the identity provider calls PATCH "/scim/v2/Users/{user:bob}" with body
      """
      {"Operations": [{"op": "replace", "value": {"active": true}}]}
      """
    Then the response is a SCIM error with status 403
    And the account "bob" is disabled with the external id "none"
    When the identity provider calls DELETE "/scim/v2/Users/{user:bob}"
    Then the response status is 204

  Scenario: Malformed patch operations and filters are refused with a SCIM error
    When the identity provider calls PATCH "/scim/v2/Users/{user:bob}" with body
      """
      {"Operations": [{"op": {"name": "replace"}, "path": "title", "value": "Lead"}]}
      """
    Then the response is a SCIM error with status 400
    When the identity provider calls PATCH "/scim/v2/Users/{user:bob}" with body
      """
      {"Operations": [{"op": "replace", "path": ["title"], "value": "Lead"}]}
      """
    Then the response is a SCIM error with status 400
    When the identity provider filters "/scim/v2/Users" on userName with a value of 5000 characters
    Then the response is a SCIM error with status 400
    And the response field "$.scimType" is "invalidFilter"

  Scenario: An e-mail address as userName is refused with the way out
    When the identity provider calls POST "/scim/v2/Users" with body
      """
      {"userName": "carol@example.com", "name": {"givenName": "Carol", "familyName": "Doe"},
       "emails": [{"value": "carol@example.com"}]}
      """
    Then the response is a SCIM error with status 400
    And the response field "$.scimType" is "invalidValue"
    And the SCIM error detail contains "nickname"

  Scenario: A taken userName, e-mail or externalId is a uniqueness error
    Given the identity provider calls POST "/scim/v2/Users" with body
      """
      {"userName": "carol", "externalId": "c-42", "name": {"givenName": "Carol", "familyName": "Doe"},
       "emails": [{"value": "carol@example.com"}]}
      """
    When the identity provider calls POST "/scim/v2/Users" with body
      """
      {"userName": "bob", "name": {"givenName": "Bob", "familyName": "Other"}, "emails": [{"value": "x@example.com"}]}
      """
    Then the response is a SCIM error with status 409
    And the response field "$.scimType" is "uniqueness"
    When the identity provider calls POST "/scim/v2/Users" with body
      """
      {"userName": "carol2", "name": {"givenName": "Carol", "familyName": "Two"},
       "emails": [{"value": "carol@example.com"}]}
      """
    Then the response is a SCIM error with status 409
    And the response field "$.scimType" is "uniqueness"
    When the identity provider calls POST "/scim/v2/Users" with body
      """
      {"userName": "carol3", "externalId": "c-42", "name": {"givenName": "Carol", "familyName": "Three"},
       "emails": [{"value": "carol3@example.com"}]}
      """
    Then the response is a SCIM error with status 409
    And the response field "$.scimType" is "uniqueness"

  Scenario: Missing or malformed attributes are invalid values
    When the identity provider calls POST "/scim/v2/Users" with body
      """
      {"userName": "erin", "emails": [{"value": "erin@example.com"}]}
      """
    Then the response is a SCIM error with status 400
    And the response field "$.scimType" is "invalidValue"
    When the identity provider calls POST "/scim/v2/Users" with body
      """
      {"userName": "erin", "name": {"givenName": "Erin", "familyName": "Ray"}, "emails": [{"value": "erin@example.com"}],
       "active": "maybe"}
      """
    Then the response is a SCIM error with status 400
    When the identity provider calls POST "/scim/v2/Users" with body
      """
      {"userName": "erin",
      """
    Then the response is a SCIM error with status 400
    And the response field "$.scimType" is "invalidSyntax"
    When the identity provider calls PATCH "/scim/v2/Users/{user:bob}" with body
      """
      {"Operations": [{"op": "move", "path": "userName", "value": "x"}]}
      """
    Then the response is a SCIM error with status 400
