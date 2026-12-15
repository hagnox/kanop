@docs @doc-spaces
Feature: Documentation spaces API
  A documentation space holds pages that belong to no project. Its members read them (READER), write them
  (WRITER) or also manage the space and its members (MANAGER); administrators create spaces. Outside the space,
  nothing of it shows: 404, nothing in the search, no event.

  Background:
    Given the user "rita" exists
    And the user "will" exists
    And the user "mona" exists
    And the user "out" exists
    And the administrator "root" exists
    And the documentation space "ARCH" exists
    And "rita" is READER of documentation space "ARCH"
    And "will" is WRITER of documentation space "ARCH"
    And "mona" is MANAGER of documentation space "ARCH"
    And the doc page "Overview" exists in documentation space "ARCH"

  Scenario: A reader reads the pages but cannot write them
    Given the client is logged in as "rita"
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}"
    Then the response status is 200
    And the response field "$.key" is "ARCH"
    And the response field "$.role" is "READER"
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/pages"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].reference" is "ARCH-D1"
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}"
    Then the response status is 200
    And the response field "$.body" is "Body of Overview"
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}/versions"
    Then the response status is 200
    And the response field "$" has 1 items
    When the client calls POST "/api/v1/doc-spaces/{space:ARCH}/pages" with body
      """
      {"title": "Mine"}
      """
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"
    When the client calls PUT "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}" with body
      """
      {"title": "Overview", "body": "Changed", "baseVersion": 1}
      """
    Then the response status is 403
    When the client calls POST "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}/move" with body
      """
      {"rank": 1}
      """
    Then the response status is 403
    When the client calls DELETE "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}"
    Then the response status is 403
    When the client calls PUT "/api/v1/doc-spaces/{space:ARCH}/members/{user:out}" with body
      """
      {"role": "READER"}
      """
    Then the response status is 403

  Scenario Outline: Only the members and the administrators reach a space
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}"
    Then the response status is <read>
    When the client calls POST "/api/v1/doc-spaces/{space:ARCH}/pages" with body
      """
      {"title": "New page"}
      """
    Then the response status is <write>

    Examples:
      | user | read | write |
      | rita | 200  | 403   |
      | will | 200  | 201   |
      | mona | 200  | 201   |
      | root | 200  | 201   |
      | out  | 404  | 404   |

  Scenario: An outsider learns nothing of a space, through REST, the search or the event stream
    Given "out" opens an event stream
    And the client is logged in as "out"
    When the client calls GET "/api/v1/doc-spaces"
    Then the response status is 200
    And the response field "$" has 0 items
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}"
    Then the response status is 404
    And the response field "$.code" is "DOC_SPACE_NOT_FOUND"
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/members"
    Then the response status is 404
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/pages"
    Then the response status is 404
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}/versions"
    Then the response status is 404
    When the client calls PUT "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}" with body
      """
      {"title": "Overview", "body": "Changed", "baseVersion": 1}
      """
    Then the response status is 404
    And the response field "$.code" is "DOC_SPACE_NOT_FOUND"
    When the client calls GET "/api/v1/search?q=overview"
    Then the response status is 200
    And the response field "$.pages.items" has 0 items
    When the client calls GET "/api/v1/search?q=ARCH-D1"
    Then the response status is 200
    And the response field "$.pages.items" has 0 items
    Given the client is logged in as "will"
    When the client calls PUT "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}" with body
      """
      {"title": "Overview", "body": "Changed", "baseVersion": 1}
      """
    Then the response status is 200
    And the event stream of "out" receives no event

  Scenario: A writer creates, moves and edits a page, the readers follow it live
    Given "rita" opens an event stream
    And the client is logged in as "will"
    When the client calls POST "/api/v1/doc-spaces/{space:ARCH}/pages" with body
      """
      {"title": "Decisions", "body": "First"}
      """
    Then the response status is 201
    And the response field "$.reference" is "ARCH-D2"
    And the response field "$.version" is the number 1
    And the event stream of "rita" receives "docPage.created" with
      | $.entity     | docPage           |
      | $.spaceId    | {space:ARCH}      |
      | $.projectId  | null              |
      | $.id         | {page:Decisions}  |
      | $.item.title | Decisions         |
    When the client calls POST "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Decisions}/move" with body
      """
      {"parentId": {page:Overview}, "rank": 1}
      """
    Then the response status is 200
    And the response field "$.parentId" is the id "{page:Overview}"
    And the event stream of "rita" receives "docPage.moved"
    When the client calls PUT "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Decisions}" with body
      """
      {"title": "Decisions", "body": "Second", "baseVersion": 1}
      """
    Then the response status is 200
    And the response field "$.version" is the number 2
    And the event stream of "rita" receives "docPage.updated"
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Decisions}/versions"
    Then the response field "$" has 2 items
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Decisions}"
    Then the response field "$.version" is the number 2
    And the response field "$.body" is "Second"
    When the client calls PUT "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Decisions}" with body
      """
      {"title": "Decisions", "body": "Stale", "baseVersion": 1}
      """
    Then the response status is 409
    And the response field "$.code" is "DOC_PAGE_CONFLICT"
    When the client calls DELETE "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}"
    Then the response status is 204
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/pages"
    Then the response field "$" has 0 items

  Scenario: A page of a space is not reached through a project, nor a project page through a space
    Given the user "alice" exists
    And the project "KAN" exists with owner "alice"
    And the doc page "Guide" exists in project "KAN"
    And "alice" is WRITER of documentation space "ARCH"
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages/{page:Overview}"
    Then the response status is 404
    And the response field "$.code" is "DOC_PAGE_NOT_FOUND"
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Guide}"
    Then the response status is 404
    And the response field "$.code" is "DOC_PAGE_NOT_FOUND"
    When the client calls POST "/api/v1/doc-spaces/{space:ARCH}/pages" with body
      """
      {"title": "Child", "parentId": {page:Guide}}
      """
    Then the response status is 404
    When the client calls GET "/api/v1/projects/{project:KAN}/docs/pages"
    Then the response field "$" has 1 items
    And the response field "$[0].reference" is "KAN-D1"

  Scenario: A space key cannot be a project key, and the other way round
    Given the user "alice" exists
    And the project "KAN" exists with owner "alice"
    And the client is logged in as "root"
    When the client calls POST "/api/v1/doc-spaces" with body
      """
      {"key": "KAN", "name": "Clashes with a project"}
      """
    Then the response status is 409
    And the response field "$.code" is "DOC_SPACE_KEY_TAKEN"
    When the client calls POST "/api/v1/doc-spaces" with body
      """
      {"key": "ARCH", "name": "Clashes with a space"}
      """
    Then the response status is 409
    And the response field "$.code" is "DOC_SPACE_KEY_TAKEN"
    When the client calls POST "/api/v1/projects" with body
      """
      {"pkey": "ARCH", "name": "Clashes with a space", "startDate": "2030-01-01", "privateProject": true}
      """
    Then the response status is 409
    And the response field "$.code" is "PROJECT_KEY_TAKEN"
    When the client calls POST "/api/v1/doc-spaces" with body
      """
      {"key": "ops", "name": "Lower case"}
      """
    Then the response status is 400

  Scenario: An administrator creates a space and becomes its manager; other users cannot
    Given the client is logged in as "mona"
    When the client calls POST "/api/v1/doc-spaces" with body
      """
      {"key": "OPS", "name": "Operations"}
      """
    Then the response status is 403
    Given the client is logged in as "root"
    When the client calls POST "/api/v1/doc-spaces" with body
      """
      {"key": "OPS", "name": "Operations"}
      """
    Then the response status is 201
    And the response field "$.key" is "OPS"
    And the response field "$.role" is "MANAGER"
    When the client calls GET "/api/v1/doc-spaces"
    Then the response field "$" has 2 items
    And the response field "$[0].key" is "ARCH"
    And the response field "$[0].role" is null
    And the response field "$[1].role" is "MANAGER"

  Scenario: A manager chooses the members, renames and deletes the space, and always keeps a manager
    Given "out" opens an event stream
    And the client is logged in as "mona"
    When the client calls PUT "/api/v1/doc-spaces/{space:ARCH}/members/{user:out}" with body
      """
      {"role": "READER"}
      """
    Then the response status is 200
    And the response field "$.user.username" is "out"
    And the response field "$.role" is "READER"
    And the event stream of "out" receives "docSpaceMembership.changed" with
      | $.spaceId   | {space:ARCH} |
      | $.item.key  | ARCH         |
      | $.item.role | READER       |
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/members"
    Then the response field "$" has 4 items
    When the client calls PUT "/api/v1/doc-spaces/{space:ARCH}" with body
      """
      {"name": "Architecture"}
      """
    Then the response status is 200
    And the response field "$.name" is "Architecture"
    And the event stream of "out" receives "docSpace.updated"
    When the client calls PUT "/api/v1/doc-spaces/{space:ARCH}/members/{user:mona}" with body
      """
      {"role": "WRITER"}
      """
    Then the response status is 409
    And the response field "$.code" is "DOC_SPACE_LAST_MANAGER"
    When the client calls DELETE "/api/v1/doc-spaces/{space:ARCH}/members/{user:mona}"
    Then the response status is 409
    When the client calls DELETE "/api/v1/doc-spaces/{space:ARCH}/members/{user:rita}"
    Then the response status is 204
    When the client calls PUT "/api/v1/doc-spaces/{space:ARCH}/members/999999" with body
      """
      {"role": "READER"}
      """
    Then the response status is 404
    When the client calls DELETE "/api/v1/doc-spaces/{space:ARCH}"
    Then the response status is 204
    And the event stream of "out" receives "docSpaceMembership.changed" with
      | $.item | null |
    Given the client is logged in as "will"
    When the client calls GET "/api/v1/doc-spaces"
    Then the response field "$" has 0 items

  Scenario: A token limited to some projects reaches no space
    Given the user "alice" exists
    And the project "KAN" exists with owner "alice"
    And "alice" is MANAGER of documentation space "ARCH"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "kan only", "scopes": ["kanop.api"], "projectIds": [{project:KAN}]}
      """
    And the client uses the token of the last response as bearer
    And "alice" opens an event stream with the client credentials
    And the client calls GET "/api/v1/doc-spaces"
    Then the response status is 200
    And the response field "$" has 0 items
    When the client calls GET "/api/v1/doc-spaces/{space:ARCH}/pages"
    Then the response status is 404
    And the response field "$.code" is "DOC_SPACE_NOT_FOUND"
    Given the client no longer sends a bearer token
    And the client is logged in as "will"
    When the client calls PUT "/api/v1/doc-spaces/{space:ARCH}/pages/{page:Overview}" with body
      """
      {"title": "Overview", "body": "Changed", "baseVersion": 1}
      """
    Then the response status is 200
    And the event stream of "alice" receives no event

  Scenario: A read-only token reads a space but does not write it
    Given the client is logged in as "will"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "reader", "scopes": ["kanop.api"], "level": "READ"}
      """
    And the client uses the token of the last response as bearer
    And the client calls GET "/api/v1/doc-spaces/{space:ARCH}/pages"
    Then the response status is 200
    When the client calls POST "/api/v1/doc-spaces/{space:ARCH}/pages" with body
      """
      {"title": "Mine"}
      """
    Then the response status is 403
    And the response field "$.code" is "TOKEN_READ_ONLY"
