Feature: Sample project API

  Background:
    Given the user "out" exists
    And the administrator "root" exists

  Scenario: A user creates the sample project and owns it
    Given the client is logged in as "out"
    When the client calls POST "/api/v1/projects/sample"
    Then the response status is 201
    And the response field "$.pkey" is "PETOUT"
    And the response field "$.name" is "Peetic out"
    And the response field "$.owner.username" is "out"
    And the response field "$.myRoles" has 2 items
    When the client calls GET "/api/v1/projects/{project:PETOUT}/releases"
    Then the response field "$" has 2 items
    And the response field "$[0].name" is "Peetic core"
    And the response field "$[0].state" is "IN_PROGRESS"
    When the client calls GET "/api/v1/projects/{project:PETOUT}/features"
    Then the response field "$" has 4 items
    When the client calls GET "/api/v1/projects/{project:PETOUT}/actors"
    Then the response field "$" has 2 items
    When the client calls GET "/api/v1/projects/{project:PETOUT}/stories"
    Then the response field "$" has 23 items
    And the response field "$[?(@.state == 'SUGGESTED')]" has 4 items
    And the response field "$[?(@.state == 'ACCEPTED')]" has 3 items
    And the response field "$[?(@.state == 'ESTIMATED')]" has 3 items
    And the response field "$[?(@.state == 'PLANNED')]" has 5 items
    And the response field "$[?(@.state == 'IN_PROGRESS')]" has 3 items
    And the response field "$[?(@.state == 'DONE')]" has 5 items
    And the response field "$[?(@.type == 'DEFECT')]" has 1 items
    When the client calls GET "/api/v1/projects/{project:PETOUT}/sprints?state=DONE"
    Then the response field "$" has 1 items
    And the response field "$[0].goal" is "Set up the environment and a minimal pet profile management"
    And the response field "$[0].retrospective" is a text of 170 characters ending with "Pair programming helped\n* Daily scrum meetings were too long\n* The last day was a rush to finish the sprint"
    When the client calls GET "/api/v1/projects/{project:PETOUT}/sprints?state=IN_PROGRESS"
    Then the response field "$" has 1 items
    When the client calls GET "/api/v1/projects/{project:PETOUT}/sprints/{sprint:PETOUT/Minimum viable Peetic: search profiles, contact owners, make money}/tasks"
    Then the response field "$[?(@.state == 'TODO')]" has 5 items
    And the response field "$[?(@.state == 'IN_PROGRESS')]" has 3 items
    And the response field "$[?(@.state == 'DONE')]" has 3 items
    When the client calls GET "/api/v1/projects/{project:PETOUT}/stories/{story:PETOUT/Authenticate}/acceptance-tests"
    Then the response field "$[0].state" is "SUCCESS"
    And the response field "$[1].state" is "FAILED"

  Scenario: The sample project speaks the user's language
    Given the user "out" uses the language "fr"
    And the client is logged in as "out"
    When the client calls POST "/api/v1/projects/sample"
    Then the response status is 201
    When the client calls GET "/api/v1/projects/{project:PETOUT}/features"
    Then the response field "$[?(@.name =~ /Profil de l.animal/)]" has 1 items
    When the client calls GET "/api/v1/projects/{project:PETOUT}/sprints?state=DONE"
    Then the response field "$[0].goal" is "Mettre en place l'environnement et une gestion minimale des profils d'animaux"

  Scenario: Two sample projects get different names and keys
    Given the client is logged in as "out"
    When the client calls POST "/api/v1/projects/sample"
    And the client calls POST "/api/v1/projects/sample"
    Then the response status is 201
    And the response field "$.pkey" is "PETOUT2"
    And the response field "$.name" is "Peetic out 2"

  Scenario: A long username is cut to fit the key
    Given the user "a.very-long_name" exists
    And the client is logged in as "a.very-long_name"
    When the client calls POST "/api/v1/projects/sample"
    Then the response status is 201
    And the response field "$.pkey" is "PETAVERYLO"

  Scenario: Without project creation only an administrator creates the sample project
    Given project creation is disabled
    And the client is logged in as "out"
    When the client calls POST "/api/v1/projects/sample"
    Then the response status is 403
    And the response field "$.code" is "PROJECT_CREATION_DISABLED"
    When the client calls POST "/api/v1/projects" with body
      """
      {"pkey": "NEW1", "name": "New", "startDate": "2026-01-05", "privateProject": true}
      """
    Then the response status is 403
    And the response field "$.code" is "PROJECT_CREATION_DISABLED"
    Given the client is logged in as "root"
    When the client calls POST "/api/v1/projects/sample"
    Then the response status is 201

  Scenario: The sample project needs a signed-in user
    When the client calls POST "/api/v1/projects/sample"
    Then the response status is 401
