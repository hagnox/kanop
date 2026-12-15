Feature: E-mail change verified through the new address

  Background:
    Given the user "alice" exists
    And the client is logged in as "alice"

  Scenario: A new e-mail address applies only after its link is followed, and the old one is told
    When the client calls PUT "/api/v1/me" with body
      """
      {"email": "Alice.New@Example.org", "firstName": "Alice", "lastName": "Wonder", "currentPassword": "correct-horse-battery"}
      """
    Then the response status is 200
    And the response field "$.email" is "alice@example.org"
    And the response field "$.pendingEmail" is "alice.new@example.org"
    And the response field "$.lastName" is "Wonder"
    And the user "alice" has the email "alice@example.org"
    And the email to the address "alice.new@example.org" has the subject "[Kanop] Confirm your new e-mail address"
    And the email to the address "alice.new@example.org" contains "http://localhost:8080/confirm-email?token="
    And the email to the address "alice@example.org" has the subject "[Kanop] A change of your e-mail address was requested"
    And the email to the address "alice@example.org" contains "alice.new@example.org"
    When the client logs in as "alice@example.org" with password "correct-horse-battery"
    Then the response status is 200
    Given the emails sent so far are forgotten
    And the client drops its credentials
    When the client confirms the e-mail change with the emailed link
    Then the response status is 204
    And the user "alice" has the email "alice.new@example.org"
    And the user "alice" has no pending email
    And the email to the address "alice@example.org" has the subject "[Kanop] The e-mail address of your account was changed"
    And no email was sent to the address "alice.new@example.org"
    When the client logs in as "alice.new@example.org" with password "correct-horse-battery"
    Then the response status is 200
    When the client calls GET "/api/v1/me"
    Then the response field "$.email" is "alice.new@example.org"
    And the response field "$.pendingEmail" is null

  Scenario: A change link works once
    Given the user "alice" asked to change the e-mail to "alice.new@example.org"
    When the client confirms the e-mail change with the emailed link
    Then the response status is 204
    When the client confirms the e-mail change with the emailed link
    Then the response status is 400
    And the response field "$.code" is "INVALID_VERIFICATION_TOKEN"

  Scenario: An expired change link changes nothing
    Given the user "alice" asked to change the e-mail to "alice.new@example.org"
    And all e-mail change links are expired
    When the client confirms the e-mail change with the emailed link
    Then the response status is 400
    And the response field "$.code" is "INVALID_VERIFICATION_TOKEN"
    And the user "alice" has the email "alice@example.org"
    And the user "alice" has the pending email "alice.new@example.org"

  Scenario: A change link does not confirm a registration
    Given the user "alice" asked to change the e-mail to "alice.new@example.org"
    When the client posts the e-mail change link to the registration confirmation
    Then the response status is 400
    And the response field "$.code" is "INVALID_VERIFICATION_TOKEN"
    And the user "alice" has the email "alice@example.org"
    When the client confirms the e-mail change with the emailed link
    Then the response status is 204

  Scenario: A second change replaces the pending one
    Given the user "alice" asked to change the e-mail to "first@example.org"
    When the client calls PUT "/api/v1/me" with body
      """
      {"email": "second@example.org", "firstName": "Alice", "lastName": "Wonder", "currentPassword": "correct-horse-battery"}
      """
    Then the response status is 200
    And the response field "$.pendingEmail" is "second@example.org"
    When the client confirms the e-mail change with the first emailed link
    Then the response status is 400
    And the user "alice" has the pending email "second@example.org"
    When the client confirms the e-mail change with the emailed link
    Then the response status is 204
    And the user "alice" has the email "second@example.org"

  Scenario: Saving the names keeps the pending change
    Given the user "alice" asked to change the e-mail to "alice.new@example.org"
    When the client calls PUT "/api/v1/me" with body
      """
      {"email": "alice@example.org", "firstName": "Alice", "lastName": "Renamed"}
      """
    Then the response status is 200
    And the response field "$.lastName" is "Renamed"
    And the response field "$.pendingEmail" is "alice.new@example.org"

  Scenario: The user cancels the pending change
    Given the user "alice" asked to change the e-mail to "alice.new@example.org"
    When the client calls DELETE "/api/v1/me/email-change"
    Then the response status is 204
    And the user "alice" has no pending email
    When the client confirms the e-mail change with the emailed link
    Then the response status is 400
    And the user "alice" has the email "alice@example.org"

  Scenario: The user asks for the link again, up to three links an hour
    Given the user "alice" asked to change the e-mail to "alice.new@example.org"
    When the client calls POST "/api/v1/me/email-change/resend"
    Then the response status is 202
    When the client calls POST "/api/v1/me/email-change/resend"
    Then the response status is 202
    And 3 emails were sent to the address "alice.new@example.org"
    When the client calls POST "/api/v1/me/email-change/resend"
    Then the response status is 429
    And the response field "$.code" is "RATE_LIMITED"
    When the client confirms the e-mail change with the emailed link
    Then the response status is 204
    And the user "alice" has the email "alice.new@example.org"

  Scenario: Nothing to resend or cancel without a pending change
    When the client calls POST "/api/v1/me/email-change/resend"
    Then the response status is 404
    When the client calls DELETE "/api/v1/me/email-change"
    Then the response status is 204

  Scenario: An address taken in the meantime is refused at confirmation
    Given the user "bob" exists
    And the administrator "root" exists
    And the user "alice" asked to change the e-mail to "shared@example.org"
    And the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/users/{user:bob}" with body
      """
      {"username": "bob", "email": "shared@example.org", "firstName": "Bob", "lastName": "Durand"}
      """
    Then the response status is 200
    When the client confirms the e-mail change with the emailed link
    Then the response status is 409
    And the response field "$.code" is "EMAIL_TAKEN"
    And the user "alice" has the email "alice@example.org"

  Scenario: An administrator's change applies at once and drops the pending one
    Given the administrator "root" exists
    And the user "alice" asked to change the e-mail to "alice.new@example.org"
    And the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/users/{user:alice}" with body
      """
      {"username": "alice", "email": "alice.admin@example.org", "firstName": "Alice", "lastName": "Wonder"}
      """
    Then the response status is 200
    And the user "alice" has the email "alice.admin@example.org"
    And the user "alice" has no pending email
    When the client confirms the e-mail change with the emailed link
    Then the response status is 400
    And the user "alice" has the email "alice.admin@example.org"

  Scenario: The link of a disabled account changes nothing
    Given the user "alice" asked to change the e-mail to "alice.new@example.org"
    And the user "alice" is disabled
    When the client confirms the e-mail change with the emailed link
    Then the response status is 400
    And the response field "$.code" is "INVALID_VERIFICATION_TOKEN"
    And the user "alice" has the email "alice@example.org"

  Scenario: The mails of an e-mail change follow the language of the user
    Given the user "alice" reads emails in "fr"
    When the client calls PUT "/api/v1/me" with body
      """
      {"email": "alice.new@example.org", "firstName": "Alice", "lastName": "Wonder", "currentPassword": "correct-horse-battery"}
      """
    Then the response status is 200
    And the email to the address "alice.new@example.org" has the subject "[Kanop] Confirmez votre nouvelle adresse e-mail"
    And the email to the address "alice@example.org" has the subject "[Kanop] Un changement de votre adresse e-mail a été demandé"

  Scenario: A personal access token can neither resend nor cancel the change
    Given the user "alice" asked to change the e-mail to "alice.new@example.org"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop", "scopes": ["kanop.api"]}
      """
    And the client uses the token of the last response as bearer
    And the client does not send the CSRF token
    And the client calls POST "/api/v1/me/email-change/resend"
    Then the response status is 403
    When the client calls DELETE "/api/v1/me/email-change"
    Then the response status is 403
    And the user "alice" has the pending email "alice.new@example.org"
