Feature: Health endpoint

  Scenario: An anonymous client checks the application health
    When the client calls GET "/actuator/health"
    Then the response status is 200
    And the response field "$.status" is "UP"

  Scenario Outline: An anonymous client checks the <probe> probe, without any detail
    When the client calls GET "/actuator/health/<probe>"
    Then the response status is 200
    And the response field "$" has exactly the keys "status"
    And the response field "$.status" is "UP"

    Examples:
      | probe     |
      | liveness  |
      | readiness |

  Scenario: The metrics and the other actuator endpoints stay closed, also to an administrator
    When the client calls GET "/actuator/metrics"
    Then the response status is 401
    Given the administrator "root" exists
    And the client is logged in as "root"
    When the client calls GET "/actuator/metrics"
    Then the response status is 403
    When the client calls GET "/actuator/env"
    Then the response status is 403

  Scenario: The main port serves no metrics, also to an administrator
    When the client calls GET "/actuator/prometheus"
    Then the response status is 404
    Given the administrator "root" exists
    And the client is logged in as "root"
    When the client calls GET "/actuator/prometheus"
    Then the response status is 404
    When the client calls GET "/actuator/metrics"
    Then the response status is 403
