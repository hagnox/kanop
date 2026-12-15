Feature: Global search API

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "bob" exists
    And the user "out" exists
    And the administrator "admin" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And a public project "PUB" owned by "bob"
    And a private project "SEC" owned by "bob"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login page" exists in project "KAN" created by "po" with state ESTIMATED
    And the story "Login page" is started in the sprint "S1"
    And the story "Fix the login redirect" exists in project "KAN" created by "po"
    And the story "Café menu" exists in project "KAN" created by "po"
    And the task "Write the login form" exists in the story "Login page" with state TODO and estimation 3
    And the feature "Login and accounts" exists in project "KAN"
    And the story "Login for visitors" exists in project "PUB" created by "bob"
    And the story "Login secret plan" exists in project "SEC" created by "bob"
    And the task "Secret login task" exists in the story "Login secret plan" with state TODO and estimation 1
    And the feature "Secret login feature" exists in project "SEC"
    And the doc page "Login guide" exists in project "KAN"
    And the doc page "Secret login runbook" exists in project "SEC"

  Scenario Outline: Every role of a private project finds its items and the public ones, never another private project
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/search?q=login"
    Then the response status is 200
    And the response field "$.stories.items" has 3 items
    And the response field "$.tasks.items" has 1 items
    And the response field "$.tasks.items[0].name" is "Write the login form"
    And the response field "$.features.items" has 1 items
    And the response field "$.features.items[0].name" is "Login and accounts"
    And the response field "$.features.items[0].reference" is "KAN-F1"
    And the response field "$.pages.items" has 1 items
    And the response field "$.pages.items[0].name" is "Login guide"
    And the response body does not contain "SEC"
    And the response body does not contain "Secret"

    Examples:
      | user  |
      | alice |
      | po    |
      | sm    |
      | tm    |
      | sh    |

  Scenario: A user outside the private projects only finds the public ones
    Given the client is logged in as "out"
    When the client calls GET "/api/v1/search?q=login"
    Then the response status is 200
    And the response body matches
      """
      {"stories": {"items": [{"name": "Login for visitors", "projectKey": "PUB", "reference": "PUB-1"}], "more": false},
       "tasks": {"items": [], "more": false},
       "features": {"items": [], "more": false},
       "pages": {"items": [], "more": false}}
      """

  Scenario: An administrator searches every project, as for the other reads
    Given the client is logged in as "admin"
    When the client calls GET "/api/v1/search?q=login"
    Then the response status is 200
    And the response field "$.stories.items" has 4 items
    And the response field "$.tasks.items" has 2 items
    And the response field "$.features.items" has 2 items
    And the response field "$.pages.items" has 2 items

  Scenario: Names starting with the query come first, then the newest
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/search?q=login"
    Then the response field "$.stories.items[0].name" is "Login for visitors"
    And the response field "$.stories.items[1].name" is "Login page"
    And the response field "$.stories.items[2].name" is "Fix the login redirect"

  Scenario: A story reference finds that story with what its link needs
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/search?q=kan-1"
    Then the response status is 200
    And the response field "$.stories.items" has 1 items
    And the response field "$.stories.items[0].type" is "STORY"
    And the response field "$.stories.items[0].id" is the id "{story:Login page}"
    And the response field "$.stories.items[0].uid" is the number 1
    And the response field "$.stories.items[0].reference" is "KAN-1"
    And the response field "$.stories.items[0].name" is "Login page"
    And the response field "$.stories.items[0].state" is "IN_PROGRESS"
    And the response field "$.stories.items[0].projectId" is the id "{project:KAN}"
    And the response field "$.stories.items[0].projectKey" is "KAN"
    And the response field "$.stories.items[0].projectType" is "SCRUM"
    And the response field "$.tasks.items" has 0 items
    And the response field "$.features.items" has 0 items

  Scenario: A task reference finds that task with its story and sprint
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/search?q=KAN-T1"
    Then the response field "$.stories.items" has 0 items
    And the response field "$.tasks.items" has 1 items
    And the response field "$.tasks.items[0].type" is "TASK"
    And the response field "$.tasks.items[0].reference" is "KAN-T1"
    And the response field "$.tasks.items[0].state" is "TODO"
    And the response field "$.tasks.items[0].storyId" is the id "{story:Login page}"
    And the response field "$.tasks.items[0].storyState" is "IN_PROGRESS"
    And the response field "$.tasks.items[0].sprintId" is the id "{sprint:S1}"

  Scenario: A reference to a private project of others answers like an unknown project
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/search?q=SEC-1"
    Then the response status is 200
    And the response body matches
      """
      {"stories": {"items": [], "more": false}, "tasks": {"items": [], "more": false},
       "features": {"items": [], "more": false}, "pages": {"items": [], "more": false}}
      """
    When the client calls GET "/api/v1/search?q=NOPE-1"
    Then the response status is 200
    And the response body matches
      """
      {"stories": {"items": [], "more": false}, "tasks": {"items": [], "more": false},
       "features": {"items": [], "more": false}, "pages": {"items": [], "more": false}}
      """
    When the client calls GET "/api/v1/search?q=SEC-T1"
    Then the response field "$.tasks.items" has 0 items
    When the client calls GET "/api/v1/search?q=SEC-D1"
    Then the response field "$.pages.items" has 0 items
    When the client calls GET "/api/v1/search?q=SEC-F1"
    Then the response field "$.features.items" has 0 items
    Given the client is logged in as "admin"
    When the client calls GET "/api/v1/search?q=SEC-1"
    Then the response field "$.stories.items[0].name" is "Login secret plan"

  Scenario: A feature reference finds that feature with its reference
    Given the client is logged in as "sh"
    When the client calls GET "/api/v1/search?q=kan-f1"
    Then the response status is 200
    And the response field "$.features.items" has 1 items
    And the response field "$.features.items[0].type" is "FEATURE"
    And the response field "$.features.items[0].id" is the id "{feature:Login and accounts}"
    And the response field "$.features.items[0].uid" is the number 1
    And the response field "$.features.items[0].reference" is "KAN-F1"
    And the response field "$.features.items[0].name" is "Login and accounts"
    And the response field "$.stories.items" has 0 items
    And the response field "$.tasks.items" has 0 items
    And the response field "$.pages.items" has 0 items
    When the client calls GET "/api/v1/search?q=KAN-F9"
    Then the response field "$.features.items" has 0 items

  Scenario: A page reference finds that page with what its link needs
    Given the client is logged in as "sh"
    When the client calls GET "/api/v1/search?q=kan-d1"
    Then the response status is 200
    And the response field "$.pages.items" has 1 items
    And the response field "$.pages.items[0].type" is "DOC_PAGE"
    And the response field "$.pages.items[0].id" is the id "{page:Login guide}"
    And the response field "$.pages.items[0].uid" is the number 1
    And the response field "$.pages.items[0].reference" is "KAN-D1"
    And the response field "$.pages.items[0].name" is "Login guide"
    And the response field "$.pages.items[0].projectId" is the id "{project:KAN}"
    And the response field "$.pages.items[0].projectKey" is "KAN"
    And the response field "$.pages.items[0].projectType" is "SCRUM"
    And the response field "$.stories.items" has 0 items
    And the response field "$.tasks.items" has 0 items
    When the client calls GET "/api/v1/search?q=KAN-D9"
    Then the response field "$.pages.items" has 0 items

  Scenario: A page is found by the words of its title or of its body, ignoring case and accents
    Given the doc page "Notes on deployment" exists in project "KAN"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages" with body
      """
      {"title": "Architecture", "body": "# Architecture\n\nThe services, the queues and the stores are described in the sections below, one per component, with their owners, their limits and the incidents that shaped them over the years. Read this before changing any of them.\n\nThe deployment runs on Kubernètes with one namespace per environment."}
      """
    Then the response status is 201
    When the client calls GET "/api/v1/search?q=KUBERNETES namespace"
    Then the response field "$.pages.items" has 1 items
    And the response field "$.pages.items[0].name" is "Architecture"
    When the client calls GET "/api/v1/search?q=deployment"
    Then the response field "$.pages.items" has 2 items
    And the response field "$.pages.items[0].name" is "Notes on deployment"
    And the response field "$.pages.items[1].name" is "Architecture"
    When the client calls GET "/api/v1/search?q=architecture kubernetes"
    Then the response field "$.pages.items" has 1 items
    When the client calls GET "/api/v1/search?q=architecture missing"
    Then the response field "$.pages.items" has 0 items
    When the client calls GET "/api/v1/search?q=runbook"
    Then the response field "$.pages.items" has 0 items

  Scenario: A word only in a description or a page body finds the item, with a short plain-text excerpt around it
    Given the story "Login page" has the description "As a visitor I want to sign in with **Keycloak** so that one account is enough."
    And the task "Write the login form" has the description "Reuse the <b>keycloak</b> theme"
    And the feature "Login and accounts" has the description "Single sign-on through Keycloak and SAML"
    And the story "Login secret plan" has the description "Move the secret accounts to Keycloak"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages" with body
      """
      {"title": "Identity", "body": "# Identity\n\nThe services of the platform authenticate their users through one provider, configured once per environment by the operators. The provider is **Keycloak**, with one realm per customer and a [theme](https://example.com/theme) of our own; the older LDAP directory is only read during the migration and is removed next year."}
      """
    Then the response status is 201
    When the client calls GET "/api/v1/search?q=KEYCLOAK"
    Then the response status is 200
    And the response field "$.stories.items" has 1 items
    And the response field "$.stories.items[0].name" is "Login page"
    And the response field "$.stories.items[0].excerpt" is "As a visitor I want to sign in with Keycloak so that one account is enough."
    And the response field "$.tasks.items" has 1 items
    And the response field "$.tasks.items[0].excerpt" is "Reuse the keycloak theme"
    And the response field "$.features.items" has 1 items
    And the response field "$.features.items[0].excerpt" is "Single sign-on through Keycloak and SAML"
    And the response field "$.pages.items" has 1 items
    And the response field "$.pages.items[0].name" is "Identity"
    And the response field "$.pages.items[0].excerpt" is "…once per environment by the operators. The provider is Keycloak, with one realm per customer and a theme of our own; the older LDAP directory is only read during the migration and…"
    And the response body does not contain "secret"
    When the client calls GET "/api/v1/search?q=visitor sign"
    Then the response field "$.stories.items" has 1 items
    And the response field "$.stories.items[0].excerpt" is "As a visitor I want to sign in with Keycloak so that one account is enough."
    When the client calls GET "/api/v1/search?q=visitors"
    Then the response field "$.stories.items[0].name" is "Login for visitors"
    And the response field "$.stories.items[0].excerpt" is null
    When the client calls GET "/api/v1/search?q=example.com"
    Then the response field "$.pages.items" has 1 items
    And the response field "$.pages.items[0].excerpt" is null

  Scenario: A word found only in a fenced code block, Mermaid included, gives a plain-text excerpt around it
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages" with body
      """
      {"title": "Order flow", "body": "# Order flow\n\nThe order goes through three steps.\n\n```mermaid\nflowchart LR\n  Basket --> Payment\n  Payment --> Invoice\n```\n"}
      """
    Then the response status is 201
    When the client calls POST "/api/v1/projects/{project:KAN}/docs/pages" with body
      """
      {"title": "Ledger code", "body": "Books are kept in memory.\n\n~~~java\nMap<String, Ledger> books = new HashMap<>();\n~~~\n\n```html\n<script>render(books)</script>\n```"}
      """
    Then the response status is 201
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Checkout", "type": "USER_STORY", "description": "As a buyer I pay once.\n\n```sequenceDiagram\nBuyer->>Shop: pay with Zorblax\n```"}
      """
    Then the response status is 201
    When the client calls GET "/api/v1/search?q=mermaid"
    Then the response field "$.pages.items" has 1 items
    And the response field "$.pages.items[0].excerpt" is "Order flow The order goes through three steps. mermaid flowchart LR Basket --> Payment Payment --> Invoice"
    When the client calls GET "/api/v1/search?q=invoice"
    Then the response field "$.pages.items[0].excerpt" is "…steps. mermaid flowchart LR Basket --> Payment Payment --> Invoice"
    When the client calls GET "/api/v1/search?q=ledger"
    Then the response field "$.pages.items" has 1 items
    And the response field "$.pages.items[0].name" is "Ledger code"
    And the response field "$.pages.items[0].excerpt" is "Books are kept in memory. java Map String, Ledger books = new HashMap<>(); html script render(books) script"
    When the client calls GET "/api/v1/search?q=render"
    Then the response field "$.pages.items[0].excerpt" is "…Map String, Ledger books = new HashMap<>(); html script render(books) script"
    And the response body does not contain "<script"
    When the client calls GET "/api/v1/search?q=zorblax"
    Then the response field "$.stories.items" has 1 items
    And the response field "$.stories.items[0].excerpt" is "…a buyer I pay once. sequenceDiagram Buyer->>Shop: pay with Zorblax"

  Scenario: Page bodies full of unclosed marks are searched quickly, with a correct excerpt
    Given 20 doc pages titled "Hostile" in project "KAN" hold "<a" repeated to 512 KiB then " Zorblax at the end"
    And the client is logged in as "po"
    When the client calls GET "/api/v1/search?q=zorblax&type=DOC_PAGE&limit=20" and the answer takes less than 1000 ms
    Then the response status is 200
    And the response field "$.pages.items" has 20 items
    And the response field "$.pages.items[0].excerpt" is "…Zorblax at the end"
    And the response field "$.pages.items[19].excerpt" is "…Zorblax at the end"

  Scenario Outline: No one finds an item of a project they cannot read, nor its excerpt
    Given the story "Login secret plan" has the description "Move the accounts to Zanzibar"
    And the task "Secret login task" has the description "Zanzibar import"
    And the feature "Secret login feature" has the description "Zanzibar"
    And the doc page "Secret login runbook" of project "SEC" is saved by "bob" with the body "Zanzibar runbook"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/search?q=zanzibar"
    Then the response status is 200
    And the response body matches
      """
      {"stories": {"items": [], "more": false}, "tasks": {"items": [], "more": false},
       "features": {"items": [], "more": false}, "pages": {"items": [], "more": false}}
      """
    When the client calls GET "/api/v1/search?q=login&projectId={project:SEC}"
    Then the response status is 200
    And the response body does not contain "Secret"

    Examples:
      | user  |
      | alice |
      | po    |
      | sm    |
      | tm    |
      | sh    |
      | out   |

  Scenario: An administrator finds the items of a private project with their excerpts
    Given the story "Login secret plan" has the description "Move the accounts to Zanzibar"
    And the client is logged in as "admin"
    When the client calls GET "/api/v1/search?q=zanzibar"
    Then the response field "$.stories.items" has 1 items
    And the response field "$.stories.items[0].excerpt" is "Move the accounts to Zanzibar"

  Scenario: The results can be limited to one project and to some types
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/search?q=login&projectId={project:PUB}"
    Then the response status is 200
    And the response field "$.stories.items" has 1 items
    And the response field "$.stories.items[0].name" is "Login for visitors"
    And the response field "$.tasks.items" has 0 items
    And the response field "$.pages.items" has 0 items
    When the client calls GET "/api/v1/search?q=login&projectKey=kan"
    Then the response field "$.stories.items" has 2 items
    And the response field "$.pages.items" has 1 items
    When the client calls GET "/api/v1/search?q=login&type=TASK&type=DOC_PAGE"
    Then the response field "$.stories.items" has 0 items
    And the response field "$.features.items" has 0 items
    And the response field "$.tasks.items" has 1 items
    And the response field "$.pages.items" has 1 items
    When the client calls GET "/api/v1/search?q=login&type=FEATURE&projectId={project:KAN}"
    Then the response field "$.features.items" has 1 items
    And the response field "$.stories.items" has 0 items
    When the client calls GET "/api/v1/search?q=login&projectId=999999"
    Then the response status is 200
    And the response field "$.stories.items" has 0 items
    When the client calls GET "/api/v1/search?q=login&type=EPIC"
    Then the response status is 400

  Scenario: Results are paged past the first twenty
    Given 25 stories named "Report" exist in project "KAN" created by "po"
    And the client is logged in as "po"
    When the client calls GET "/api/v1/search?q=report&limit=20"
    Then the response field "$.stories.items" has 20 items
    And the response field "$.stories.more" is true
    And the response field "$.stories.items[0].name" is "Report 25"
    When the client calls GET "/api/v1/search?q=report&limit=20&page=1"
    Then the response status is 200
    And the response field "$.stories.items" has 5 items
    And the response field "$.stories.more" is false
    And the response field "$.stories.items[0].name" is "Report 5"
    When the client calls GET "/api/v1/search?q=report&limit=10&page=2&type=STORY"
    Then the response field "$.stories.items" has 5 items
    And the response field "$.stories.items[4].name" is "Report 1"
    When the client calls GET "/api/v1/search?q=report&page=-1"
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario: Words match in any order, ignoring case and accents
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/search?q=MENU cafe"
    Then the response field "$.stories.items" has 1 items
    And the response field "$.stories.items[0].name" is "Café menu"
    When the client calls GET "/api/v1/search?q=redirect login"
    Then the response field "$.stories.items" has 1 items
    And the response field "$.stories.items[0].name" is "Fix the login redirect"
    When the client calls GET "/api/v1/search?q=cafè"
    Then the response field "$.stories.items[0].name" is "Café menu"

  Scenario: Wildcards in the query match literally
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/search?q=__"
    Then the response status is 200
    And the response field "$.stories.items" has 0 items
    And the response field "$.tasks.items" has 0 items
    And the response field "$.features.items" has 0 items
    And the response field "$.pages.items" has 0 items

  Scenario: Each type is capped and says when more items matched
    Given the story "Report one" exists in project "KAN" created by "po"
    And the story "Report two" exists in project "KAN" created by "po"
    And the story "Report three" exists in project "KAN" created by "po"
    And the story "Report four" exists in project "KAN" created by "po"
    And the story "Report five" exists in project "KAN" created by "po"
    And the story "Report six" exists in project "KAN" created by "po"
    And the client is logged in as "po"
    When the client calls GET "/api/v1/search?q=report"
    Then the response status is 200
    And the response field "$.stories.items" has 5 items
    And the response field "$.stories.more" is true
    And the response field "$.stories.items[0].name" is "Report six"
    And the response field "$.tasks.more" is false
    When the client calls GET "/api/v1/search?q=report&limit=6"
    Then the response field "$.stories.items" has 6 items
    And the response field "$.stories.more" is false
    When the client calls GET "/api/v1/search?q=report&limit=20"
    Then the response status is 200
    When the client calls GET "/api/v1/search?q=report&limit=21"
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"
    When the client calls GET "/api/v1/search?q=report&limit=0"
    Then the response status is 400

  Scenario Outline: A query too short or too long is refused
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/search<query>"
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

    Examples:
      | query                                                                                                         |
      |                                                                                                               |
      | ?q=a                                                                                                          |
      | ?q= a                                                                                                         |
      | ?q=12345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901 |

  Scenario: An anonymous call is refused
    When the client calls GET "/api/v1/search?q=login"
    Then the response status is 401

  Scenario: A hit gives the tags of its item
    Given the project "KAN" has the tags "Auth, UX"
    And the story "Login page" is tagged "UX, Auth"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/search?q=page"
    Then the response status is 200
    And the response field "$.stories.items[0].name" is "Login page"
    And the response field "$.stories.items[0].tags" has 2 items
    And the response field "$.stories.items[0].tags[0]" is "Auth"
    And the response field "$.stories.items[0].tags[1]" is "UX"

  Scenario: A search that runs past the time limit stops with a clear error
    Given the limit search-timeout is "PT0S"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/search?q=login"
    Then the response status is 503
    And the response field "$.code" is "SEARCH_TIMEOUT"
