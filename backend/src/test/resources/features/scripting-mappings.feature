Feature: Entitlement mappings

  Background:
    Given the user "alice" exists
    And the user "bob" exists
    And the user "carol" exists
    And the user "dave" exists
    And the user "frank" exists
    And the user "gina" exists
    And the user "hank" exists
    And the scripting configuration is reloaded
    And the project "MAP" exists with owner "alice"

  Scenario: Mapping files are validated when loaded
    Then the scripting file "mappings/sso-groups.json" is OK
    And the scripting file "mappings/idm-sync.json" is OK
    And the scripting file "mappings/invalid-create-projects.json" is rejected with a message containing "createProjects is not supported"
    And the scripting file "mappings/invalid-trigger.json" is rejected with a message containing "unknown trigger hourly"
    And the scripting file "mappings/invalid-scim-name.json" is rejected with a message containing "kept for directory provisioning"
    And the scripting file "mappings/invalid-mapping-cron.json" is rejected with a message containing "invalid cron"

  Scenario: An OIDC login gives the user the memberships of its groups, then changes and removes them
    When an OIDC login completes for subject "erin-1" with username "sso.erin" and groups "kanop:MAP:TEAM_MEMBER;staff"
    Then the login resolves to the user "sso.erin"
    And "sso.erin" has the roles "TEAM_MEMBER" in the project "MAP" from the mapping "sso-groups"
    And the last run of the mapping "sso-groups" reports 1 added, 0 updated, 0 removed, 0 skipped, 0 conflicts and 0 ignored
    And the last run of the mapping "sso-groups" was called by the user "sso.erin"
    When an OIDC login completes for subject "erin-1" with username "sso.erin" and groups "kanop:MAP:PRODUCT_OWNER+SCRUM_MASTER"
    Then "sso.erin" has the roles "PRODUCT_OWNER, SCRUM_MASTER" in the project "MAP" from the mapping "sso-groups"
    And the last run of the mapping "sso-groups" reports 0 added, 1 updated, 0 removed, 0 skipped, 0 conflicts and 0 ignored
    When an OIDC login completes for subject "erin-1" with username "sso.erin" and groups ""
    Then "sso.erin" has no membership in the project "MAP"
    And the last run of the mapping "sso-groups" reports 0 added, 0 updated, 1 removed, 0 skipped, 0 conflicts and 0 ignored

  Scenario: A SAML login gives the user the memberships of its group attributes
    When a SAML login completes for name id "sam-1" with username "sso.sam" and groups "kanop:MAP:STAKEHOLDER"
    Then the login resolves to the user "sso.sam"
    And "sso.sam" has the roles "STAKEHOLDER" in the project "MAP" from the mapping "sso-groups"

  Scenario: A login mapping cannot give memberships to another user
    When an OIDC login completes for subject "erin-1" with username "sso.erin" and groups "kanop:MAP:TEAM_MEMBER;steal:carol:MAP"
    Then the login resolves to the user "sso.erin"
    And "carol" has no membership in the project "MAP"
    And the last run of the mapping "sso-groups" reports 1 added, 0 updated, 0 removed, 0 skipped, 0 conflicts and 1 ignored

  Scenario: A login mapping only touches the rows of the logged-in user
    Given "carol" is TEAM_MEMBER of project "MAP" through the mapping "sso-groups"
    When an OIDC login completes for subject "erin-1" with username "sso.erin" and groups ""
    Then the login resolves to the user "sso.erin"
    And "carol" has the roles "TEAM_MEMBER" in the project "MAP" from the mapping "sso-groups"

  Scenario: A failing login mapping never blocks the login
    When an OIDC login completes for subject "erin-1" with username "sso.erin" and groups "boom"
    Then the login resolves to the user "sso.erin"
    And the last run of the mapping "sso-groups" failed with an error containing "mapping crashed"

  Scenario: A login mapping skips archived projects
    Given the project "MAP" is archived
    When an OIDC login completes for subject "erin-1" with username "sso.erin" and groups "kanop:MAP:TEAM_MEMBER"
    Then the login resolves to the user "sso.erin"
    And "sso.erin" has no membership in the project "MAP"
    And the last run of the mapping "sso-groups" reports 0 added, 0 updated, 0 removed, 1 skipped, 0 conflicts and 0 ignored

  Scenario: A scheduled mapping adds, changes and removes its own rows only
    Given "dave" is TEAM_MEMBER of project "MAP" through the mapping "idm-sync"
    And "frank" is TEAM_MEMBER of project "MAP" through the mapping "idm-sync"
    And "gina" is TEAM_MEMBER of project "MAP"
    And "hank" is TEAM_MEMBER of project "MAP" through the mapping "sso-groups"
    And the IdM returns the memberships
      """
      {"memberships": [
        {"user": {"username": "bob"}, "projectKey": "MAP", "roles": ["PRODUCT_OWNER"]},
        {"user": {"username": "Carol"}, "projectKey": "MAP", "roles": ["TEAM_MEMBER"]},
        {"user": {"username": "dave"}, "projectKey": "MAP", "roles": ["STAKEHOLDER"]},
        {"user": {"username": "nobody"}, "projectKey": "MAP", "roles": ["TEAM_MEMBER"]},
        {"user": {"username": "bob"}, "projectKey": "NOPE", "roles": ["TEAM_MEMBER"]}
      ]}
      """
    When the scheduled mapping "idm-sync" runs
    Then "bob" has the roles "PRODUCT_OWNER" in the project "MAP" from the mapping "idm-sync"
    And "carol" has the roles "TEAM_MEMBER" in the project "MAP" from the mapping "idm-sync"
    And "dave" has the roles "STAKEHOLDER" in the project "MAP" from the mapping "idm-sync"
    And "frank" has no membership in the project "MAP"
    And "gina" has the roles "TEAM_MEMBER" in the project "MAP" set by hand
    And "hank" has the roles "TEAM_MEMBER" in the project "MAP" from the mapping "sso-groups"
    And "alice" has the roles "PRODUCT_OWNER, SCRUM_MASTER" in the project "MAP" set by hand
    And the last run of the mapping "idm-sync" reports 2 added, 1 updated, 1 removed, 0 skipped, 0 conflicts and 2 ignored

  # carol@example.org is only the address carol typed when she registered: nobody vouches for it.
  Scenario: A mapping matches the e-mail asserted by the identity provider, never a self-registered address
    Given an OIDC login completes for subject "ida-sub" with username "ida" and email "ida@corp.example"
    And the IdM returns the memberships
      """
      {"memberships": [
        {"user": {"email": "IDA@Corp.Example"}, "projectKey": "MAP", "roles": ["TEAM_MEMBER"]},
        {"user": {"email": "carol@example.org"}, "projectKey": "MAP", "roles": ["TEAM_MEMBER"]}
      ]}
      """
    When the scheduled mapping "idm-sync" runs
    Then "ida" has the roles "TEAM_MEMBER" in the project "MAP" from the mapping "idm-sync"
    And "carol" has no membership in the project "MAP"
    And the last run of the mapping "idm-sync" reports 1 added, 0 updated, 0 removed, 0 skipped, 0 conflicts and 1 ignored

  Scenario: An e-mail the identity provider did not verify is not asserted
    Given an OIDC login completes for subject "jo-sub" with username "joan" and the unverified email "joan@corp.example"
    And the IdM returns the memberships
      """
      {"memberships": [
        {"user": {"email": "joan@corp.example"}, "projectKey": "MAP", "roles": ["TEAM_MEMBER"]}
      ]}
      """
    When the scheduled mapping "idm-sync" runs
    Then "joan" has no membership in the project "MAP"
    And the last run of the mapping "idm-sync" reports 0 added, 0 updated, 0 removed, 0 skipped, 0 conflicts and 1 ignored

  Scenario: The asserted e-mail is the one of the last sign-in, from OIDC or SAML
    Given an OIDC login completes for subject "kim-sub" with username "kim" and email "kim@old.example"
    And an OIDC login completes for subject "kim-sub" with username "kim" and email "kim@new.example"
    And a SAML login completes for name id "lea-id" with username "lea" and email "lea@corp.example"
    And the IdM returns the memberships
      """
      {"memberships": [
        {"user": {"email": "kim@old.example"}, "projectKey": "MAP", "roles": ["TEAM_MEMBER"]},
        {"user": {"email": "kim@new.example"}, "projectKey": "MAP", "roles": ["SCRUM_MASTER"]},
        {"user": {"email": "lea@corp.example"}, "projectKey": "MAP", "roles": ["TEAM_MEMBER"]}
      ]}
      """
    When the scheduled mapping "idm-sync" runs
    Then "kim" has the roles "SCRUM_MASTER" in the project "MAP" from the mapping "idm-sync"
    And "lea" has the roles "TEAM_MEMBER" in the project "MAP" from the mapping "idm-sync"
    And the last run of the mapping "idm-sync" reports 2 added, 0 updated, 0 removed, 0 skipped, 0 conflicts and 1 ignored

  Scenario: An identity linked to an existing account asserts its e-mail at the next sign-in
    Given the user "dave" links the OIDC subject "dave-sub" directly
    And an OIDC login completes for subject "dave-sub" with username "dave" and email "dave@corp.example"
    And the IdM returns the memberships
      """
      {"memberships": [
        {"user": {"email": "dave@corp.example"}, "projectKey": "MAP", "roles": ["TEAM_MEMBER"]}
      ]}
      """
    When the scheduled mapping "idm-sync" runs
    Then "dave" has the roles "TEAM_MEMBER" in the project "MAP" from the mapping "idm-sync"

  # Two accounts whose providers assert the same address: the mapping cannot tell which one it means.
  Scenario: An e-mail asserted for several accounts matches none of them
    Given an OIDC login completes for subject "max-1" with username "max" and email "max@corp.example"
    And a SAML login completes for name id "max-2" with username "maxime" and email "max@corp.example"
    And the IdM returns the memberships
      """
      {"memberships": [
        {"user": {"email": "max@corp.example"}, "projectKey": "MAP", "roles": ["TEAM_MEMBER"]}
      ]}
      """
    When the scheduled mapping "idm-sync" runs
    Then "max" has no membership in the project "MAP"
    And "maxime" has no membership in the project "MAP"
    And the last run of the mapping "idm-sync" reports 0 added, 0 updated, 0 removed, 0 skipped, 0 conflicts and 1 ignored

  Scenario: A user with a manual membership keeps it and the conflict is reported
    Given "gina" is TEAM_MEMBER of project "MAP"
    And "hank" is TEAM_MEMBER of project "MAP" through the mapping "sso-groups"
    And the IdM returns the memberships
      """
      {"memberships": [
        {"user": {"username": "gina"}, "projectKey": "MAP", "roles": ["SCRUM_MASTER"]},
        {"user": {"username": "hank"}, "projectKey": "MAP", "roles": ["SCRUM_MASTER"]}
      ]}
      """
    When the scheduled mapping "idm-sync" runs
    Then "gina" has the roles "TEAM_MEMBER" in the project "MAP" set by hand
    And "hank" has the roles "TEAM_MEMBER" in the project "MAP" from the mapping "sso-groups"
    And the last run of the mapping "idm-sync" reports 0 added, 0 updated, 0 removed, 0 skipped, 2 conflicts and 0 ignored

  Scenario: Invalid role sets, public stakeholders and the project owner are skipped
    Given the project "PUB" exists with owner "alice"
    And the project "PUB" is public
    And the IdM returns the memberships
      """
      {"memberships": [
        {"user": {"username": "bob"}, "projectKey": "MAP", "roles": ["TEAM_MEMBER", "SCRUM_MASTER"]},
        {"user": {"username": "carol"}, "projectKey": "PUB", "roles": ["STAKEHOLDER"]},
        {"user": {"username": "alice"}, "projectKey": "MAP", "roles": ["TEAM_MEMBER"]}
      ]}
      """
    When the scheduled mapping "idm-sync" runs
    Then "bob" has no membership in the project "MAP"
    And "carol" has no membership in the project "PUB"
    And "alice" has the roles "PRODUCT_OWNER, SCRUM_MASTER" in the project "MAP" set by hand
    And the last run of the mapping "idm-sync" reports 0 added, 0 updated, 0 removed, 3 skipped, 0 conflicts and 0 ignored

  Scenario: The last product owner of a project is kept
    Given the project "LPO" exists with owner "frank"
    And the user "frank" is disabled
    And "bob" is PRODUCT_OWNER of project "LPO" through the mapping "idm-sync"
    And "carol" is PRODUCT_OWNER of project "LPO" through the mapping "idm-sync"
    And the IdM returns the memberships
      """
      {"memberships": []}
      """
    When the scheduled mapping "idm-sync" runs
    Then "bob" has no membership in the project "LPO"
    And "carol" has the roles "PRODUCT_OWNER" in the project "LPO" from the mapping "idm-sync"
    And the last run of the mapping "idm-sync" reports 0 added, 0 updated, 1 removed, 1 skipped, 0 conflicts and 0 ignored

  Scenario: Archived projects are skipped
    Given the project "ARC" exists with owner "alice"
    And "carol" is TEAM_MEMBER of project "ARC" through the mapping "idm-sync"
    And the project "ARC" is archived
    And the IdM returns the memberships
      """
      {"memberships": [{"user": {"username": "bob"}, "projectKey": "ARC", "roles": ["TEAM_MEMBER"]}]}
      """
    When the scheduled mapping "idm-sync" runs
    Then "bob" has no membership in the project "ARC"
    And "carol" has the roles "TEAM_MEMBER" in the project "ARC" from the mapping "idm-sync"
    And the last run of the mapping "idm-sync" reports 0 added, 0 updated, 0 removed, 2 skipped, 0 conflicts and 0 ignored

  Scenario: An invalid script output changes nothing
    Given "dave" is TEAM_MEMBER of project "MAP" through the mapping "idm-sync"
    And the IdM returns the memberships
      """
      {"memberships": [{"user": {}, "projectKey": "MAP", "roles": ["TEAM_MEMBER"]}]}
      """
    When the scheduled mapping "idm-sync" runs
    Then "dave" has the roles "TEAM_MEMBER" in the project "MAP" from the mapping "idm-sync"
    And the last run of the mapping "idm-sync" failed with an error containing "INVALID_OUTPUT"

  Scenario: A failing IdM call changes nothing
    Given "dave" is TEAM_MEMBER of project "MAP" through the mapping "idm-sync"
    When the scheduled mapping "idm-sync" runs
    Then "dave" has the roles "TEAM_MEMBER" in the project "MAP" from the mapping "idm-sync"
    And the last run of the mapping "idm-sync" failed with an error containing "IdM answered 201"

  Scenario: The users of a mapping can be identified by an SSO identity
    Given the user "bob" has the SSO identity "bob-sub" from the provider "oidc-test"
    And the IdM returns the memberships
      """
      {"memberships": [{"user": {"issuer": "https://idp.example.test/realms/test", "subject": "bob-sub"}, "projectKey": "MAP", "roles": ["TEAM_MEMBER"]}]}
      """
    When the scheduled mapping "idm-sync" runs
    Then "bob" has the roles "TEAM_MEMBER" in the project "MAP" from the mapping "idm-sync"

  Scenario: A dry run reports the diff that the applied run makes, without changing anything
    Given "frank" is TEAM_MEMBER of project "MAP" through the mapping "idm-sync"
    And "gina" is TEAM_MEMBER of project "MAP"
    And the IdM returns the memberships
      """
      {"memberships": [
        {"user": {"username": "bob"}, "projectKey": "MAP", "roles": ["PRODUCT_OWNER"]},
        {"user": {"username": "gina"}, "projectKey": "MAP", "roles": ["SCRUM_MASTER"]}
      ]}
      """
    When an administrator previews the mapping "idm-sync"
    Then the preview lists 3 changes
    And the preview reports ADD for "bob" in the project "MAP"
    And the preview reports REMOVE for "frank" in the project "MAP"
    And the preview reports CONFLICT for "gina" in the project "MAP"
    And "bob" has no membership in the project "MAP"
    And "frank" has the roles "TEAM_MEMBER" in the project "MAP" from the mapping "idm-sync"
    And the last run of the mapping "idm-sync" was not applied
    When the scheduled mapping "idm-sync" runs and reports its diff
    Then the preview has the same changes as the applied run
    And "bob" has the roles "PRODUCT_OWNER" in the project "MAP" from the mapping "idm-sync"
    And "frank" has no membership in the project "MAP"

  Scenario: Only administrators can preview a mapping
    Then a non-administrator cannot preview the mapping "idm-sync"

  Scenario: A mapping in report-only mode never applies its diff
    Given the IdM returns the memberships
      """
      {"memberships": [{"user": {"username": "bob"}, "projectKey": "MAP", "roles": ["TEAM_MEMBER"]}]}
      """
    When the scheduled mapping "idm-report-only" runs
    Then "bob" has no membership in the project "MAP"
    And the last run of the mapping "idm-report-only" was not applied
    And the last run of the mapping "idm-report-only" reports 1 added, 0 updated, 0 removed, 0 skipped, 0 conflicts and 0 ignored

  Scenario: A membership managed by a mapping cannot be edited by hand
    Given "dave" is TEAM_MEMBER of project "MAP" through the mapping "idm-sync"
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:MAP}/members"
    Then the response status is 200
    And the response field "$[0].source" is null
    And the response field "$[1].user.username" is "dave"
    And the response field "$[1].source" is "idm-sync"
    When the client calls PUT "/api/v1/projects/{project:MAP}/members/{user:dave}" with body
      """
      {"roles": ["SCRUM_MASTER"]}
      """
    Then the response status is 409
    And the response field "$.code" is "MANAGED_BY_MAPPING"
    When the client calls DELETE "/api/v1/projects/{project:MAP}/members/{user:dave}"
    Then the response status is 409
    And "dave" has the roles "TEAM_MEMBER" in the project "MAP" from the mapping "idm-sync"

  Scenario: The removal guard refuses a run that would wipe the managed rows
    Given "bob" is TEAM_MEMBER of 6 projects "G" owned by "alice" through the mapping "idm-sync"
    And the IdM returns the memberships
      """
      {"memberships": []}
      """
    When the scheduled mapping "idm-sync" runs
    Then "bob" has 6 memberships from the mapping "idm-sync"
    And the last run of the mapping "idm-sync" failed with an error containing "REMOVAL_GUARD: the run would remove 6 of 6 managed rows"

  Scenario: The removal guard lets a partial answer under the threshold through
    Given "bob" is TEAM_MEMBER of 10 projects "G" owned by "alice" through the mapping "idm-sync"
    And the IdM returns "bob" as TEAM_MEMBER in 8 projects "G"
    When the scheduled mapping "idm-sync" runs
    Then "bob" has 8 memberships from the mapping "idm-sync"
    And the last run of the mapping "idm-sync" reports 0 added, 0 updated, 2 removed, 0 skipped, 0 conflicts and 0 ignored

  Scenario: The removal guard refuses a partial answer over the threshold
    Given "bob" is TEAM_MEMBER of 30 projects "G" owned by "alice" through the mapping "idm-sync"
    And the IdM returns "bob" as TEAM_MEMBER in 23 projects "G"
    When the scheduled mapping "idm-sync" runs
    Then "bob" has 30 memberships from the mapping "idm-sync"
    And the last run of the mapping "idm-sync" failed with an error containing "would remove 7 of 30 managed rows"

  Scenario: A dry run shows the removals and the removal guard verdict
    Given "bob" is TEAM_MEMBER of 6 projects "G" owned by "alice" through the mapping "idm-sync"
    And the IdM returns the memberships
      """
      {"memberships": []}
      """
    When an administrator previews the mapping "idm-sync"
    Then the preview lists 6 changes
    And the preview reports REMOVE for "bob" in the project "G6"
    And the preview is blocked by the removal guard

  Scenario: A mapping without removal guard may remove every row
    Given "bob" is TEAM_MEMBER of 6 projects "G" owned by "alice" through the mapping "idm-unguarded"
    And the IdM returns the memberships
      """
      {"memberships": []}
      """
    When the scheduled mapping "idm-unguarded" runs
    Then "bob" has 0 memberships from the mapping "idm-unguarded"
    And the scripting file "mappings/invalid-max-removals.json" is rejected with a message containing "maxRemovals"

  Scenario: A mapping script has no Kanop identity
    When the scheduled mapping "probe-identity" runs
    Then the last run of the mapping "probe-identity" failed with an error containing "UNAUTHENTICATED"

  Scenario: A row of a removed mapping becomes editable by hand
    Given "dave" is TEAM_MEMBER of project "MAP" through the mapping "idm-report-only"
    When the scripting file "mappings/idm-report-only.json" is removed
    And the client is logged in as "alice"
    And the client calls GET "/api/v1/projects/{project:MAP}/members"
    Then the response field "$[1].source" is null
    When the client calls PUT "/api/v1/projects/{project:MAP}/members/{user:dave}" with body
      """
      {"roles": ["SCRUM_MASTER"]}
      """
    Then the response status is 200
    And "dave" has the roles "SCRUM_MASTER" in the project "MAP" set by hand

  Scenario: The MCP member tools refuse to edit a membership managed by a mapping
    Given "dave" is TEAM_MEMBER of project "MAP" through the mapping "idm-sync"
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "set_member_roles" with arguments
      """
      {"projectId": {project:MAP}, "userId": {user:dave}, "roles": ["SCRUM_MASTER"]}
      """
    Then the MCP tool call fails with "MANAGED_BY_MAPPING"
    When the client calls the MCP tool "remove_member" with arguments
      """
      {"projectId": {project:MAP}, "userId": {user:dave}}
      """
    Then the MCP tool call fails with "MANAGED_BY_MAPPING"
    And "dave" has the roles "TEAM_MEMBER" in the project "MAP" from the mapping "idm-sync"
