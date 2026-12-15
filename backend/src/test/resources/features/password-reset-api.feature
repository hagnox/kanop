Feature: Password reset by email

  Scenario: A known email receives a reset link
    Given the user "alice" exists
    When the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "Alice@Example.org"}
      """
    Then the response status is 202
    And 1 emails were sent
    And the last email is addressed to "alice@example.org" and links to the reset page
    And the password reset tokens are stored hashed

  Scenario Outline: The reset request answers before any e-mail leaves, for a known and an unknown address
    Given the user "alice" exists
    And the mail server holds every message
    When the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "<email>"}
      """
    Then the response status is 202
    And the response body is empty
    And no email has been sent yet
    When the mail server releases the messages
    Then <count> emails were sent

    Examples:
      | email              | count |
      | alice@example.org  | 1     |
      | nobody@example.org | 0     |

  Scenario: An unknown email gets the same answer and no email
    When the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "nobody@example.org"}
      """
    Then the response status is 202
    And 0 emails were sent

  Scenario: An account without password gets no email
    Given the user "alice" exists
    And the user "alice" has no password
    When the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    Then the response status is 202
    And 0 emails were sent

  Scenario: Requests are limited to three per hour and ignored silently beyond
    Given the user "alice" exists
    When the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    And the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    And the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    And the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    Then the response status is 202
    And 3 emails were sent

  Scenario: The emailed token sets a new password
    Given the user "alice" exists
    And the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    When the client confirms the password reset with the emailed token and password "a-brand-new-password"
    Then the response status is 204
    When the client logs in as "alice" with password "a-brand-new-password"
    Then the response status is 200

  Scenario: The old password no longer works
    Given the user "alice" exists
    And the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    And the client confirms the password reset with the emailed token and password "a-brand-new-password"
    When the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 401

  Scenario: A token works only once
    Given the user "alice" exists
    And the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    And the client confirms the password reset with the emailed token and password "a-brand-new-password"
    When the client confirms the password reset with the emailed token and password "yet-another-password"
    Then the response status is 400
    And the response field "$.code" is "INVALID_RESET_TOKEN"

  Scenario: An expired token is rejected
    Given the user "alice" exists
    And the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    And all password reset tokens are expired
    When the client confirms the password reset with the emailed token and password "a-brand-new-password"
    Then the response status is 400
    And the response field "$.code" is "INVALID_RESET_TOKEN"

  Scenario: An unknown token is rejected
    When the client confirms the password reset with the token "not-a-token" and password "a-brand-new-password"
    Then the response status is 400
    And the response field "$.code" is "INVALID_RESET_TOKEN"

  Scenario: A weak password is rejected
    Given the user "alice" exists
    And the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    When the client confirms the password reset with the emailed token and password "short"
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario: A new request invalidates the earlier token
    Given the user "alice" exists
    And the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    And the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    And the client confirms the password reset with the emailed token and password "a-brand-new-password"
    When the client confirms the password reset with the first emailed token and password "yet-another-password"
    Then the response status is 400
    And the response field "$.code" is "INVALID_RESET_TOKEN"

  Scenario: A reset clears the lockout
    Given the user "alice" exists
    And the user "alice" is locked
    And the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    And the client confirms the password reset with the emailed token and password "a-brand-new-password"
    When the client logs in as "alice" with password "a-brand-new-password"
    Then the response status is 200

  Scenario: A reset revokes the personal access tokens
    Given the user "alice" exists
    And the client is logged in as "alice"
    And the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop"}
      """
    And the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    And the client confirms the password reset with the emailed token and password "a-brand-new-password"
    When the client calls GET "/api/v1/me/tokens"
    Then the response field "$[0].revoked" is true

  Scenario: A password reset signs out every session, also the one that follows the link
    Given the user "alice" exists
    And the client logs in as "alice" in the browser session "laptop"
    And the client logs in as "alice" in the browser session "phone"
    And the client uses the browser session "phone"
    And the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    When the client confirms the password reset with the emailed token and password "a-brand-new-password"
    Then the response status is 204
    When the client uses the browser session "laptop"
    And the client calls GET "/api/v1/me"
    Then the response status is 401
    When the client uses the browser session "phone"
    And the client calls GET "/api/v1/me"
    Then the response status is 401

  Scenario: A password reset ends the OAuth authorizations
    Given the user "alice" exists
    And the client "kanop-mcp" obtains tokens for the user "alice" with scope "openid kanop.mcp"
    And the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    When the client confirms the password reset with the emailed token and password "a-brand-new-password"
    Then the response status is 204
    When the client uses the OAuth access token as bearer
    And the client calls the MCP method "tools/list"
    Then the response status is 401
    When the client calls GET "/userinfo"
    Then the response status is 401

  Scenario: The reset endpoints require the CSRF token
    Given the client does not send the CSRF token
    When the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    Then the response status is 403
