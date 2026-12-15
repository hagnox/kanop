@portfolios
Feature: Portfolio alignment and progress

  Background:
    Given the user "alice" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And the project "OPS" exists with owner "alice"
    And the project "WEB" exists with owner "alice"
    And today is "2030-01-10"
    And the release "KR1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "KS1" exists in the release "KR1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the sprint "KS2" exists in the release "KR1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the release "OR1" exists in project "OPS" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "OS1" exists in the release "OR1" from "2030-01-03" to "2030-01-14" with state IN_PROGRESS
    And the sprint "OS2" exists in the release "OR1" from "2030-01-15" to "2030-01-28" with state WAIT

  Scenario: Projects whose coming releases and sprints share their dates are aligned
    Given the portfolio "PF" exists with business owner "alice" and projects "KAN,OPS"
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/portfolios/{portfolio:PF}/alignment"
    Then the response status is 200
    And the response field "$.status" is "ALIGNED"
    And the response field "$.alignedUntil" is "2030-03-31"
    And the response field "$.misaligned" has 0 items

  Scenario: A project whose sprints end on other days is out of step
    Given the release "WR1" exists in project "WEB" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "WS1" exists in the release "WR1" from "2030-01-01" to "2030-01-21" with state IN_PROGRESS
    And the portfolio "PF" exists with business owner "alice" and projects "KAN,OPS,WEB"
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/portfolios/{portfolio:PF}/alignment"
    Then the response status is 200
    And the response field "$.status" is "MISALIGNED"
    And the response field "$.alignedUntil" is null
    And the response field "$.misaligned" has 1 items
    And the response field "$.misaligned[0].pkey" is "WEB"

  Scenario: Past releases and sprints do not count, and one project with dates is not enough
    Given the release "WR0" exists in project "WEB" from "2029-10-01" to "2029-12-31" with state DONE
    And the portfolio "PF" exists with business owner "alice" and projects "KAN,WEB"
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/portfolios/{portfolio:PF}/alignment"
    Then the response status is 200
    And the response field "$.status" is "NOT_ENOUGH_DATES"
    And the response field "$.misaligned" has 0 items

  Scenario: Progress gives the points done per closed and current sprint of each project
    Given the release "KR0" exists in project "KAN" from "2029-12-01" to "2029-12-31" with state DONE
    And the sprint "KS0" exists in the release "KR0" from "2029-12-01" to "2029-12-14" with state DONE
    And the sprint "KS0" was closed with the velocity 8
    And the story "A" exists in project "KAN" created by "alice" with state ESTIMATED
    And the story "A" has the effort 3
    And the story "A" is done in the sprint "KS1"
    And the story "B" exists in project "KAN" created by "alice" with state ESTIMATED
    And the story "B" has the effort 5
    And the story "B" is planned in the sprint "KS1"
    And the portfolio "PF" exists with business owner "alice" and projects "KAN,OPS"
    And "sh" is a portfolio stakeholder of "PF"
    And the client is logged in as "sh"
    When the client calls GET "/api/v1/portfolios/{portfolio:PF}/progress"
    Then the response status is 200
    And the response field "$.projects" has 2 items
    And the response field "$.projects[0].pkey" is "KAN"
    And the response field "$.projects[0].sprints" has 2 items
    And the response field "$.projects[0].sprints[0].releaseName" is "KR0"
    And the response field "$.projects[0].sprints[0].state" is "DONE"
    And the response field "$.projects[0].sprints[0].donePoints" is the number 8
    And the response field "$.projects[0].sprints[1].releaseName" is "KR1"
    And the response field "$.projects[0].sprints[1].state" is "IN_PROGRESS"
    And the response field "$.projects[0].sprints[1].donePoints" is the number 3
    And the response field "$.projects[1].pkey" is "OPS"
    And the response field "$.projects[1].sprints" has 1 items
    And the response field "$.projects[1].sprints[0].donePoints" is the number 0

  Scenario Outline: Only members read the alignment and the progress
    Given the portfolio "PF" exists with business owner "alice" and projects "KAN"
    And "sh" is a portfolio stakeholder of "PF"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/portfolios/{portfolio:PF}/<report>"
    Then the response status is <status>

    Examples:
      | user | report    | status |
      | sh   | alignment | 200    |
      | out  | alignment | 404    |
      | sh   | progress  | 200    |
      | out  | progress  | 404    |
