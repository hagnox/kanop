@docs
Feature: Documentation page references and backlinks API

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the user "bob" exists
    And the administrator "root" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the project "SEC" exists with owner "bob"
    And the story "Secret" exists in project "SEC" created by "bob"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "po"
    And the story "Logout" exists in project "KAN" created by "po"
    And the story "Login" is planned in the sprint "S1"
    And the task "Write tests" exists in the story "Login" with state TODO and estimation 2
    And the feature "Auth" exists in project "KAN"
    And the doc page "Guide" exists in project "KAN"

  Scenario: The references of a saved page are resolved with the page, in their order, unknown ones left out
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages" with body
      """
      {"title": "Design", "body": "See KAN-1, KAN-T1 and KAN-F1, KAN-D1, KAN-1 again, KAN-99 and NOPE-1."}
      """
    Then the response status is 201
    And the response body matches
      """
      {"references": [
        {"reference": "KAN-1", "type": "STORY", "id": {story:Login}, "projectId": {project:KAN}, "name": "Login",
         "state": "IN_PROGRESS", "projectType": "SCRUM", "storyId": null, "storyState": null, "sprintId": null},
        {"reference": "KAN-T1", "type": "TASK", "id": {task:Write tests}, "projectId": {project:KAN},
         "name": "Write tests", "state": "TODO", "projectType": "SCRUM", "storyId": {story:Login},
         "storyState": "IN_PROGRESS", "sprintId": {sprint:S1}},
        {"reference": "KAN-F1", "type": "FEATURE", "id": {feature:Auth}, "name": "Auth", "state": null},
        {"reference": "KAN-D1", "type": "DOC_PAGE", "id": {page:Guide}, "name": "Guide", "state": null}
      ]}
      """
    And the response field "$.references[0].reference" is "KAN-1"
    And the response field "$.references[3].reference" is "KAN-D1"
    And the doc page "Design" has 4 links

  Scenario Outline: Every reader of the project gets the references of a page
    Given the doc page "Guide" of project "KAN" is saved by "po" with the body "Read KAN-1"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response status is <status>
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/references/resolve" with body
      """
      {"references": ["KAN-1"]}
      """
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | sm   | 200    |
      | tm   | 200    |
      | sh   | 200    |
      | root | 200    |
      | out  | 404    |

  Scenario: An anonymous client cannot resolve references
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/references/resolve" with body
      """
      {"references": ["KAN-1"]}
      """
    Then the response status is 401

  Scenario: A reference to an item of a private project the reader cannot read is left out
    Given the doc page "Guide" of project "KAN" is saved by "po" with the body "Ours KAN-1, theirs SEC-1"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response field "$.references" has 1 items
    And the response field "$.references[0].reference" is "KAN-1"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/references/resolve" with body
      """
      {"references": ["SEC-1"]}
      """
    Then the response status is 200
    And the response field "$" has 0 items
    Given the client is logged in as "root"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response field "$.references" has 2 items
    And the response field "$.references[1].reference" is "SEC-1"
    And the response field "$.references[1].projectId" is the id "{project:SEC}"

  Scenario: A reference to an item of another public project is resolved
    Given the project "SEC" is public
    And the doc page "Guide" of project "KAN" is saved by "po" with the body "Theirs SEC-1"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response field "$.references" has 1 items
    And the response field "$.references[0].name" is "Secret"

  Scenario: References inside fenced code blocks and inline code are not extracted
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages" with body
      """
      {"title": "Code", "body": "Text KAN-1\n\n```\nKAN-2\n```\n\nInline `KAN-F1` and ~~~ not a fence KAN-T1"}
      """
    Then the response status is 201
    And the response field "$.references" has 2 items
    And the response field "$.references[0].reference" is "KAN-1"
    And the response field "$.references[1].reference" is "KAN-T1"
    And the doc page "Code" has 2 links
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Logout}/doc-pages"
    Then the response field "$" has 0 items
    When the client calls GET "/api/v1/projects/{project:KAN}/features/{feature:Auth}/doc-pages"
    Then the response field "$" has 0 items

  Scenario: Resolving references as typed: whole references only, duplicates once, in the given order
    Given the client is logged in as "sh"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/references/resolve" with body
      """
      {"references": ["KAN-F1", "KAN-1", "KAN-1", "kan-2", " KAN-2", "KAN-2x", "KAN-42", "KAN-D1"]}
      """
    Then the response status is 200
    And the response body matches
      """
      [{"reference": "KAN-F1", "type": "FEATURE"}, {"reference": "KAN-1", "type": "STORY"},
       {"reference": "KAN-D1", "type": "DOC_PAGE"}]
      """

  Scenario: More than 200 references in one call are refused
    Given the client is logged in as "tm"
    When the client resolves 201 references in project "KAN"
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario Outline: The pages citing a story, a task or a feature
    Given the doc page "Guide" of project "KAN" is saved by "po" with the body "KAN-1 KAN-T1 KAN-F1"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/doc-pages"
    Then the response status is <status>
    When the client calls GET "/api/v1/projects/{project:KAN}/tasks/{task:Write tests}/doc-pages"
    Then the response status is <status>
    When the client calls GET "/api/v1/projects/{project:KAN}/features/{feature:Auth}/doc-pages"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | sm   | 200    |
      | tm   | 200    |
      | sh   | 200    |
      | root | 200    |
      | out  | 404    |

  Scenario: A backlink is the tree node of the page with its project
    Given the doc page "Guide" of project "KAN" is saved by "po" with the body "KAN-T1"
    And the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/tasks/{task:Write tests}/doc-pages"
    Then the response status is 200
    And the response body matches
      """
      [{"id": {page:Guide}, "uid": 1, "reference": "KAN-D1", "parentId": null, "rank": 1, "title": "Guide",
        "updatedBy": {"username": "po"}, "projectId": {project:KAN}, "projectKey": "KAN"}]
      """
    And the response field "$[0].body" is absent

  Scenario: Pages of another project cite an item only for the readers of that project
    Given the doc page "Notes" exists in project "SEC"
    And the doc page "Notes" of project "SEC" is saved by "bob" with the body "Depends on KAN-1"
    And the doc page "Guide" of project "KAN" is saved by "po" with the body "KAN-1"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/doc-pages"
    Then the response field "$" has 1 items
    And the response field "$[0].projectKey" is "KAN"
    Given the client is logged in as "root"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/doc-pages"
    Then the response body matches
      """
      [{"title": "Guide", "projectKey": "KAN"}, {"title": "Notes", "projectKey": "SEC"}]
      """
    And the response field "$[0].title" is "Guide"

  Scenario: The story counts the pages of its own project that cite it
    Given the doc page "Notes" exists in project "SEC"
    And the doc page "Notes" of project "SEC" is saved by "bob" with the body "Depends on KAN-1"
    And the doc page "Plan" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "po" with the body "KAN-1"
    And the doc page "Plan" of project "KAN" is saved by "po" with the body "KAN-1, KAN-1 again and KAN-2"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}"
    Then the response field "$.docCount" is the number 2
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Logout}"
    Then the response field "$.docCount" is the number 1
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Plan}" with body
      """
      {"title": "Plan", "body": "Only KAN-2 now", "baseVersion": 2}
      """
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:KAN}/stories"
    Then the response body matches
      """
      [{"name": "Login", "docCount": 1}, {"name": "Logout", "docCount": 1}]
      """

  Scenario: An item of another project is not found through this project
    Given "tm" is TEAM_MEMBER of project "SEC"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Secret}/doc-pages"
    Then the response status is 404
    And the response field "$.code" is "STORY_NOT_FOUND"
    When the client calls GET "/api/v1/projects/{project:KAN}/tasks/999999/doc-pages"
    Then the response field "$.code" is "TASK_NOT_FOUND"
    When the client calls GET "/api/v1/projects/{project:KAN}/features/999999/doc-pages"
    Then the response field "$.code" is "FEATURE_NOT_FOUND"

  Scenario: A save that drops a reference drops the backlink
    Given the doc page "Guide" of project "KAN" is saved by "po" with the body "KAN-1 KAN-2"
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "Guide", "body": "Only KAN-2 now", "baseVersion": 2}
      """
    Then the response status is 200
    And the doc page "Guide" has 1 links
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/doc-pages"
    Then the response field "$" has 0 items
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Logout}/doc-pages"
    Then the response field "$" has 1 items

  Scenario: A deleted target is skipped at read and its link removed at the next save
    Given the doc page "Guide" of project "KAN" is saved by "po" with the body "KAN-1 and KAN-2"
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/stories/{story:Logout}"
    Then the response status is 204
    And the doc page "Guide" has 2 links
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response field "$.references" has 1 items
    And the response field "$.references[0].reference" is "KAN-1"
    When the client calls PUT "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}" with body
      """
      {"title": "Guide", "body": "KAN-1 and KAN-2, edited", "baseVersion": 2}
      """
    Then the response status is 200
    And the doc page "Guide" has 1 links

  Scenario: Deleting a page deletes its links
    Given the doc page "Guide" of project "KAN" is saved by "po" with the body "KAN-1"
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response status is 204
    And there are 0 doc page links
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/doc-pages"
    Then the response field "$" has 0 items

  Scenario: A restored version rewrites the links
    Given the doc page "Guide" of project "KAN" is saved by "po" with the body "KAN-1"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}/versions/1/restore" with body
      """
      {"baseVersion": 2}
      """
    Then the response status is 200
    And the response field "$.references" has 0 items
    And the doc page "Guide" has 0 links

  Scenario: A task reference of a Kanban project carries what its screen needs
    Given the project "KAN" is of type KANBAN
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/references/resolve" with body
      """
      {"references": ["KAN-T1"]}
      """
    Then the response body matches
      """
      [{"reference": "KAN-T1", "projectType": "KANBAN", "storyId": {story:Login}, "storyState": "IN_PROGRESS",
        "sprintId": {sprint:S1}}]
      """
