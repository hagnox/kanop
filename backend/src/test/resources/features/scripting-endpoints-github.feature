Feature: Scripting endpoints signed in the GitHub webhook format

  Background:
    Given the user "hookbot" exists
    And the scripting configuration is reloaded

  Scenario: GitHub-format endpoint files are checked at load
    Then the scripting file "endpoints/github-push.json" is OK
    And the scripting file "endpoints/invalid-github-path-variable.json" is rejected with a message containing "format github takes no path variables"
    And the scripting file "endpoints/invalid-github-get.json" is rejected with a message containing "format github accepts POST only"
    And the scripting file "endpoints/invalid-github-timestamp.json" is rejected with a message containing "auth.timestampHeader does not apply to format github"
    And the scripting file "endpoints/invalid-hmac-format.json" is rejected with a message containing "auth.format must be kanop or github"

  Scenario: A GitHub delivery runs the script once
    Given the client does not send the CSRF token
    When GitHub posts to "/api/v1/ext/hooks/github" the "push" event "{\"ref\": \"refs/heads/main\"}" as delivery "d-1" signed with "test-only-github-hook-secret"
    Then the response status is 202
    And the response field "$.event" is "push"
    And the response field "$.delivery" is "d-1"
    And the response field "$.ref" is "refs/heads/main"
    And the endpoint "github-push" has a run with the status SUCCESS called by "signature"
    When GitHub posts again the same delivery
    Then the response status is 401
    When GitHub posts again the same delivery as delivery "d-2"
    Then the response status is 401
    And the endpoint "github-push" has 1 run with the status SUCCESS
    When GitHub posts to "/api/v1/ext/hooks/github" the "push" event "{\"ref\": \"refs/heads/next\"}" as delivery "d-3" signed with "test-only-github-hook-secret"
    Then the response status is 202
    And the endpoint "github-push" has 2 runs with the status SUCCESS

  Scenario Outline: A GitHub-format endpoint refuses <case>
    Given the client does not send the CSRF token
    When GitHub posts to "/api/v1/ext/hooks/github" the "push" event "{\"ref\": \"refs/heads/main\"}" as delivery "d-1" signed with "<secret>"
    Then the response status is 401
    And the endpoint "github-push" has no run

    Examples:
      | case                    | secret                  |
      | a wrong secret          | not-the-github-secret   |
      | the secret of another   | test-only-webhook-secret |

  Scenario: A GitHub-format endpoint refuses an unsigned delivery and the Kanop signature
    Given the client does not send the CSRF token
    When the client posts to "/api/v1/ext/hooks/github" the body "{\"ref\": \"refs/heads/main\"}" without signature
    Then the response status is 401
    When the client posts to "/api/v1/ext/hooks/github" the body "{\"ref\": \"refs/heads/main\"}" signed with "test-only-github-hook-secret"
    Then the response status is 401
    And the endpoint "github-push" has no run

  # The query string is not signed in this format: it must not reach the script.
  Scenario: A GitHub-format endpoint refuses a query string
    Given the client does not send the CSRF token
    When GitHub posts to "/api/v1/ext/hooks/github?project=EXT" the "push" event "{\"ref\": \"refs/heads/main\"}" as delivery "d-1" signed with "test-only-github-hook-secret"
    Then the response status is 400
    And the response field "$.code" is "INVALID_REQUEST"
    And the endpoint "github-push" has no run

  Scenario: Replayed deliveries count as failed authentications of their client network
    Given the client does not send the CSRF token
    And the client calls from the address "203.0.113.5"
    When GitHub posts to "/api/v1/ext/hooks/github" the "push" event "{\"ref\": \"refs/heads/main\"}" as delivery "d-1" signed with "test-only-github-hook-secret"
    Then the response status is 202
    When GitHub posts again the same delivery 20 times
    Then the response status is 401
    When GitHub posts to "/api/v1/ext/hooks/github" the "push" event "{\"ref\": \"refs/heads/fresh\"}" as delivery "d-2" signed with "test-only-github-hook-secret"
    Then the response status is 429
    And the response field "$.code" is "RATE_LIMITED"
    Given the client calls from the address "198.51.100.7"
    When GitHub posts to "/api/v1/ext/hooks/github" the "push" event "{\"ref\": \"refs/heads/other\"}" as delivery "d-3" signed with "test-only-github-hook-secret"
    Then the response status is 202
    And the endpoint "github-push" has 2 runs with the status SUCCESS

  # Unlike the Kanop format, nothing in a GitHub delivery expires: accepted deliveries are kept in the database.
  Scenario: Accepted deliveries are remembered in the database until the retention ends
    Given the client does not send the CSRF token
    When GitHub posts to "/api/v1/ext/hooks/github" the "push" event "{\"ref\": \"refs/heads/main\"}" as delivery "d-1" signed with "test-only-github-hook-secret"
    Then the response status is 202
    And the endpoint "github-push" remembers 1 delivery
    Given the deliveries of the endpoint "github-push" were received 91 days ago
    And the script history is purged
    When GitHub posts again the same delivery
    Then the response status is 401
    Given the deliveries of the endpoint "github-push" were received 364 days ago
    And the script history is purged
    When GitHub posts again the same delivery
    Then the response status is 401
    Given the deliveries of the endpoint "github-push" were received 366 days ago
    And the script history is purged
    Then the endpoint "github-push" remembers 0 deliveries
    When GitHub posts again the same delivery
    Then the response status is 202
