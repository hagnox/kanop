Feature: Single page application routes

  Scenario: A deep link is forwarded to the application shell
    When the client calls GET "/projects/1"
    Then the request is forwarded to "/index.html"

  Scenario: The login route is forwarded to the application shell
    When the client calls GET "/login"
    Then the request is forwarded to "/index.html"

  Scenario: An unknown API path is not forwarded
    Given the user "alice" exists
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/unknown"
    Then the response status is 404
