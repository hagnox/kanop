Feature: User preferences API

  Background:
    Given the user "alice" exists

  Scenario: Email notifications are on and English by default
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/me/preferences"
    Then the response status is 200
    And the response field "$.emailNotifications" is true
    And the response field "$.language" is "en"

  Scenario: A user changes the preferences
    Given the client is logged in as "alice"
    When the client calls PUT "/api/v1/me/preferences" with body
      """
      {"emailNotifications": false, "language": "fr"}
      """
    Then the response status is 200
    And the response field "$.emailNotifications" is false
    And the response field "$.language" is "fr"
    When the client calls GET "/api/v1/me/preferences"
    Then the response field "$.emailNotifications" is false
    And the response field "$.language" is "fr"

  Scenario Outline: Invalid preferences are rejected
    Given the client is logged in as "alice"
    When the client calls PUT "/api/v1/me/preferences" with body
      """
      <body>
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

    Examples:
      | body                                              |
      | {"emailNotifications": true, "language": "de"}    |
      | {"emailNotifications": true, "language": "EN"}    |
      | {"emailNotifications": true}                      |
      | {"language": "en"}                                |

  Scenario: The preferences work with an API bearer token
    Given the client has a bearer token for the user "alice"
    And the client does not send the CSRF token
    When the client calls PUT "/api/v1/me/preferences" with body
      """
      {"emailNotifications": true, "language": "fr"}
      """
    Then the response status is 200
    And the response field "$.language" is "fr"

  Scenario: The preferences require authentication
    When the client calls GET "/api/v1/me/preferences"
    Then the response status is 401
    When the client calls PUT "/api/v1/me/preferences" with body
      """
      {"emailNotifications": false, "language": "en"}
      """
    Then the response status is 401

  Scenario: Changing the preferences requires the CSRF token
    Given the client is logged in as "alice"
    And the client does not send the CSRF token
    When the client calls PUT "/api/v1/me/preferences" with body
      """
      {"emailNotifications": false, "language": "en"}
      """
    Then the response status is 403
