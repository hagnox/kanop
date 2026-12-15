@mcp
Feature: MCP search tool

  Background:
    Given the user "alice" exists
    And the user "tm" exists
    And the user "bob" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KAN"
    And a public project "PUB" owned by "bob"
    And a private project "SEC" owned by "bob"
    And the story "Login page" exists in project "KAN" created by "alice"
    And the task "Write the login form" exists in the story "Login page" with state TODO and estimation 3
    And the feature "Login and accounts" exists in project "KAN"
    And the story "Login for visitors" exists in project "PUB" created by "bob"
    And the story "Login secret plan" exists in project "SEC" created by "bob"
    And the feature "Secret login feature" exists in project "SEC"
    And the doc page "Login guide" exists in project "KAN"
    And the doc page "Secret login runbook" exists in project "SEC"

  Scenario: The search tool is listed as read only
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP method "tools/list"
    Then the MCP tool list contains
      | search_items |
    And the MCP tool "search_items" is not marked destructive
    And the MCP tool "search_items" has the parameters "query,limit,page,projectKey,types"

  Scenario: A member finds the items of the project and the public ones, never another private project
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "search_items" with arguments
      """
      {"query": "LOGIN"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.stories.items.length()" is "2"
    And the MCP tool result field "$.stories.items[0].reference" is "PUB-1"
    And the MCP tool result field "$.stories.items[1].reference" is "KAN-1"
    And the MCP tool result field "$.tasks.items[0].reference" is "KAN-T1"
    And the MCP tool result field "$.tasks.items[0].storyId" is "{story:Login page}"
    And the MCP tool result field "$.features.items[0].name" is "Login and accounts"
    And the MCP tool result field "$.features.items[0].state" is "TODO"
    And the MCP tool result field "$.pages.items.length()" is "1"
    And the MCP tool result field "$.pages.items[0].reference" is "KAN-D1"
    And the MCP tool result field "$.pages.items[0].name" is "Login guide"
    And the MCP tool result body does not contain "SEC"
    And the MCP tool result body does not contain "Secret"

  Scenario: A user outside the private projects only finds the public items
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "search_items" with arguments
      """
      {"query": "login"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.stories.items.length()" is "1"
    And the MCP tool result field "$.stories.items[0].projectKey" is "PUB"
    And the MCP tool result field "$.tasks.items.length()" is "0"
    And the MCP tool result field "$.features.items.length()" is "0"
    And the MCP tool result field "$.pages.items.length()" is "0"
    When the client calls the MCP tool "search_items" with arguments
      """
      {"query": "KAN-1"}
      """
    Then the MCP tool result field "$.stories.items.length()" is "0"
    When the client calls the MCP tool "search_items" with arguments
      """
      {"query": "KAN-D1"}
      """
    Then the MCP tool result field "$.pages.items.length()" is "0"

  Scenario: A bare number finds the items with that uid in every readable project
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "search_items" with arguments
      """
      {"query": "#1"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.stories.items.length()" is "2"
    And the MCP tool result field "$.tasks.items.length()" is "1"
    And the MCP tool result field "$.features.items.length()" is "1"
    And the MCP tool result field "$.pages.items.length()" is "1"
    And the MCP tool result body does not contain "Secret"

  Scenario: A page reference finds that page
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "search_items" with arguments
      """
      {"query": "kan-d1"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.pages.items.length()" is "1"
    And the MCP tool result field "$.pages.items[0].type" is "DOC_PAGE"
    And the MCP tool result field "$.pages.items[0].id" is "{page:Login guide}"
    And the MCP tool result field "$.stories.items.length()" is "0"

  Scenario: The limit caps every type
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "search_items" with arguments
      """
      {"query": "login", "limit": 1}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.stories.items.length()" is "1"
    And the MCP tool result field "$.stories.more" is "true"
    And the MCP tool result field "$.tasks.more" is "false"

  Scenario: A word of a description is found with its excerpt, within one project and some types
    Given the story "Login page" has the description "The visitor signs in with Keycloak"
    And the story "Login for visitors" has the description "Keycloak for the public site"
    And the story "Login secret plan" has the description "Keycloak for the secret site"
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "search_items" with arguments
      """
      {"query": "keycloak", "projectKey": "KAN", "types": ["STORY", "DOC_PAGE"]}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.stories.items.length()" is "1"
    And the MCP tool result field "$.stories.items[0].reference" is "KAN-1"
    And the MCP tool result field "$.stories.items[0].excerpt" is "The visitor signs in with Keycloak"
    And the MCP tool result field "$.pages.items.length()" is "0"
    And the MCP tool result field "$.tasks.items.length()" is "0"
    When the client calls the MCP tool "search_items" with arguments
      """
      {"query": "keycloak", "limit": 1}
      """
    Then the MCP tool result field "$.stories.items.length()" is "1"
    And the MCP tool result field "$.stories.items[0].reference" is "PUB-1"
    And the MCP tool result field "$.stories.more" is "true"
    When the client calls the MCP tool "search_items" with arguments
      """
      {"query": "keycloak", "limit": 1, "page": 1}
      """
    Then the MCP tool result field "$.stories.items.length()" is "1"
    And the MCP tool result field "$.stories.items[0].reference" is "KAN-1"
    And the MCP tool result field "$.stories.more" is "false"
    When the client calls the MCP tool "search_items" with arguments
      """
      {"query": "keycloak", "projectKey": "SEC"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.stories.items.length()" is "0"
    And the MCP tool result body does not contain "secret"

  Scenario Outline: An invalid query or limit fails
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "search_items" with arguments
      """
      <arguments>
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

    Examples:
      | arguments                          |
      | {"query": "a"}                     |
      | {"query": "  "}                    |
      | {"query": "login", "limit": 21}    |
      | {"query": "login", "page": -1}     |

  Scenario: A call without token is rejected
    When the client calls the MCP tool "search_items" with arguments
      """
      {"query": "login"}
      """
    Then the response status is 401
