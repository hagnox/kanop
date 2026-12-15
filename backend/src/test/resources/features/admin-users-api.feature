@admin-users
Feature: User administration API

  Background:
    Given the user "alice" exists with first name "Alice" and last name "Martin"
    And the user "bob" exists with first name "Bob" and last name "Durand"
    And the administrator "root" exists

  Scenario: An anonymous caller is rejected
    When the client calls GET "/api/v1/admin/users"
    Then the response status is 401
    And the response field "$.code" is "UNAUTHENTICATED"

  Scenario Outline: A regular user cannot administer users
    Given the client is logged in as "alice"
    When the client calls <method> "<path>" with body
      """
      <body>
      """
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"

    Examples:
      | method | path                                     | body                                                                                     |
      | GET    | /api/v1/admin/users                      | {}                                                                                       |
      | GET    | /api/v1/admin/users/{user:bob}           | {}                                                                                       |
      | POST   | /api/v1/admin/users                      | {"username": "eve", "email": "eve@example.org", "firstName": "Eve", "lastName": "Evil"}  |
      | PUT    | /api/v1/admin/users/{user:bob}           | {"username": "bob", "email": "bob@example.org", "firstName": "B", "lastName": "D"}       |
      | PUT    | /api/v1/admin/users/{user:bob}/enabled   | {"enabled": false}                                                                       |
      | PUT    | /api/v1/admin/users/{user:bob}/password  | {"password": "a-long-enough-secret"}                                                     |
      | PUT    | /api/v1/admin/users/{user:alice}/admin   | {"admin": true}                                                                          |

  Scenario: An administrator creates an account while self-registration is disabled
    Given self-registration is disabled
    And the client calls POST "/api/v1/auth/register" with body
      """
      {"username": "self", "email": "self@example.org", "password": "a-long-enough-secret", "firstName": "S", "lastName": "F"}
      """
    And the response status is 403
    And the response field "$.code" is "REGISTRATION_DISABLED"
    And the client is logged in as "root"
    When the client calls POST "/api/v1/admin/users" with body
      """
      {"username": "Tester", "email": "Tester@Example.org", "firstName": " Tess ", "lastName": " Ter ", "password": "a-long-enough-secret"}
      """
    Then the response status is 201
    And the response field "$.id" is not null
    And the response field "$.username" is "tester"
    And the response field "$.email" is "tester@example.org"
    And the response field "$.firstName" is "Tess"
    And the response field "$.lastName" is "Ter"
    And the response field "$.admin" is false
    And the response field "$.enabled" is true
    And the response field "$.passwordSet" is true
    And the response field "$.lastLoginAt" is null
    And the response field "$.password" is absent
    When the client logs in as "tester" with password "a-long-enough-secret"
    Then the response status is 200

  Scenario: An account created without password cannot log in until a password is set
    Given the client is logged in as "root"
    When the client calls POST "/api/v1/admin/users" with body
      """
      {"username": "nopass", "email": "nopass@example.org", "firstName": "No", "lastName": "Pass"}
      """
    Then the response status is 201
    And the response field "$.passwordSet" is false
    When the client logs in as "nopass" with password "a-long-enough-secret"
    Then the response status is 401
    And the response field "$.code" is "BAD_CREDENTIALS"
    Given the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/users/{user:nopass}/password" with body
      """
      {"password": "a-long-enough-secret"}
      """
    Then the response status is 204
    When the client calls GET "/api/v1/admin/users/{user:nopass}"
    Then the response field "$.passwordSet" is true
    When the client logs in as "nopass" with password "a-long-enough-secret"
    Then the response status is 200

  Scenario: The administrator flag cannot be set at creation
    Given the client is logged in as "root"
    When the client calls POST "/api/v1/admin/users" with body
      """
      {"username": "sneaky", "email": "sneaky@example.org", "firstName": "S", "lastName": "N", "admin": true}
      """
    Then the response status is 201
    And the response field "$.admin" is false

  Scenario Outline: Duplicates are rejected on creation
    Given the client is logged in as "root"
    When the client calls POST "/api/v1/admin/users" with body
      """
      {"username": "<username>", "email": "<email>", "firstName": "A", "lastName": "B"}
      """
    Then the response status is 409
    And the response field "$.code" is "<code>"

    Examples:
      | username | email             | code           |
      | ALICE    | other@example.org | USERNAME_TAKEN |
      | other    | Alice@Example.org | EMAIL_TAKEN    |

  Scenario Outline: Invalid creation requests are rejected with the registration rules
    Given the client is logged in as "root"
    When the client calls POST "/api/v1/admin/users" with body
      """
      <body>
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"
    And the response field "$.fields.<field>" is not null

    Examples:
      | body                                                                                                   | field     |
      | {"username": "bad name!", "email": "x@example.org", "firstName": "A", "lastName": "B"}                 | username  |
      | {"username": "ab", "email": "x@example.org", "firstName": "A", "lastName": "B"}                        | username  |
      | {"username": "newbie", "email": "not-an-email", "firstName": "A", "lastName": "B"}                     | email     |
      | {"username": "newbie", "email": "x@example.org", "firstName": "", "lastName": "B"}                     | firstName |
      | {"username": "newbie", "email": "x@example.org", "firstName": "A", "lastName": "B", "password": "short"} | password  |

  Scenario: Users are listed sorted by username, filtered by text and state, and paged
    Given the user "carol" exists with first name "Carol" and last name "Martinez"
    And the user "carol" is disabled
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/users"
    Then the response status is 200
    And the response field "$.total" is the number 4
    And the response field "$.items[0].username" is "alice"
    And the response field "$.items[1].username" is "bob"
    And the response field "$.items[2].username" is "carol"
    And the response field "$.items[2].enabled" is false
    And the response field "$.items[3].username" is "root"
    And the response field "$.items[3].admin" is true
    When the client calls GET "/api/v1/admin/users?query=MART"
    Then the response field "$.total" is the number 2
    When the client calls GET "/api/v1/admin/users?query=mart&state=ENABLED"
    Then the response field "$.total" is the number 1
    And the response field "$.items[0].username" is "alice"
    When the client calls GET "/api/v1/admin/users?state=DISABLED"
    Then the response field "$.total" is the number 1
    And the response field "$.items[0].username" is "carol"
    When the client calls GET "/api/v1/admin/users?query=bob@example"
    Then the response field "$.total" is the number 1
    When the client calls GET "/api/v1/admin/users?size=2&page=1"
    Then the response field "$.total" is the number 4
    And the response field "$.items" has 2 items
    And the response field "$.items[0].username" is "carol"

  Scenario: Wildcards in the query match literally
    Given the user "a_b" exists
    And the user "axb" exists
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/users?query=a_b"
    Then the response field "$.total" is the number 1
    And the response field "$.items[0].username" is "a_b"
    When the client calls GET "/api/v1/admin/users?query=%%"
    Then the response field "$.total" is the number 0

  Scenario Outline: Invalid list parameters are rejected
    Given the client is logged in as "root"
    When the client calls GET "/api/v1/admin/users?<params>"
    Then the response status is 400

    Examples:
      | params        |
      | query=a       |
      | size=101      |
      | page=-1       |
      | state=UNKNOWN |

  Scenario: An administrator updates an account and uniqueness is checked
    Given the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/users/{user:alice}" with body
      """
      {"username": "Alice.M", "email": "Alice.M@Example.org", "firstName": "Alicia", "lastName": "Martin"}
      """
    Then the response status is 200
    And the response field "$.username" is "alice.m"
    And the response field "$.email" is "alice.m@example.org"
    And the response field "$.firstName" is "Alicia"
    When the client calls PUT "/api/v1/admin/users/{user:bob}" with body
      """
      {"username": "alice.m", "email": "bob@example.org", "firstName": "Bob", "lastName": "Durand"}
      """
    Then the response status is 409
    And the response field "$.code" is "USERNAME_TAKEN"
    When the client calls PUT "/api/v1/admin/users/{user:bob}" with body
      """
      {"username": "bob", "email": "alice.m@example.org", "firstName": "Bob", "lastName": "Durand"}
      """
    Then the response status is 409
    And the response field "$.code" is "EMAIL_TAKEN"
    When the client calls PUT "/api/v1/admin/users/{user:bob}" with body
      """
      {"username": "bob", "email": "bob@example.org", "firstName": "Robert", "lastName": "Durand"}
      """
    Then the response status is 200
    And the response field "$.firstName" is "Robert"

  Scenario: Unknown users are not found
    Given the client is logged in as "root"
    When the client calls GET "/api/v1/admin/users/999999"
    Then the response status is 404
    And the response field "$.code" is "USER_NOT_FOUND"
    When the client calls PUT "/api/v1/admin/users/999999/enabled" with body
      """
      {"enabled": false}
      """
    Then the response status is 404

  Scenario: A disabled user can no longer log in, and can again once enabled
    Given the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/users/{user:alice}/enabled" with body
      """
      {"enabled": false}
      """
    Then the response status is 200
    And the response field "$.enabled" is false
    When the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 401
    And the response field "$.code" is "ACCOUNT_DISABLED"
    Given the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/users/{user:alice}/enabled" with body
      """
      {"enabled": true}
      """
    Then the response field "$.enabled" is true
    When the client logs in as "alice" with password "correct-horse-battery"
    Then the response status is 200

  Scenario: Disabling a user ends their open browser session
    Given the client logs in as "alice" with password "correct-horse-battery"
    And the client calls GET "/api/v1/me"
    And the response status is 200
    When the administrator "root" sets the user "alice" enabled to false
    And the client calls GET "/api/v1/me"
    Then the response status is 401
    And the response field "$.code" is "UNAUTHENTICATED"

  Scenario: Disabling a user revokes their personal access tokens for good
    Given the client is logged in as "alice"
    And the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop", "scopes": ["kanop.api"]}
      """
    And the client uses the token of the last response as bearer
    And the client calls GET "/api/v1/me"
    And the response status is 200
    When the administrator "root" sets the user "alice" enabled to false
    And the client calls GET "/api/v1/me"
    Then the response status is 401
    When the administrator "root" sets the user "alice" enabled to true
    And the client calls GET "/api/v1/me"
    Then the response status is 401
    Given the client no longer sends a bearer token
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/me/tokens"
    Then the response field "$[0].revoked" is true

  Scenario: A disabled user's OAuth bearer token is refused
    Given the client has a bearer token for the user "alice"
    And the client calls GET "/api/v1/me"
    And the response status is 200
    When the administrator "root" sets the user "alice" enabled to false
    And the client calls GET "/api/v1/me"
    Then the response status is 401

  Scenario: Disabling a user ends their OAuth authorizations for good
    Given the client "kanop-mcp" obtains tokens for the user "alice" with scope "openid kanop.mcp"
    And the client uses the OAuth access token as bearer
    And the client calls the MCP method "tools/list"
    And the response status is 200
    When the administrator "root" sets the user "alice" enabled to false
    And the administrator "root" sets the user "alice" enabled to true
    And the client uses the OAuth access token as bearer
    And the client calls the MCP method "tools/list"
    Then the response status is 401
    Given the client "kanop-mcp" obtains tokens for the user "alice" with scope "openid kanop.mcp"
    When the client uses the OAuth access token as bearer
    And the client calls the MCP method "tools/list"
    Then the response status is 200

  Scenario Outline: An administrator cannot disable their own account or another administrator
    Given the administrator "admin2" exists
    And the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/users/{user:<target>}/enabled" with body
      """
      {"enabled": false}
      """
    Then the response status is 409
    And the response field "$.code" is "<code>"

    Examples:
      | target | code                 |
      | root   | CANNOT_DISABLE_SELF  |
      | admin2 | CANNOT_DISABLE_ADMIN |

  Scenario: Granting the administrator right ends the user's session, and the next login carries it
    Given the client logs in as "alice" with password "correct-horse-battery"
    And the client calls GET "/api/v1/admin/users"
    And the response status is 403
    When the administrator "root" sets the administrator right of "alice" to true
    And the client calls GET "/api/v1/me"
    Then the response status is 401
    When the client logs in as "alice" with password "correct-horse-battery"
    And the client calls GET "/api/v1/me"
    Then the response field "$.admin" is true
    When the client calls GET "/api/v1/admin/users"
    Then the response status is 200

  Scenario: An administrator grants and revokes the right, and the answer shows it
    Given the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/users/{user:alice}/admin" with body
      """
      {"admin": true}
      """
    Then the response status is 200
    And the response field "$.admin" is true
    When the client calls PUT "/api/v1/admin/users/{user:alice}/admin" with body
      """
      {"admin": true}
      """
    Then the response status is 200
    And the response field "$.admin" is true
    When the client calls PUT "/api/v1/admin/users/{user:alice}/admin" with body
      """
      {"admin": false}
      """
    Then the response status is 200
    And the response field "$.admin" is false
    When the client calls GET "/api/v1/admin/users/{user:alice}"
    Then the response field "$.admin" is false
    When the client calls PUT "/api/v1/admin/users/{user:bob}/admin" with body
      """
      {"admin": false}
      """
    Then the response status is 200
    And the response field "$.admin" is false

  Scenario: Revoking the right ends the browser sessions, and the tokens lose it at once
    Given the administrator "admin2" exists
    And the client logs in as "admin2" in the browser session "desk"
    And the client is logged in as "admin2"
    And the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop", "scopes": ["kanop.api"]}
      """
    And the client uses the token of the last response as bearer
    And the client calls GET "/api/v1/admin/users"
    And the response status is 200
    When the administrator "root" sets the administrator right of "admin2" to false
    And the client calls GET "/api/v1/admin/users"
    Then the response status is 403
    When the client calls GET "/api/v1/me"
    Then the response status is 200
    And the response field "$.admin" is false
    When the client uses the browser session "desk"
    And the client calls GET "/api/v1/me"
    Then the response status is 401

  Scenario: A revoked administrator's OAuth token loses the right at once
    Given the administrator "admin2" exists
    And the client has a bearer token for the user "admin2"
    And the client calls GET "/api/v1/admin/users"
    And the response status is 200
    When the administrator "root" sets the administrator right of "admin2" to false
    And the client calls GET "/api/v1/admin/users"
    Then the response status is 403

  Scenario: An administrator revokes their own right while another administrator remains
    Given the administrator "admin2" exists
    And the client logs in as "root" with password "correct-horse-battery"
    When the client calls PUT "/api/v1/admin/users/{user:root}/admin" with body
      """
      {"admin": false}
      """
    Then the response status is 200
    And the response field "$.admin" is false
    When the client calls GET "/api/v1/me"
    Then the response status is 401
    When the client logs in as "root" with password "correct-horse-battery"
    And the client calls GET "/api/v1/admin/users"
    Then the response status is 403

  Scenario: The last enabled administrator cannot lose the right
    Given the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/users/{user:root}/admin" with body
      """
      {"admin": false}
      """
    Then the response status is 409
    And the response field "$.code" is "LAST_ADMINISTRATOR"
    When the client calls GET "/api/v1/admin/users/{user:root}"
    Then the response field "$.admin" is true

  Scenario: A disabled administrator does not count as one left
    Given the administrator "retired" exists
    And the user "retired" is disabled
    And the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/users/{user:root}/admin" with body
      """
      {"admin": false}
      """
    Then the response status is 409
    And the response field "$.code" is "LAST_ADMINISTRATOR"
    When the client calls PUT "/api/v1/admin/users/{user:retired}/admin" with body
      """
      {"admin": false}
      """
    Then the response status is 200
    And the response field "$.admin" is false

  Scenario: Only an account that can sign in gets the right
    Given the visitor "newbie" registered with the password "a-long-enough-secret"
    And the user "bob" is disabled
    And the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/users/{user:newbie}/admin" with body
      """
      {"admin": true}
      """
    Then the response status is 409
    And the response field "$.code" is "ACCOUNT_NOT_ACTIVE"
    When the client calls PUT "/api/v1/admin/users/{user:bob}/admin" with body
      """
      {"admin": true}
      """
    Then the response status is 409
    And the response field "$.code" is "ACCOUNT_NOT_ACTIVE"
    When the client calls GET "/api/v1/admin/users/{user:newbie}"
    Then the response field "$.admin" is false

  Scenario: A pending administrator does not count as one left
    Given the visitor "chief" registered with the password "a-long-enough-secret"
    And the user "chief" is made an administrator in the database
    And the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/users/{user:root}/admin" with body
      """
      {"admin": false}
      """
    Then the response status is 409
    And the response field "$.code" is "LAST_ADMINISTRATOR"

  Scenario: The list marks the last active administrator
    Given the client is logged in as "root"
    When the client calls GET "/api/v1/admin/users/{user:root}"
    Then the response field "$.lastAdministrator" is true
    When the client calls GET "/api/v1/admin/users/{user:alice}"
    Then the response field "$.lastAdministrator" is false
    When the client calls PUT "/api/v1/admin/users/{user:alice}/admin" with body
      """
      {"admin": true}
      """
    Then the response field "$.lastAdministrator" is false
    When the client calls GET "/api/v1/admin/users?query=root"
    Then the response field "$.items[0].lastAdministrator" is false

  Scenario: The other administrators are told by mail of a grant, in their language
    Given the administrator "admin2" exists
    And the administrator "admin3" exists
    And the user "admin2" reads emails in "fr"
    When the administrator "root" sets the administrator right of "alice" to true
    Then 1 emails were sent to the address "admin3@example.org"
    And the email to the address "admin3@example.org" has the subject "[Kanop] A user was made administrator"
    And the email to the address "admin3@example.org" contains "root gave the administrator right of Kanop to alice on 20"
    And the email to the address "admin3@example.org" contains "http://localhost:8080/settings/admin/users"
    And the email to the address "admin2@example.org" has the subject "[Kanop] Un utilisateur a été nommé administrateur"
    And the email to the address "admin2@example.org" contains "root a donné le droit d'administration de Kanop à alice"
    And the email to the address "alice@example.org" has the subject "[Kanop] A user was made administrator"
    And no email was sent to the address "root@example.org"

  Scenario: The other administrators are told by mail of a revoke
    Given the administrator "admin2" exists
    And the administrator "admin3" exists
    When the administrator "root" sets the administrator right of "admin2" to false
    Then the email to the address "admin3@example.org" has the subject "[Kanop] A user lost the administrator right"
    And the email to the address "admin3@example.org" contains "root removed the administrator right of Kanop from admin2"
    And no email was sent to the address "admin2@example.org"
    And no email was sent to the address "root@example.org"

  Scenario Outline: Invalid administrator right requests are rejected
    Given the client is logged in as "root"
    When the client calls PUT "<path>" with body
      """
      <body>
      """
    Then the response status is <status>
    And the response field "$.code" is "<code>"

    Examples:
      | path                                   | body            | status | code             |
      | /api/v1/admin/users/{user:alice}/admin | {}              | 400    | VALIDATION_ERROR |
      | /api/v1/admin/users/{user:alice}/admin | {"admin": null} | 400    | VALIDATION_ERROR |
      | /api/v1/admin/users/999999/admin       | {"admin": true} | 404    | USER_NOT_FOUND   |

  Scenario: Setting a password revokes the user's tokens
    Given the client is logged in as "alice"
    And the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop"}
      """
    And the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/users/{user:alice}/password" with body
      """
      {"password": "a-brand-new-secret"}
      """
    Then the response status is 204
    When the client logs in as "alice" with password "a-brand-new-secret"
    Then the response status is 200
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/me/tokens"
    Then the response field "$[0].revoked" is true

  Scenario: Setting a password ends the user's open browser session
    Given the client logs in as "alice" with password "correct-horse-battery"
    And the client calls GET "/api/v1/me"
    And the response status is 200
    When the administrator "root" sets the password of "alice" to "a-brand-new-secret"
    And the client calls GET "/api/v1/me"
    Then the response status is 401
    And the response field "$.code" is "UNAUTHENTICATED"

  Scenario: Setting a password ends the user's OAuth authorizations, and a new one works
    Given the client "kanop-mcp" obtains tokens for the user "alice" with scope "openid kanop.mcp"
    When the administrator "root" sets the password of "alice" to "correct-horse-battery"
    And the client uses the OAuth access token as bearer
    And the client calls the MCP method "tools/list"
    Then the response status is 401
    Given the client "kanop-mcp" obtains tokens for the user "alice" with scope "openid kanop.mcp"
    When the client uses the OAuth access token as bearer
    And the client calls the MCP method "tools/list"
    Then the response status is 200

  Scenario: An administrator setting their own password keeps only the current session
    Given the client logs in as "root" in the browser session "desk"
    And the client logs in as "root" in the browser session "laptop"
    And the client uses the browser session "desk"
    When the client calls PUT "/api/v1/admin/users/{user:root}/password" with body
      """
      {"password": "a-brand-new-secret"}
      """
    Then the response status is 204
    When the client calls GET "/api/v1/me"
    Then the response status is 200
    When the client uses the browser session "laptop"
    And the client calls GET "/api/v1/me"
    Then the response status is 401

  Scenario: Setting a password clears the lockout
    Given the user "alice" is locked
    When the administrator "root" sets the password of "alice" to "a-brand-new-secret"
    And the client logs in as "alice" with password "a-brand-new-secret"
    Then the response status is 200

  Scenario: A weak password is rejected
    Given the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/users/{user:alice}/password" with body
      """
      {"password": "short"}
      """
    Then the response status is 400
    And the response field "$.fields.password" is "between 12 and 128 characters"
