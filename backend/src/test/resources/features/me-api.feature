Feature: Current user API

  Scenario: A user changes the names without the password
    Given the user "alice" exists
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/me" with body
      """
      {"email": "Alice@Example.org", "firstName": "Alice", "lastName": "Wonder"}
      """
    Then the response status is 200
    And the response field "$.email" is "alice@example.org"
    And the response field "$.lastName" is "Wonder"

  Scenario: A user asks for an e-mail change with the current password
    Given the user "alice" exists
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/me" with body
      """
      {"email": "Alice.New@Example.org", "firstName": "Alice", "lastName": "Wonder", "currentPassword": "correct-horse-battery"}
      """
    Then the response status is 200
    And the response field "$.email" is "alice@example.org"
    And the response field "$.pendingEmail" is "alice.new@example.org"
    And the response field "$.lastName" is "Wonder"
    And the user "alice" has the pending email "alice.new@example.org"

  Scenario Outline: The e-mail is not changed without the right current password
    Given the user "alice" exists
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/me" with body
      """
      {"email": "alice.new@example.org", "firstName": "Alice", "lastName": "Wonder"<password>}
      """
    Then the response status is 400
    And the response field "$.code" is "INVALID_PASSWORD"
    And the user "alice" has no pending email
    And no email was sent to the address "alice.new@example.org"

    Examples:
      | password                                |
      |                                         |
      | , "currentPassword": ""                 |
      | , "currentPassword": "not-the-password" |

  Scenario: A user cannot take the email of another user
    Given the user "alice" exists
    And the user "bob" exists
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/me" with body
      """
      {"email": "bob@example.org", "firstName": "Alice", "lastName": "Wonder", "currentPassword": "correct-horse-battery"}
      """
    Then the response status is 409
    And the response field "$.code" is "EMAIL_TAKEN"

  Scenario: The e-mail change notice follows the language of the user
    Given the user "alice" exists
    And the user "alice" reads emails in "fr"
    And the client is logged in as "alice"
    And the user "alice" asked to change the e-mail to "alice.new@example.org"
    And the emails sent so far are forgotten
    When the client confirms the e-mail change with the emailed link
    Then the response status is 204
    And the email to the address "alice@example.org" has the subject "[Kanop] L'adresse e-mail de votre compte a été modifiée"

  Scenario: An account without a password cannot change its e-mail itself
    Given the user "carol" exists
    And the user "carol" has no password
    And the client is logged in as "carol"
    When the client calls PUT "/api/v1/me" with body
      """
      {"email": "carol.new@example.org", "firstName": "Carol", "lastName": "Sso", "currentPassword": "anything-at-all"}
      """
    Then the response status is 409
    And the response field "$.code" is "EMAIL_CHANGE_REQUIRES_ADMIN"
    And the user "carol" has the email "carol@example.org"
    When the client calls PUT "/api/v1/me" with body
      """
      {"email": "carol@example.org", "firstName": "Carol", "lastName": "Sso"}
      """
    Then the response status is 200
    And the response field "$.lastName" is "Sso"

  Scenario: A personal access token cannot change the e-mail, even with the current password
    Given the user "alice" exists
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop", "scopes": ["kanop.api"]}
      """
    And the client uses the token of the last response as bearer
    And the client does not send the CSRF token
    And the client calls PUT "/api/v1/me" with body
      """
      {"email": "mallory@example.org", "firstName": "Alice", "lastName": "Wonder", "currentPassword": "correct-horse-battery"}
      """
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"
    And no session was opened for the client
    And the user "alice" has the email "alice@example.org"
    And no email was sent to the address "alice@example.org"
    When the client calls PUT "/api/v1/me" with body
      """
      {"email": "alice@example.org", "firstName": "Alice", "lastName": "Wonder"}
      """
    Then the response status is 200
    And the response field "$.lastName" is "Wonder"

  Scenario: An OAuth access token granted for the API cannot change the e-mail
    Given the user "alice" exists
    And the client "kanop-api-test" obtains tokens for the user "alice" with scope "openid kanop.api"
    And the client uses the OAuth access token as bearer
    And the client does not send the CSRF token
    When the client calls PUT "/api/v1/me" with body
      """
      {"email": "mallory@example.org", "firstName": "Alice", "lastName": "Wonder", "currentPassword": "correct-horse-battery"}
      """
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"
    And no session was opened for the client
    And the user "alice" has the email "alice@example.org"

  Scenario: A user changes the password and logs in with the new one
    Given the user "alice" exists
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/me/password" with body
      """
      {"currentPassword": "correct-horse-battery", "newPassword": "another-long-secret"}
      """
    Then the response status is 204
    When the client logs in as "alice" with password "another-long-secret"
    Then the response status is 200

  Scenario: A password change keeps only the current session and drops the OAuth grants
    Given the user "alice" exists
    And the client "kanop-mcp" obtains tokens for the user "alice" with scope "openid kanop.mcp"
    And the OAuth token response has no refresh token
    And the client logs in as "alice" in the browser session "laptop"
    And the client logs in as "alice" in the browser session "phone"
    And the client uses the browser session "laptop"
    When the client calls PUT "/api/v1/me/password" with body
      """
      {"currentPassword": "correct-horse-battery", "newPassword": "another-long-secret"}
      """
    Then the response status is 204
    When the client calls GET "/api/v1/me"
    Then the response status is 200
    When the client uses the browser session "phone"
    And the client calls GET "/api/v1/me"
    Then the response status is 401
    When the client uses the OAuth access token as bearer
    And the client calls the MCP method "tools/list"
    Then the response status is 401
    When the client calls GET "/userinfo"
    Then the response status is 401

  Scenario: A password change gives the current session a new id that is still signed in and tracked
    Given the user "alice" exists
    And the administrator "root" exists
    And the client logs in as "alice" in the browser session "laptop"
    And the client uses the browser session "laptop"
    When the client calls PUT "/api/v1/me/password" with body
      """
      {"currentPassword": "correct-horse-battery", "newPassword": "another-long-secret"}
      """
    Then the response status is 204
    And the browser session "laptop" has a new id known to the session registry
    When the client calls GET "/api/v1/me"
    Then the response status is 200
    When the administrator "root" sets the user "alice" enabled to false
    And the client calls GET "/api/v1/me"
    Then the response status is 401

  Scenario: A session ended by a password change cannot authorize an OAuth client
    Given the user "alice" exists
    And the client logs in as "alice" in the browser session "laptop"
    And the client logs in as "alice" in the browser session "phone"
    And the client uses the browser session "laptop"
    When the client calls PUT "/api/v1/me/password" with body
      """
      {"currentPassword": "correct-horse-battery", "newPassword": "another-long-secret"}
      """
    Then the response status is 204
    When the client uses the browser session "phone"
    And the client sends the header "Accept" with value "text/html"
    And the client calls GET "/oauth2/authorize?response_type=code&client_id=kanop-mcp&scope=openid&redirect_uri=http://127.0.0.1:6274/oauth/callback&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&code_challenge_method=S256"
    Then the response redirects to a URL ending with "/login"

  Scenario: A password change ends the OAuth access tokens on the REST API
    Given the user "alice" exists
    And the client "kanop-api-test" obtains tokens for the user "alice" with scope "openid kanop.api"
    When the client calls PUT "/api/v1/me/password" with body
      """
      {"currentPassword": "correct-horse-battery", "newPassword": "another-long-secret"}
      """
    Then the response status is 204
    When the client uses the OAuth access token as bearer
    And the client calls GET "/api/v1/me"
    Then the response status is 401

  Scenario: The current password must match
    Given the user "alice" exists
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/me/password" with body
      """
      {"currentPassword": "not-the-password", "newPassword": "another-long-secret"}
      """
    Then the response status is 400
    And the response field "$.code" is "INVALID_PASSWORD"

  Scenario: Wrong current passwords count as failed logins
    Given the user "alice" exists
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/me/password" with body
      """
      {"currentPassword": "not-the-password", "newPassword": "another-long-secret"}
      """
    Then the response status is 400
    And the failed login counter of "alice" is 1
    When the client calls PUT "/api/v1/me" with body
      """
      {"email": "alice.new@example.org", "firstName": "Alice", "lastName": "Wonder", "currentPassword": "not-the-password"}
      """
    Then the response status is 400
    And the failed login counter of "alice" is 2

  Scenario: Wrong current passwords throttle the password checks like failed logins
    Given the user "alice" exists
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/me/password" with body
      """
      {"currentPassword": "not-the-password", "newPassword": "another-long-secret"}
      """
    And the client calls PUT "/api/v1/me/password" with body
      """
      {"currentPassword": "not-the-password", "newPassword": "another-long-secret"}
      """
    And the client calls PUT "/api/v1/me/password" with body
      """
      {"currentPassword": "not-the-password", "newPassword": "another-long-secret"}
      """
    Then the response status is 400
    When the client calls PUT "/api/v1/me/password" with body
      """
      {"currentPassword": "correct-horse-battery", "newPassword": "another-long-secret"}
      """
    Then the response status is 429
    And the response field "$.code" is "RATE_LIMITED"
    And the response header "Retry-After" is not null
    When the client calls PUT "/api/v1/me" with body
      """
      {"email": "alice.new@example.org", "firstName": "Alice", "lastName": "Wonder", "currentPassword": "correct-horse-battery"}
      """
    Then the response status is 429
    And the user "alice" has the email "alice@example.org"
    When the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 429

  Scenario: The new password must satisfy the policy
    Given the user "alice" exists
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/me/password" with body
      """
      {"currentPassword": "correct-horse-battery", "newPassword": "short"}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario: An anonymous client cannot update the profile
    When the client calls PUT "/api/v1/me" with body
      """
      {"email": "a@example.org", "firstName": "A", "lastName": "B"}
      """
    Then the response status is 401

  Scenario: The current user tells whether the account has a password
    Given the user "alice" exists
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/me"
    Then the response status is 200
    And the response field "$.passwordSet" is true
    Given the user "alice" has no password
    When the client calls GET "/api/v1/me"
    Then the response field "$.passwordSet" is false

  Scenario: An account without a password cannot set one through the password change
    Given the user "alice" exists
    And the client is logged in as "alice"
    And the user "alice" has no password
    When the client calls PUT "/api/v1/me/password" with body
      """
      {"currentPassword": "anything-at-all", "newPassword": "another-long-secret"}
      """
    Then the response status is 400
    And the response field "$.code" is "INVALID_PASSWORD"
