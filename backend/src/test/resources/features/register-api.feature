Feature: Registration API

  Scenario: A visitor registers an account that stays pending until the e-mail link is followed
    When the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "Newbie", "email": "Newbie@Example.org", "password": "a-long-enough-secret", "firstName": "New", "lastName": "Bie"}
      """
    Then the response status is 202
    And the response body is empty
    And the user "newbie" has the email "newbie@example.org"
    And the email to the address "newbie@example.org" has the subject "[Kanop] Confirm your e-mail address"
    And the email to the address "newbie@example.org" contains "http://localhost:8080/verify-email?token="
    When the client logs in as "newbie" with password "a-long-enough-secret"
    Then the response status is 401
    And the response field "$.code" is "BAD_CREDENTIALS"
    When the client confirms the e-mail address with the emailed link
    Then the response status is 204
    When the client logs in as "newbie" with password "a-long-enough-secret"
    Then the response status is 200
    When the client calls GET "/api/v1/me"
    Then the response field "$.admin" is false

  Scenario: Signing in to a pending account answers exactly like a wrong password
    Given the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "newbie", "email": "newbie@example.org", "password": "a-long-enough-secret", "firstName": "New", "lastName": "Bie"}
      """
    And password hashing is counted
    When the client logs in as "newbie" with password "a-long-enough-secret"
    Then the response status is 401
    And the response field "$.code" is "BAD_CREDENTIALS"
    And the server computed 1 password hash
    And the failed login counter of "newbie" is 1

  Scenario: The account and its verification mail take the language chosen on the registration page
    When the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "newbie", "email": "newbie@example.org", "password": "a-long-enough-secret", "firstName": "New", "lastName": "Bie", "language": "fr"}
      """
    Then the response status is 202
    And the email to the address "newbie@example.org" has the subject "[Kanop] Confirmez votre adresse e-mail"

  Scenario: A verification link works once
    Given the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "newbie", "email": "newbie@example.org", "password": "a-long-enough-secret", "firstName": "New", "lastName": "Bie"}
      """
    And the client confirms the e-mail address with the emailed link
    When the client confirms the e-mail address with the emailed link
    Then the response status is 400
    And the response field "$.code" is "INVALID_VERIFICATION_TOKEN"

  Scenario: An expired or unknown verification link activates nothing
    Given the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "newbie", "email": "newbie@example.org", "password": "a-long-enough-secret", "firstName": "New", "lastName": "Bie"}
      """
    And all e-mail verification links are expired
    When the client confirms the e-mail address with the emailed link
    Then the response status is 400
    And the response field "$.code" is "INVALID_VERIFICATION_TOKEN"
    When the client confirms the e-mail address with the token "not-a-real-token"
    Then the response status is 400
    When the client logs in as "newbie" with password "a-long-enough-secret"
    Then the response status is 401

  Scenario: A password reset link also confirms a pending address
    Given the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "newbie", "email": "newbie@example.org", "password": "a-long-enough-secret", "firstName": "New", "lastName": "Bie"}
      """
    And the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "newbie@example.org"}
      """
    When the client confirms the password reset with the emailed token and password "another-long-secret"
    Then the response status is 204
    When the client logs in as "newbie" with password "another-long-secret"
    Then the response status is 200

  Scenario Outline: Asking for a new link answers the same for every address, and only a pending account gets one
    Given the user "alice" exists
    And the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "newbie", "email": "newbie@example.org", "password": "a-long-enough-secret", "firstName": "New", "lastName": "Bie"}
      """
    When the client calls POST "/api/v1/auth/registration/resend" with body
      """
      {"email": "<email>"}
      """
    Then the response status is 202
    And the response body is empty
    And <mails> emails were sent

    Examples:
      | email              | mails |
      | NewBie@example.org | 2     |
      | alice@example.org  | 1     |
      | nobody@example.org | 1     |

  Scenario: A new link works, and following one ends the others
    Given the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "newbie", "email": "newbie@example.org", "password": "a-long-enough-secret", "firstName": "New", "lastName": "Bie"}
      """
    And the client calls POST "/api/v1/auth/registration/resend" with body
      """
      {"email": "newbie@example.org"}
      """
    When the client confirms the e-mail address with the emailed link
    Then the response status is 204
    When the client confirms the e-mail address with the first emailed link
    Then the response status is 400

  Scenario: Verification links are limited to three per hour and refused silently beyond
    Given the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "newbie", "email": "newbie@example.org", "password": "a-long-enough-secret", "firstName": "New", "lastName": "Bie"}
      """
    When the client asks 3 times for a new verification link for "newbie@example.org"
    Then the response status is 202
    And 3 emails were sent

  Scenario: A registration that loses the race for its e-mail answers like a success
    Given the e-mail "race@example.org" is taken by another registration while the next one is checked
    When the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "loser", "email": "race@example.org", "password": "a-long-enough-secret", "firstName": "Lo", "lastName": "Ser"}
      """
    Then the response status is 202
    And the response body is empty
    And no user "loser" exists
    And the email to the address "race@example.org" has the subject "[Kanop] Someone tried to create an account with your e-mail address"

  Scenario: An account created by an administrator is not pending
    Given the administrator "root" exists
    And the client is logged in as "root"
    And the client calls POST "/api/v1/admin/users" with body
      """
      {"username": "tester", "email": "tester@example.org", "firstName": "Tess", "lastName": "Ter", "password": "a-long-enough-secret"}
      """
    When the client logs in as "tester" with password "a-long-enough-secret"
    Then the response status is 200
    And no email was sent to the address "tester@example.org"

  Scenario: A duplicate username is rejected
    Given the user "alice" exists
    When the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "ALICE", "email": "other@example.org", "password": "a-long-enough-secret", "firstName": "A", "lastName": "B"}
      """
    Then the response status is 409
    And the response field "$.code" is "USERNAME_TAKEN"

  Scenario: A taken e-mail gets the answer of a new one, and its owner is told by e-mail
    Given the user "alice" exists
    And password hashing is counted
    When the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "other", "email": "Alice@Example.org", "password": "a-long-enough-secret", "firstName": "A", "lastName": "B"}
      """
    Then the response status is 202
    And the response body is empty
    And the server computed 1 password hash
    And the email to the address "alice@example.org" has the subject "[Kanop] Someone tried to create an account with your e-mail address"
    And the email to the address "alice@example.org" contains "alice"
    And the email to the address "alice@example.org" contains "http://localhost:8080/forgot-password"
    When the client logs in as "other" with password "a-long-enough-secret"
    Then the response status is 401
    When the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 200

  Scenario: A new e-mail costs the same password hash as a taken one
    Given password hashing is counted
    When the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "newbie", "email": "newbie@example.org", "password": "a-long-enough-secret", "firstName": "New", "lastName": "Bie"}
      """
    Then the response status is 202
    And the server computed 1 password hash

  Scenario: The notice of a taken e-mail follows the language of its owner
    Given the user "alice" exists
    And the user "alice" reads emails in "fr"
    When the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "other", "email": "alice@example.org", "password": "a-long-enough-secret", "firstName": "A", "lastName": "B"}
      """
    Then the response status is 202
    And the email to the address "alice@example.org" has the subject "[Kanop] Quelqu'un a tenté de créer un compte avec votre adresse e-mail"

  Scenario: A taken username is still refused, since usernames are shown to other users
    Given the user "alice" exists
    When the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "alice", "email": "alice@example.org", "password": "a-long-enough-secret", "firstName": "A", "lastName": "B"}
      """
    Then the response status is 409
    And the response field "$.code" is "USERNAME_TAKEN"
    And no email was sent to the address "alice@example.org"

  Scenario: A weak password is rejected
    When the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "newbie", "email": "newbie@example.org", "password": "short", "firstName": "New", "lastName": "Bie"}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"
    And the response field "$.fields.password" is "between 12 and 128 characters"

  Scenario: An invalid username is rejected
    When the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "bad name!", "email": "newbie@example.org", "password": "a-long-enough-secret", "firstName": "New", "lastName": "Bie"}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario: The V33 migration keeps existing accounts active and their reset links working
    Given a separate database migrated to version 32
    And the separate database contains
      """
      insert into app_user (id, created_at, updated_at, username, email, first_name, last_name, language)
        values (1, current_timestamp, current_timestamp, 'old', 'old@x.test', 'O', 'Ld', 'en');
      insert into password_reset_token (user_id, token_hash, expires_at, created_at)
        values (1, 'hash', current_timestamp, current_timestamp)
      """
    When the separate database is migrated to the latest version
    Then the separate database query "select username, registration_pending from app_user" returns "old|false"
    And the separate database query "select token_hash, purpose from account_token" returns "hash|PASSWORD_RESET"

  Scenario: Without a mail server a new account waits for an administrator instead of a link
    Given no mail server is configured
    And the administrator "root" exists
    When the client calls GET "/api/v1/auth/config"
    Then the response field "$.registrationEnabled" is true
    And the response field "$.registrationNeedsApproval" is true
    When the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "newbie", "email": "newbie@example.org", "password": "a-long-enough-secret", "firstName": "New", "lastName": "Bie"}
      """
    Then the response status is 202
    And no email was sent to the address "newbie@example.org"
    When the client calls POST "/api/v1/auth/registration/resend" with body
      """
      {"email": "newbie@example.org"}
      """
    Then the response status is 202
    And no email was sent to the address "newbie@example.org"
    And the user "newbie" has no e-mail verification link
    When the client logs in as "newbie" with password "a-long-enough-secret"
    Then the response status is 401
    Given the client is logged in as "root"
    When the client calls POST "/api/v1/admin/users/{user:newbie}/activation"
    Then the response status is 200
    And the response field "$.registrationPending" is false
    When the client logs in as "newbie" with password "a-long-enough-secret"
    Then the response status is 200

  Scenario: Without a mail server a taken e-mail still gets the answer of a new one
    Given no mail server is configured
    And the user "alice" exists
    When the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "other", "email": "alice@example.org", "password": "a-long-enough-secret", "firstName": "A", "lastName": "B"}
      """
    Then the response status is 202
    And the response body is empty
    When the client logs in as "other" with password "a-long-enough-secret"
    Then the response status is 401

  Scenario: With a mail server registration needs no approval
    When the client calls GET "/api/v1/auth/config"
    Then the response field "$.registrationNeedsApproval" is false
