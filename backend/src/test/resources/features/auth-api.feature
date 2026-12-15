Feature: Authentication API

  Scenario: The auth configuration is public
    When the client calls GET "/api/v1/auth/config"
    Then the response status is 200
    And the response field "$.registrationEnabled" is true
    And the response field "$.docsUrl" is "https://kanop.hagnox.co/next"
    And the response field "$.sourceUrl" is "https://github.com/hagnox/kanop/tree/main"

  Scenario: A user logs in with valid credentials and reaches the profile through the session
    Given the user "alice" exists
    When the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 200
    And the response field "$.redirectUrl" is null
    When the client calls GET "/api/v1/me"
    Then the response status is 200
    And the response field "$.username" is "alice"

  Scenario: A user can log in with the email address
    Given the user "alice" exists
    When the client logs in as "ALICE@example.org" with password "correct-horse-battery"
    Then the response status is 200

  Scenario: A wrong password is rejected
    Given the user "alice" exists
    When the client logs in as "alice" with password "wrong-password-value"
    Then the response status is 401
    And the response field "$.code" is "BAD_CREDENTIALS"

  Scenario: An unknown user is rejected like a wrong password
    When the client logs in as "ghost" with password "wrong-password-value"
    Then the response status is 401
    And the response field "$.code" is "BAD_CREDENTIALS"

  Scenario: Sign-ins are refused for a while after too many failed attempts
    Given the user "alice" exists
    When the client logs in as "alice" with password "wrong-password-value"
    And the client logs in as "alice" with password "wrong-password-value"
    And the client logs in as "alice" with password "wrong-password-value"
    And the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 429
    And the response field "$.code" is "RATE_LIMITED"
    And the response header "Retry-After" is not null

  Scenario Outline: Simultaneous logins of the same user all succeed
    Given the user "alice" exists
    When <count> clients log in as "alice" with password "correct-horse-battery" at the same time
    Then every simultaneous login answers 200
    And the last login time of "alice" is recorded
    And the failed login counter of "alice" is 0

    Examples:
      | count |
      | 2     |
      | 20    |

  Scenario: Wrong passwords sent at the same time as right ones never answer 500
    Given the user "alice" exists
    When these logins of "alice" are sent at the same time
      | password              | count |
      | correct-horse-battery | 10    |
      | wrong-password-value  | 2     |
    Then every simultaneous login with password "correct-horse-battery" answers 200
    And every simultaneous login with password "wrong-password-value" answers 401
    When the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 200
    And the failed login counter of "alice" is 0

  Scenario: Wrong passwords sent at the same time reach the limit
    Given the user "alice" exists
    When these logins of "alice" are sent at the same time
      | password             | count |
      | wrong-password-value | 3     |
    Then every simultaneous login answers 401
    When the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 429
    And the response field "$.code" is "RATE_LIMITED"

  Scenario: An account edit saved across a login keeps the last login time
    Given the user "alice" exists
    When an edit of "alice" that loaded the account before a login changes the email to "alicia@example.org"
    Then the user "alice" has the email "alicia@example.org"
    And the user "alice" has a last login time

  Scenario: A disabled account cannot log in
    Given the user "alice" exists
    And the user "alice" is disabled
    When the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 401
    And the response field "$.code" is "ACCOUNT_DISABLED"

  Scenario: Logging out ends the session
    Given the user "alice" exists
    When the client logs in as "alice" with password "correct-horse-battery"
    And the client calls POST "/api/v1/auth/logout"
    Then the response status is 204
    When the client calls GET "/api/v1/me"
    Then the response status is 401

  Scenario: An anonymous client cannot read the profile
    When the client calls GET "/api/v1/me"
    Then the response status is 401
    And the response field "$.code" is "UNAUTHENTICATED"

  Scenario: A logged-in client reads the profile
    Given the user "alice" exists
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/me"
    Then the response status is 200
    And the response field "$.username" is "alice"
    And the response field "$.admin" is false

  Scenario: A session request without the CSRF token is rejected
    Given the user "alice" exists
    And the client is logged in as "alice"
    And the client does not send the CSRF token
    When the client calls POST "/api/v1/auth/logout"
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"

  Scenario: The login endpoint requires the CSRF token
    Given the user "alice" exists
    And the client does not send the CSRF token
    When the client submits the form POST "/api/v1/auth/login" with
      | username | alice                 |
      | password | correct-horse-battery |
    Then the response status is 403

  Scenario: A junk bearer header does not bypass the CSRF check of a session request
    Given the user "alice" exists
    And the client is logged in as "alice"
    And the client does not send the CSRF token
    And the client sends the header "Authorization" with value "Bearer junk"
    When the client calls POST "/api/v1/auth/logout"
    Then the response status is 403
