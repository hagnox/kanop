Feature: Story templates API

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the story "Login" exists in project "KAN" created by "tm" with state ACCEPTED

  Scenario Outline: Everyone who sees the project reads the templates
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": "Feature", "tasks": [{"name": "Code"}]}
      """
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/story-templates"
    Then the response status is <status>

    Examples:
      | user | status |
      | tm   | 200    |
      | sh   | 200    |
      | out  | 404    |

  Scenario: An anonymous client cannot read the templates
    When the client calls GET "/api/v1/projects/{project:KAN}/story-templates"
    Then the response status is 401

  Scenario Outline: Only the Product Owner and the Scrum Master manage templates
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": "Feature", "tasks": []}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | po    | 201    |
      | sm    | 201    |
      | alice | 201    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: A template is created, read, updated with a full task replacement and deleted
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": "Feature", "description": "Standard flow", "storyType": "USER_STORY", "tasks": [
        {"name": "Analyse", "estimation": 2.5, "color": "#00ff00"},
        {"name": "Code", "description": "Implement it", "estimation": 8},
        {"name": "Review"}]}
      """
    Then the response status is 201
    And the response field "$.storyType" is "USER_STORY"
    And the response field "$.tasks" has 3 items
    And the response field "$.tasks[0].name" is "Analyse"
    And the response field "$.tasks[0].position" is the number 1
    And the response field "$.tasks[0].estimation" is the number 2.5
    And the response field "$.tasks[0].color" is "#00ff00"
    And the response field "$.tasks[1].description" is "Implement it"
    And the response field "$.tasks[2].estimation" is null
    When the client calls GET "/api/v1/projects/{project:KAN}/story-templates/{template:Feature}"
    Then the response status is 200
    And the response field "$.name" is "Feature"
    When the client calls PUT "/api/v1/projects/{project:KAN}/story-templates/{template:Feature}" with body
      """
      {"name": "Feature v2", "tasks": [{"name": "Test"}, {"name": "Code"}]}
      """
    Then the response status is 200
    And the response field "$.name" is "Feature v2"
    And the response field "$.description" is null
    And the response field "$.tasks" has 2 items
    And the response field "$.tasks[0].name" is "Test"
    And the response field "$.tasks[1].name" is "Code"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/story-templates/{template:Feature v2}"
    Then the response status is 204
    When the client calls GET "/api/v1/projects/{project:KAN}/story-templates"
    Then the response field "$" has 0 items

  Scenario: An unknown template is not found
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/story-templates/{template:Nothing}"
    Then the response status is 404
    And the response field "$.code" is "STORY_TEMPLATE_NOT_FOUND"

  Scenario: A template name is unique in the project, ignoring case
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": "Feature"}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": " feature "}
      """
    Then the response status is 409
    And the response field "$.code" is "STORY_TEMPLATE_NAME_TAKEN"
    Given the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": "Bug"}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/story-templates/{template:Bug}" with body
      """
      {"name": "FEATURE"}
      """
    Then the response status is 409
    When the client calls PUT "/api/v1/projects/{project:KAN}/story-templates/{template:Bug}" with body
      """
      {"name": "Bug", "description": "same name allowed"}
      """
    Then the response status is 200

  Scenario Outline: A template is validated
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      <body>
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

    Examples:
      | body                                                                |
      | {"name": ""}                                                        |
      | {"name": "Feature", "tasks": [{"name": ""}]}                        |
      | {"name": "Feature", "tasks": [{"name": "A", "estimation": -1}]}     |
      | {"name": "Feature", "tasks": [{"name": "A", "estimation": 1.234}]}  |
      | {"name": "Feature", "tasks": [{"name": "A", "color": "red"}]}       |

  Scenario: Applying a template creates the tasks in order with their estimation and color
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": "Feature", "tasks": [
        {"name": "Analyse", "estimation": 2, "color": "#00ff00"},
        {"name": "Code", "estimation": 8},
        {"name": "Review"}]}
      """
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/apply-template" with body
      """
      {"templateId": {template:Feature}}
      """
    Then the response status is 200
    And the response field "$.created" has 3 items
    And the response field "$.skipped" has 0 items
    And the response field "$.created[0].name" is "Analyse"
    And the response field "$.created[0].state" is "TODO"
    And the response field "$.created[0].type" is "STORY"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/tasks"
    Then the response field "$" has 3 items
    And the response field "$[0].name" is "Analyse"
    And the response field "$[0].estimation" is the number 2
    And the response field "$[0].color" is "#00ff00"
    And the response field "$[1].name" is "Code"
    And the response field "$[2].name" is "Review"
    And the response field "$[2].color" is null

  Scenario: Applying a template twice skips the tasks already there
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": "Feature", "tasks": [{"name": "Analyse"}, {"name": "Code"}]}
      """
    And the task "code" exists in the story "Login" with state TODO and estimation 1
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/apply-template" with body
      """
      {"templateId": {template:Feature}}
      """
    Then the response field "$.created" has 1 items
    And the response field "$.skipped[0]" is "Code"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/apply-template" with body
      """
      {"templateId": {template:Feature}}
      """
    Then the response field "$.created" has 0 items
    And the response field "$.skipped" has 2 items

  Scenario: A stakeholder cannot apply a template
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": "Feature", "tasks": [{"name": "Analyse"}]}
      """
    And the client is logged in as "sh"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/apply-template" with body
      """
      {"templateId": {template:Feature}}
      """
    Then the response status is 403

  Scenario: Applying an unknown template or a template without id is refused
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/apply-template" with body
      """
      {"templateId": 999999}
      """
    Then the response status is 404
    And the response field "$.code" is "STORY_TEMPLATE_NOT_FOUND"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/apply-template" with body
      """
      {}
      """
    Then the response status is 400

  Scenario: A story created with a template gets its defaults and its tasks
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": "Defect", "description": "Steps to reproduce", "storyType": "DEFECT", "tasks": [{"name": "Reproduce"}, {"name": "Fix"}]}
      """
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Crash", "templateId": {template:Defect}}
      """
    Then the response status is 201
    And the response field "$.type" is "DEFECT"
    And the response field "$.description" is "Steps to reproduce"
    And the response field "$.taskCount" is the number 2
    And the response field "$.templateId" is the id "{template:Defect}"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Typo", "type": "TECHNICAL", "description": "Mine", "templateId": {template:Defect}}
      """
    Then the response field "$.type" is "TECHNICAL"
    And the response field "$.description" is "Mine"

  Scenario: A stakeholder creates a story from a template without tasks
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": "Defect", "storyType": "DEFECT", "tasks": [{"name": "Fix"}]}
      """
    And the client is logged in as "sh"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Crash", "templateId": {template:Defect}}
      """
    Then the response status is 201
    And the response field "$.taskCount" is the number 0
    And the response field "$.templateId" is the id "{template:Defect}"

  Scenario: A story needs a type from the request or from its template
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Crash"}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario: Deleting a template keeps its stories working
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": "Defect", "storyType": "DEFECT", "tasks": [{"name": "Fix"}]}
      """
    And the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Crash", "templateId": {template:Defect}}
      """
    When the client calls DELETE "/api/v1/projects/{project:KAN}/story-templates/{template:Defect}"
    Then the response status is 204
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Crash}"
    Then the response status is 200
    And the response field "$.templateId" is null
    And the response field "$.taskCount" is the number 1

  Scenario: A Kanban story gets its tasks without any sprint
    Given the project "KAN" is of type KANBAN
    And the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": "Feature", "tasks": [{"name": "Analyse"}, {"name": "Code"}]}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/apply-template" with body
      """
      {"templateId": {template:Feature}}
      """
    Then the response status is 200
    And the response field "$.created" has 2 items
    And the response field "$.created[0].sprintId" is null
    And the task "Analyse" has no sprint

  Scenario: A story planned in a sprint gets its tasks in that sprint
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login" has the effort 5
    And the story "Login" is planned in the sprint "S1"
    And the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": "Feature", "tasks": [{"name": "Analyse"}]}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/apply-template" with body
      """
      {"templateId": {template:Feature}}
      """
    Then the response status is 200
    And the response field "$.created[0].sprintId" is the id "{sprint:S1}"
    And the task "Analyse" is in the sprint "S1"

  Scenario: A template task targets a repository of the project, kept by the tasks it generates
    Given the project "KAN" has a GITLAB connection "GitLab" with the webhook secret "test-only-gitlab-secret-0001"
    And the repository "kanop-group/frontend" is linked to the connection "GitLab"
    And the project "OTH" exists with owner "alice"
    And the project "OTH" has a GITHUB connection "Other GitHub" with the webhook secret "test-only-github-secret-0002"
    And the repository "other/repo" is linked to the connection "Other GitHub"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": "Web", "tasks": [{"name": "UI", "repositoryId": {repository:other/repo}}]}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"
    When the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": "Web", "tasks": [{"name": "UI", "repositoryId": {repository:kanop-group/frontend}}, {"name": "Docs"}]}
      """
    Then the response status is 201
    And the response field "$.tasks[0].repositoryId" is the id "{repository:kanop-group/frontend}"
    And the response field "$.tasks[1].repositoryId" is null
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Home page", "type": "USER_STORY", "templateId": {template:Web}}
      """
    Then the response status is 201
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Home page}/tasks"
    Then the response field "$[0].name" is "UI"
    And the response field "$[0].repositoryId" is the id "{repository:kanop-group/frontend}"
    And the response field "$[1].repositoryId" is null
    When the client calls DELETE "/api/v1/projects/{project:KAN}/scm/repositories/{repository:kanop-group/frontend}"
    Then the response status is 204
    When the client calls GET "/api/v1/projects/{project:KAN}/story-templates/{template:Web}"
    Then the response field "$.tasks[0].repositoryId" is null
