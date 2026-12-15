@scim
Feature: SCIM Groups are the teams a directory creates

  A group becomes a team owned by the administrator of the token. Its members are team members with the source
  scim: the directory adds, removes and replaces them, team managers cannot change them by hand
  while a token with the SCIM scope is active. Only the teams created over SCIM are groups.

  Background:
    Given the administrator "root" exists
    And the user "alice" exists with first name "Alice" and last name "Smith"
    And the user "bob" exists with first name "Bob" and last name "Martin"
    And the user "carol" exists with first name "Carol" and last name "Jones"
    And the identity provider uses a SCIM token of "root"

  Scenario: Creating a group creates a team owned by the token's administrator, with its members
    When the identity provider calls POST "/scim/v2/Groups" with body
      """
      {"schemas": ["urn:ietf:params:scim:schemas:core:2.0:Group"], "displayName": "Platform",
       "externalId": "grp-1", "members": [{"value": "{user:alice}"}, {"value": "{user:bob}"}]}
      """
    Then the response status is 201
    And the response is SCIM JSON
    And the response header "Location" contains "http://localhost:8080/scim/v2/Groups/"
    And the response field "$.displayName" is "Platform"
    And the response field "$.externalId" is "grp-1"
    And the response field "$.members" has 2 items
    And the response field "$.members[0].display" is "alice"
    And the response field "$.meta.resourceType" is "Group"
    And the team "Platform" is owned by "root" and was created by the directory
    And "alice" has the team role TEAM_MEMBER in the team "Platform"
    And "bob" has the team role TEAM_MEMBER in the team "Platform"
    And "root" has the team role SCRUM_MASTER in the team "Platform"
    When the identity provider calls GET "/scim/v2/Users/{user:alice}"
    Then the response field "$.groups[0].display" is "Platform"

  Scenario: A group is found by its displayName without regard to case, or by its externalId
    Given the identity provider calls POST "/scim/v2/Groups" with body
      """
      {"displayName": "Platform", "externalId": "grp-1"}
      """
    When the identity provider calls GET "/scim/v2/Groups?filter=displayName eq \"platform\""
    Then the response field "$.totalResults" is the number 1
    And the response field "$.Resources[0].displayName" is "Platform"
    When the identity provider calls GET "/scim/v2/Groups?filter=externalId eq \"GRP-1\""
    Then the response field "$.totalResults" is the number 0
    When the identity provider calls GET "/scim/v2/Groups?filter=members eq \"1\""
    Then the response is a SCIM error with status 400
    And the response field "$.scimType" is "invalidFilter"

  Scenario: Teams made in Kanop are not groups
    Given the team "Design" exists with owner "alice"
    When the identity provider calls GET "/scim/v2/Groups?filter=displayName eq \"Design\""
    Then the response field "$.totalResults" is the number 0
    When the identity provider calls GET "/scim/v2/Groups/{team:Design}"
    Then the response is a SCIM error with status 404
    When the identity provider calls POST "/scim/v2/Groups" with body
      """
      {"displayName": "design"}
      """
    Then the response is a SCIM error with status 409
    And the response field "$.scimType" is "uniqueness"

  Scenario: Members are added, removed and replaced by patch, and the group is renamed
    Given the identity provider calls POST "/scim/v2/Groups" with body
      """
      {"displayName": "Platform", "members": [{"value": "{user:alice}"}]}
      """
    When the identity provider calls PATCH "/scim/v2/Groups/{team:Platform}" with body
      """
      {"schemas": ["urn:ietf:params:scim:api:messages:2.0:PatchOp"], "Operations": [
        {"op": "add", "path": "members", "value": [{"value": "{user:bob}"}, {"value": "{user:carol}"}]},
        {"op": "remove", "path": "members[value eq \"{user:alice}\"]"}]}
      """
    Then the response status is 200
    And the response field "$.members" has 2 items
    And "alice" is not in the team "Platform"
    And "carol" has the team role TEAM_MEMBER in the team "Platform"
    When the identity provider calls PATCH "/scim/v2/Groups/{team:Platform}" with body
      """
      {"Operations": [{"op": "replace", "path": "members", "value": [{"value": "{user:alice}"}]},
                      {"op": "replace", "path": "displayName", "value": "Core platform"}]}
      """
    Then the response field "$.displayName" is "Core platform"
    And the response field "$.members" has 1 items
    And "alice" has the team role TEAM_MEMBER in the team "Core platform"
    And "bob" is not in the team "Core platform"
    And "carol" is not in the team "Core platform"
    When the identity provider calls PATCH "/scim/v2/Groups/{team:Core platform}" with body
      """
      {"Operations": [{"op": "remove", "path": "members"}]}
      """
    Then the response field "$.members" has 0 items
    And "root" has the team role SCRUM_MASTER in the team "Core platform"

  Scenario: PUT replaces the name and the member list, and keeps the externalId it leaves out
    Given the identity provider calls POST "/scim/v2/Groups" with body
      """
      {"displayName": "Platform", "externalId": "grp-1", "members": [{"value": "{user:alice}"}]}
      """
    When the identity provider calls PUT "/scim/v2/Groups/{team:Platform}" with body
      """
      {"displayName": "Platform team", "members": [{"value": "{user:bob}"}]}
      """
    Then the response status is 200
    And the response field "$.externalId" is "grp-1"
    And "bob" has the team role TEAM_MEMBER in the team "Platform team"
    And "alice" is not in the team "Platform team"

  Scenario: Members are left out when the directory excludes them
    Given the identity provider calls POST "/scim/v2/Groups" with body
      """
      {"displayName": "Platform", "members": [{"value": "{user:alice}"}]}
      """
    When the identity provider calls GET "/scim/v2/Groups/{team:Platform}?excludedAttributes=members"
    Then the response field "$.displayName" is "Platform"
    And the response field "$.members" is absent
    When the identity provider calls GET "/scim/v2/Groups?excludedAttributes=members"
    Then the response field "$.Resources[0].members" is absent

  Scenario: A disabled account is not added to a group
    Given the user "carol" is disabled
    When the identity provider calls POST "/scim/v2/Groups" with body
      """
      {"displayName": "Platform", "members": [{"value": "{user:alice}"}, {"value": "{user:carol}"}]}
      """
    Then the response status is 201
    And the response field "$.members" has 1 items
    And "alice" has the team role TEAM_MEMBER in the team "Platform"

  Scenario: A member that is not a Kanop user is refused
    Given the identity provider calls POST "/scim/v2/Groups" with body
      """
      {"displayName": "Platform"}
      """
    When the identity provider calls PATCH "/scim/v2/Groups/{team:Platform}" with body
      """
      {"Operations": [{"op": "add", "path": "members", "value": [{"value": "999999"}]}]}
      """
    Then the response is a SCIM error with status 400
    And the response field "$.scimType" is "invalidValue"
    And the SCIM error detail contains "provision the user first"

  Scenario: A user who is already a member by hand is taken over with their role, the owner stays as is
    Given the identity provider calls POST "/scim/v2/Groups" with body
      """
      {"displayName": "Platform"}
      """
    And "alice" is SCRUM_MASTER of team "Platform"
    When the identity provider calls PATCH "/scim/v2/Groups/{team:Platform}" with body
      """
      {"Operations": [{"op": "add", "path": "members", "value": [{"value": "{user:alice}"}, {"value": "{user:root}"}]}]}
      """
    Then the response field "$.members" has 1 items
    And "alice" has the team role SCRUM_MASTER in the team "Platform"
    And "root" has the team role SCRUM_MASTER in the team "Platform"

  Scenario: Members managed by the directory are changed by hand only once its token is revoked
    Given the identity provider calls POST "/scim/v2/Groups" with body
      """
      {"displayName": "Platform", "members": [{"value": "{user:alice}"}]}
      """
    And the client no longer sends a bearer token
    And the client is logged in as "root"
    When the client calls PUT "/api/v1/teams/{team:Platform}/members/{user:alice}" with body
      """
      {"role": "SCRUM_MASTER"}
      """
    Then the response status is 409
    And the response field "$.code" is "MANAGED_BY_MAPPING"
    When the client calls DELETE "/api/v1/teams/{team:Platform}/members/{user:alice}"
    Then the response status is 409
    And the response field "$.code" is "MANAGED_BY_MAPPING"
    When the client calls GET "/api/v1/teams/{team:Platform}"
    Then the response field "$.members[?(@.user.username == 'alice')].source" is "scim"
    When the client calls PUT "/api/v1/teams/{team:Platform}/members/{user:bob}" with body
      """
      {"role": "TEAM_MEMBER"}
      """
    Then the response status is 200
    When the client calls DELETE "/api/v1/me/tokens/{token:directory}"
    Then the response status is 204
    When the client calls DELETE "/api/v1/teams/{team:Platform}/members/{user:alice}"
    Then the response status is 204

  Scenario: A team that has projects is not deleted by the directory
    Given the identity provider calls POST "/scim/v2/Groups" with body
      """
      {"displayName": "Platform"}
      """
    And the project "PLT" exists with owner "alice"
    And the project "PLT" belongs to the team "Platform"
    When the identity provider calls DELETE "/scim/v2/Groups/{team:Platform}"
    Then the response is a SCIM error with status 409
    And the SCIM error detail contains "has projects"
    And the project "PLT" belongs to the team "Platform" owned by "root"

  Scenario: A team without projects is deleted with its memberships
    Given the identity provider calls POST "/scim/v2/Groups" with body
      """
      {"displayName": "Platform", "members": [{"value": "{user:alice}"}]}
      """
    When the identity provider calls DELETE "/scim/v2/Groups/{team:Platform}"
    Then the response status is 204
    When the identity provider calls GET "/scim/v2/Groups?filter=displayName eq \"Platform\""
    Then the response field "$.totalResults" is the number 0
    When the identity provider calls GET "/scim/v2/Users/{user:alice}"
    Then the response field "$.groups" has 0 items

  Scenario: A displayName or an externalId already taken is refused
    Given the identity provider calls POST "/scim/v2/Groups" with body
      """
      {"displayName": "Platform", "externalId": "grp-1"}
      """
    When the identity provider calls POST "/scim/v2/Groups" with body
      """
      {"displayName": "Mobile", "externalId": "grp-1"}
      """
    Then the response is a SCIM error with status 409
    And the response field "$.scimType" is "uniqueness"
    When the identity provider calls POST "/scim/v2/Groups" with body
      """
      {"displayName": "  "}
      """
    Then the response is a SCIM error with status 400
    And the response field "$.scimType" is "invalidValue"
