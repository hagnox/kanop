@docs @doc-spaces
Feature: References between project pages and space pages, backlinks and search
  A project page may cite a page of a documentation space (ARCH-D1) and a space page may cite project items. A
  reference resolves, a backlink shows and a search finds a page only for those who read its project or its space:
  the others see plain text and nothing more.

  Background:
    Given the user "alice" exists
    And the user "rita" exists
    And the user "kim" exists
    And the project "KAN" exists with owner "alice"
    And "rita" is TEAM_MEMBER of project "KAN"
    And "kim" is TEAM_MEMBER of project "KAN"
    And the story "Login" exists in project "KAN" created by "alice"
    And the documentation space "ARCH" exists
    And "rita" is READER of documentation space "ARCH"
    And the doc page "Overview" exists in documentation space "ARCH"
    And the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "alice" with the body "See ARCH-D1 and KAN-1."

  Scenario: A project page citing a space page links it for a reader of the space and not for the others
    Given the client is logged in as "rita"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response status is 200
    And the response field "$.references" has 2 items
    And the response field "$.references[0].reference" is "ARCH-D1"
    And the response field "$.references[0].type" is "DOC_PAGE"
    And the response field "$.references[0].name" is "Overview"
    And the response field "$.references[0].spaceId" is the id "{space:ARCH}"
    And the response field "$.references[0].projectId" is null
    Given the client is logged in as "kim"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response status is 200
    And the response field "$.references" has 1 items
    And the response field "$.references[0].reference" is "KAN-1"

  Scenario: References typed in a space page resolve for its readers
    Given the client is logged in as "rita"
    When the client calls POST "/api/v1/doc-spaces/{space:ARCH}/references/resolve" with body
      """
      {"references": ["KAN-1", "ARCH-D1", "ARCH-1", "ARCH-D9"]}
      """
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[0].reference" is "KAN-1"
    And the response field "$[1].reference" is "ARCH-D1"
    Given the client is logged in as "kim"
    When the client calls POST "/api/v1/doc-spaces/{space:ARCH}/references/resolve" with body
      """
      {"references": ["KAN-1"]}
      """
    Then the response status is 404

  Scenario: A space page citing a story is a backlink of the story for the readers of the space only
    Given the user "will" exists
    And "will" is WRITER of documentation space "ARCH"
    And the client is logged in as "will"
    When the client calls PUT "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}" with body
      """
      {"title": "Overview", "body": "Login flow: KAN-1", "baseVersion": 1}
      """
    Then the response status is 200
    Given the client is logged in as "rita"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/doc-pages"
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[0].reference" is "KAN-D1"
    And the response field "$[1].reference" is "ARCH-D1"
    And the response field "$[1].spaceKey" is "ARCH"
    And the response field "$[1].spaceId" is the id "{space:ARCH}"
    And the response field "$[1].projectId" is null
    Given the client is logged in as "kim"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/doc-pages"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].reference" is "KAN-D1"

  Scenario: The search finds space pages for their readers only
    Given the client is logged in as "rita"
    When the client calls GET "/api/v1/search?q=overview"
    Then the response status is 200
    And the response field "$.pages.items" has 1 items
    And the response field "$.pages.items[0].reference" is "ARCH-D1"
    And the response field "$.pages.items[0].spaceKey" is "ARCH"
    And the response field "$.pages.items[0].spaceName" is "Space ARCH"
    And the response field "$.pages.items[0].projectId" is null
    When the client calls GET "/api/v1/search?q=ARCH-D1"
    Then the response status is 200
    And the response field "$.pages.items[0].reference" is "ARCH-D1"
    And the response field "$.pages.items[1].reference" is "KAN-D1"
    When the client calls GET "/api/v1/search?q=guide"
    Then the response field "$.pages.items" has 1 items
    And the response field "$.pages.items[0].projectKey" is "KAN"
    When the client calls GET "/api/v1/search?q=overview&projectId={project:KAN}"
    Then the response field "$.pages.items" has 0 items
    Given the client is logged in as "kim"
    When the client calls GET "/api/v1/search?q=overview"
    Then the response field "$.pages.items" has 0 items
