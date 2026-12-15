Feature: Common error body for request errors raised by the framework
  Errors the web framework raises before or around a controller (a missing header, a method or a content type the
  path does not accept, a path that matches nothing) get the same {code, message} body as the errors of the services,
  without internal details. Only the API paths get it: other paths keep serving the application shell.

  Background:
    Given the user "alice" exists
    And the client is logged in as "alice"

  Scenario: A missing request header gets the common error body
    When the client calls GET "/test-support/header"
    Then the response status is 400
    And the response field "$.code" is "INVALID_REQUEST"
    And the response field "$.message" is "Missing header X-Kanop-Test"
    And the response field "$" has exactly the keys "code,message"

  Scenario: A method the API path does not accept gets the common error body
    When the client calls DELETE "/api/v1/me/activities/unread-count"
    Then the response status is 405
    And the response field "$.code" is "METHOD_NOT_ALLOWED"
    And the response field "$.message" is "Method DELETE is not allowed"
    And the response field "$" has exactly the keys "code,message"
    And the response header "Allow" is "GET"

  Scenario: A content type the API path does not accept gets the common error body
    When the client calls PUT "/api/v1/me/preferences" with a "text/plain" body "theme=dark"
    Then the response status is 415
    And the response field "$.code" is "UNSUPPORTED_MEDIA_TYPE"
    And the response field "$.message" is "Content type text/plain is not supported"
    And the response field "$" has exactly the keys "code,message"

  Scenario Outline: An unknown API path gets the common error body
    When the client calls GET "<path>" under the context path "<context>"
    Then the response status is 404
    And the response field "$.code" is "NOT_FOUND"
    And the response field "$.message" is "Resource not found"
    And the response field "$" has exactly the keys "code,message"

    Examples:
      | context | path                         |
      |         | /api/v1/unknown              |
      |         | /api/v1/projects/1/unknown.js |
      | /kanop  | /kanop/api/v1/unknown        |

  Scenario Outline: Other paths keep the application shell and the default not found answer
    When the client calls GET "<path>" under the context path "<context>"
    Then the request is forwarded to "/index.html"

    Examples:
      | context | path                   |
      |         | /projects/1/board      |
      | /kanop  | /kanop/projects/1      |
      | /kanop  | /kanop/                |

  Scenario: An unknown static file outside the API keeps the default not found answer
    When the client calls GET "/missing-file.js"
    Then the response status is 404
    And the response body is empty
