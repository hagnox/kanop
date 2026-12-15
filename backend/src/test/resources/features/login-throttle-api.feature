Feature: Failed password sign-ins are throttled without locking the account

  The test profile allows 3 failures per account and address, 6 per address and 10 per account from addresses
  the account never signed in from; the first wait is 60 seconds and doubles with every further failure.

  Background:
    Given the user "alice" exists

  Scenario: Failed password sign-ins do not block the tokens or the single sign-on of the account
    Given the user "alice" has the SSO identity "sub-alice" from the provider "oidc-test"
    And the client is logged in as "alice"
    And the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop", "scopes": ["kanop.mcp", "kanop.api"]}
      """
    And the client uses the token of the last response as bearer
    When the user "alice" is locked
    And the client calls GET "/api/v1/me"
    Then the response status is 200
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    When the client has an MCP token for the user "alice"
    And the client calls the MCP method "tools/list"
    Then the response status is 200
    When an OIDC login completes for subject "sub-alice" with username "alice" and email "alice@example.org"
    Then the login resolves to the user "alice"
    When the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 429
    And the response field "$.code" is "RATE_LIMITED"

  Scenario: A disabled account still refuses its tokens
    Given the client has a bearer token for the user "alice"
    And the user "alice" is disabled
    When the client calls GET "/api/v1/me"
    Then the response status is 401

  Scenario Outline: A wrong password gets the same answer for an unknown, a locked and a disabled account
    Given the user "bob" exists
    And the user "bob" is disabled
    And the sign-ins of "alice" are locked from the address "203.0.113.7"
    And password hashing is counted
    When the client logs in as "<account>" with password "wrong-password-value"
    Then the response status is 401
    And the response field "$.code" is "BAD_CREDENTIALS"
    And the server computed 1 password hash

    Examples:
      | account |
      | ghost   |
      | alice   |
      | bob     |

  Scenario: An account without a password costs a password hash like any other
    Given the user "carol" exists
    And the user "carol" has no password
    And password hashing is counted
    When the client logs in as "carol" with password "wrong-password-value"
    Then the response status is 401
    And the response field "$.code" is "BAD_CREDENTIALS"
    And the server computed 1 password hash

  Scenario: Only the right password tells that the account is disabled
    Given the user "bob" exists
    And the user "bob" is disabled
    When the client logs in as "bob" with password "correct-horse-battery"
    Then the response status is 401
    And the response field "$.code" is "ACCOUNT_DISABLED"

  Scenario: Failed sign-ins from one address do not lock the account for another address
    Given the clock is stopped
    And the sign-ins of "alice" are locked from the address "203.0.113.7"
    And password hashing is counted
    When the client calls from the address "203.0.113.7"
    And the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 429
    And the response field "$.code" is "RATE_LIMITED"
    And the response header "Retry-After" is "60"
    And the server computed 0 password hashes
    When the client calls from the address "198.51.100.20"
    And the client logs in as "alice" with password "wrong-password-value"
    Then the response status is 401
    When the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 200

  Scenario: A throttled address gets the same answer for an unknown account and a known one
    Given the clock is stopped
    And the sign-ins of "alice" are locked from the address "203.0.113.7"
    And the sign-ins of "ghost" are locked from the address "203.0.113.8"
    When the client calls from the address "203.0.113.7"
    And the client logs in as "alice" with password "wrong-password-value"
    Then the response status is 429
    And the response field "$.code" is "RATE_LIMITED"
    And the response header "Retry-After" is "60"
    When the client calls from the address "203.0.113.8"
    And the client logs in as "ghost" with password "wrong-password-value"
    Then the response status is 429
    And the response field "$.code" is "RATE_LIMITED"
    And the response header "Retry-After" is "60"

  Scenario: The addresses of one IPv6 network share their failures
    Given the sign-ins of "alice" are locked from the address "2001:db8:1:2::10"
    When the client calls from the address "2001:db8:1:2:ffff::99"
    And the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 429
    When the client calls from the address "2001:db8:1:3::10"
    And the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 200

  Scenario: The wait doubles with every further failure and a right password ends it
    Given the clock is stopped
    And the user "alice" is locked
    When the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 429
    And the response header "Retry-After" is "60"
    When the clock moves forward by 60 seconds
    And the client logs in as "alice" with password "wrong-password-value"
    Then the response status is 401
    When the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 429
    And the response header "Retry-After" is "120"
    When the clock moves forward by 120 seconds
    And the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 200
    When the client logs in as "alice" with password "wrong-password-value"
    Then the response status is 401

  Scenario: Failures are forgotten after an hour without any
    Given the clock is stopped
    And the user "alice" is locked
    When the clock moves forward by 3600 seconds
    And the client logs in as "alice" with password "wrong-password-value"
    And the client logs in as "alice" with password "wrong-password-value"
    Then the response status is 401
    When the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 200

  Scenario: Wrong passwords sent at the same time never get more checks than the limit
    Given password hashing is counted
    When these logins of "alice" are sent at the same time
      | password             | count |
      | wrong-password-value | 10    |
    Then 3 simultaneous logins answer 401
    And 7 simultaneous logins answer 429
    And the server computed 3 password hashes

  Scenario: Failed sign-ins of many accounts from one address throttle that address
    Given the clock is stopped
    When the client logs in with a wrong password as 6 unknown users
    And the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 429
    And the response header "Retry-After" is "60"
    When the client calls from the address "198.51.100.20"
    And the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 200

  Scenario: An address the account signed in from is not throttled by the failures of other accounts
    Given the client logs in as "alice" with password "correct-horse-battery"
    When the client logs in with a wrong password as 6 unknown users
    And the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 200

  Scenario: Failures of one account from many addresses throttle it only for addresses it never signed in from
    Given the user "alice" signed in from the address "198.51.100.30"
    And the sign-ins of "alice" are locked from the addresses "203.0.113.1,203.0.113.2,203.0.113.3,203.0.113.4"
    When the client calls from the address "198.51.100.20"
    And the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 429
    When the client calls from the address "198.51.100.30"
    And the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 200

  Scenario: A new password lifts the throttle of the account
    Given the user "alice" is locked
    And the administrator "root" exists
    When the administrator "root" sets the password of "alice" to "a-brand-new-secret"
    And the client logs in as "alice" with password "a-brand-new-secret"
    Then the response status is 200
