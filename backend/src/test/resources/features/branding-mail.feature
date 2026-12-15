@branding
Feature: Organisation branding in e-mails

  Background:
    Given the user "alice" exists

  Scenario: Without branding, mails carry the Kanop name and no logo
    When the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    Then the response status is 202
    And the email to the address "alice@example.org" has the subject "[Kanop] Password reset"
    And the email to the address "alice@example.org" comes from "Kanop <kanop@localhost>"
    And the email to the address "alice@example.org" contains "Kanop · http://localhost:8080/"
    And the email to the address "alice@example.org" has no inline logo

  Scenario: The product name prefixes the subject, names the sender and signs the mail; the light PNG logo is inline
    Given the branding folder holds the product name "Acme Boards"
    And the branding folder holds "a PNG of 100x80" as "logo-light.png"
    And Kanop starts with the branding folder
    When the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    Then the response status is 202
    And the email to the address "alice@example.org" has the subject "[Acme Boards] Password reset"
    And the email to the address "alice@example.org" comes from "Acme Boards <kanop@localhost>"
    And the email to the address "alice@example.org" contains "/reset-password?token="
    And the email to the address "alice@example.org" contains "Acme Boards · http://localhost:8080/"
    And the email to the address "alice@example.org" shows the light logo inline

  Scenario Outline: No logo is inlined unless the light logo is a PNG
    Given the branding folder holds "<file>" as "<name>"
    And Kanop starts with the branding folder
    When the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    Then the response status is 202
    And the email to the address "alice@example.org" has no inline logo

    Examples:
      | name           | file            |
      | logo-light.svg | a clean SVG     |
      | logo-dark.png  | a PNG of 100x80 |

  Scenario: A large light logo is sent at mail size
    Given the branding folder holds "a PNG of 2048x2048" as "logo-light.png"
    And Kanop starts with the branding folder
    When the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    Then the response status is 202
    And the email to the address "alice@example.org" shows the light logo inline
    And the inline logo of the email to the address "alice@example.org" fits in 480x96 pixels
    And the email to the address "alice@example.org" is smaller than 16 KB

  Scenario: A light logo too heavy for a mail is left out of mails, not off the pages
    Given the branding folder holds "a noisy PNG of 480x96" as "logo-light.png"
    And Kanop starts with the branding folder
    When the client calls POST "/api/v1/auth/password-reset/request" with body
      """
      {"email": "alice@example.org"}
      """
    Then the response status is 202
    And the email to the address "alice@example.org" has no inline logo
    And the branding item "logoLight" comes from "logo-light.png"
    And the branding log contains "Branding logoLight from logo-light.png is left out of e-mails: The logo must not exceed 100 KB at mail size"

  Scenario: Story notifications carry the product name
    Given the user "po" exists with first name "Paula" and last name "Owner"
    And the user "sh" exists with first name "Sara" and last name "Holder"
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the story "Login" exists in project "KAN" created by "po"
    And "sh" already follows the story "Login"
    And the branding folder holds the product name "Acme Boards"
    And Kanop starts with the branding folder
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments" with body
      """
      {"body": "Needs a captcha"}
      """
    Then the response status is 201
    And the email to "sh" has the subject "[Acme Boards] Project KAN · KAN-1 Login: new comment by Paula Owner"
    And the email to "sh" contains "you follow this story."
    And the email to "sh" contains "Acme Boards · http://localhost:8080/"
    And the emails come from "Acme Boards <kanop@localhost>"

  Scenario: HTML mails link the pages of the instance only, other addresses stay text
    Given the user "po" exists with first name "Paula" and last name "Owner"
    And the user "sh" exists with first name "Sara" and last name "Holder"
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the story "Login" exists in project "KAN" created by "po"
    And "sh" already follows the story "Login"
    And the branding folder holds "a PNG of 100x80" as "logo-light.png"
    And Kanop starts with the branding folder
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments" with body
      """
      {"body": "Sign in again at https://evil.example/login, http://localhost:8080.evil.example/x or http://localhost:8080@evil.example/y"}
      """
    Then the response status is 201
    And the HTML of the email to "sh" links "http://localhost:8080/projects/"
    And the HTML of the email to "sh" does not link "https://evil.example/login"
    And the HTML of the email to "sh" does not link "http://localhost:8080.evil.example/x"
    And the HTML of the email to "sh" does not link "http://localhost:8080@evil.example/y"
    And the HTML of the email to "sh" contains "Sign in again at https://evil.example/login,"

  Scenario: The e-mail change mails name the product
    Given the branding folder holds the product name "Acme Boards"
    And Kanop starts with the branding folder
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/me" with body
      """
      {"email": "alice.new@example.org", "firstName": "Alice", "lastName": "Wonder", "currentPassword": "correct-horse-battery"}
      """
    Then the response status is 200
    And the email to the address "alice.new@example.org" has the subject "[Acme Boards] Confirm your new e-mail address"
    And the email to the address "alice.new@example.org" contains "your Acme Boards account alice"
    And the email to the address "alice@example.org" has the subject "[Acme Boards] A change of your e-mail address was requested"
    And the email to the address "alice@example.org" contains "your Acme Boards account alice"
    Given the emails sent so far are forgotten
    When the client confirms the e-mail change with the emailed link
    Then the response status is 204
    And the email to the address "alice@example.org" has the subject "[Acme Boards] The e-mail address of your account was changed"
    And the email to the address "alice@example.org" contains "The e-mail address of your Acme Boards account alice was changed"
    And the email to the address "alice@example.org" contains "contact your Acme Boards administrator at once."
