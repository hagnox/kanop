@admin-users
Feature: Pending accounts

  A self-registered account is pending until the link mailed to its address is followed. An administrator can
  activate it, nobody finds it in the directory, and it is deleted once it has waited too long.

  Background:
    Given the user "alice" exists
    And the administrator "root" exists
    And the project "KAN" exists with owner "alice"
    And the visitor "newbie" registered with the password "a-long-enough-secret"

  Scenario: An administrator activates a pending account
    Given the client is logged in as "root"
    When the client calls GET "/api/v1/admin/users/{user:newbie}"
    Then the response status is 200
    And the response field "$.registrationPending" is true
    When the client calls GET "/api/v1/admin/users?state=PENDING"
    Then the response field "$.total" is the number 1
    And the response field "$.items[0].username" is "newbie"
    When the client calls POST "/api/v1/admin/users/{user:newbie}/activation"
    Then the response status is 200
    And the response field "$.registrationPending" is false
    And the response field "$.enabled" is true
    When the client calls POST "/api/v1/admin/users/{user:newbie}/activation"
    Then the response status is 200
    And the response field "$.registrationPending" is false
    When the client calls GET "/api/v1/admin/users?state=PENDING"
    Then the response field "$.total" is the number 0
    When the client confirms the e-mail address with the emailed link
    Then the response status is 400
    And the response field "$.code" is "INVALID_VERIFICATION_TOKEN"
    When the client logs in as "newbie" with password "a-long-enough-secret"
    Then the response status is 200

  Scenario: Only an administrator activates an account
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/admin/users/{user:newbie}/activation"
    Then the response status is 403
    And the user "newbie" is still pending

  Scenario: An unknown account cannot be activated
    Given the client is logged in as "root"
    When the client calls POST "/api/v1/admin/users/999999/activation"
    Then the response status is 404
    And the response field "$.code" is "USER_NOT_FOUND"

  Scenario: An administrator activates a pending account through MCP
    Given the client has an MCP token for the user "root"
    When the client calls the MCP tool "activate_user" with arguments
      """
      {"userId": {user:newbie}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.registrationPending" is "false"
    And the user "newbie" is no longer pending

  Scenario: A pending account is deleted once the delay has passed, with its links
    Given the clock is stopped
    When 31 days pass
    And the expired pending accounts are deleted
    Then the user "newbie" does not exist
    And no account link of "newbie" is left

  Scenario: A pending account is kept until the delay has passed
    Given the clock is stopped
    When 29 days pass
    And the expired pending accounts are deleted
    Then the user "newbie" is still pending

  Scenario: An active or activated account is never deleted for its age
    Given the user "old" exists
    And the client is logged in as "root"
    And the client calls POST "/api/v1/admin/users/{user:newbie}/activation"
    And the clock is stopped
    When 400 days pass
    And the expired pending accounts are deleted
    Then the user "newbie" is no longer pending
    And the user "old" has the email "old@example.org"

  Scenario: A pending account that belongs to a team or a project is kept
    Given the visitor "member" registered with the password "a-long-enough-secret"
    And "member" is TEAM_MEMBER of project "KAN"
    And the clock is stopped
    When 31 days pass
    And the expired pending accounts are deleted
    Then the user "member" is still pending
    And the user "newbie" does not exist

  Scenario: A pending account given the administrator right is kept
    Given the visitor "chief" registered with the password "a-long-enough-secret"
    And the user "chief" is made an administrator in the database
    And the clock is stopped
    When 31 days pass
    And the expired pending accounts are deleted
    Then the user "chief" is still pending
    And the user "newbie" does not exist

  Scenario: Nobody finds a pending account in the directory, not even by its exact username
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/users?query=newbie"
    Then the response status is 200
    And the response field "$" has 0 items
    Given the client is logged in as "root"
    When the client calls GET "/api/v1/users?query=newbie"
    Then the response field "$" has 0 items
    When the client calls POST "/api/v1/admin/users/{user:newbie}/activation"
    And the client is logged in as "alice"
    And the client calls GET "/api/v1/users?query=newbie"
    Then the response field "$" has 1 items

  Scenario: A pending account cannot be added to a team or a project
    Given the client is logged in as "alice"
    When the client calls PUT "/api/v1/teams/{team:Team KAN}/members/{user:newbie}" with body
      """
      {"role": "TEAM_MEMBER"}
      """
    Then the response status is 404
    And the response field "$.code" is "USER_NOT_FOUND"
    When the client calls PUT "/api/v1/projects/{project:KAN}/members/{user:newbie}" with body
      """
      {"roles": ["TEAM_MEMBER"]}
      """
    Then the response status is 404
    And the response field "$.code" is "USER_NOT_FOUND"
