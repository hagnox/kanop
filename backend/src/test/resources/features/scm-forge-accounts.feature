Feature: Forge accounts of users

  A member links their account on a forge connection of a project (a GitHub login or a GitLab user, resolved to
  the forge's account id). The claim verifies nothing until the Product Owner or the Scrum Master of the project
  confirms it: they hold the connection's webhook secret, so they can already sign any delivery. Once confirmed,
  links from that account are attributed to the member even without an author e-mail.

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
    And the story "Login" exists in project "KAN" created by "po" with state ACCEPTED
    And the task "Login API" exists in the story "Login" with state TODO and estimation 3
    And the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-github-secret-0001"
    And the repository "octo-org/backend" is linked to the connection "GitHub"
    And the project "KAN" has a GITLAB connection "GitLab" with the webhook secret "whsec_dGVzdC1vbmx5LWdpdGxhYi1zaWduaW5nLWtleS0wMDAx"
    And the repository "kanop-group/frontend" is linked to the connection "GitLab"

  Scenario: A member links a GitHub login, which a Scrum Master confirms
    Given the forge answers 200 to GET "/api/v3/users/TM-GH" with
      """
      {"login": "tm-gh", "id": 1234567, "type": "User"}
      """
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/me/forge-accounts/{connection:KAN/GitHub}" with body
      """
      {"login": "TM-GH"}
      """
    Then the response status is 200
    And the response field "$.connectionId" is the id "{connection:KAN/GitHub}"
    And the response body matches
      """
      {"connectionName": "GitHub", "forge": "GITHUB", "projectKey": "KAN",
       "account": {"login": "tm-gh", "confirmed": false, "confirmedAt": null}}
      """
    When the client calls GET "/api/v1/me/forge-accounts"
    Then the response body matches
      """
      [{"connectionName": "GitHub", "account": {"login": "tm-gh", "confirmed": false}},
       {"connectionName": "GitLab", "forge": "GITLAB", "account": null}]
      """
    Given the client is logged in as "sm"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitHub}/accounts"
    Then the response status is 200
    And the response body matches
      """
      [{"login": "tm-gh", "user": {"username": "tm"}, "confirmed": false, "confirmedBy": null}]
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitHub}/accounts/{forgeAccount:tm-gh}/confirm"
    Then the response status is 200
    And the response field "$.confirmed" is true
    And the response field "$.confirmedBy.username" is "sm"
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/me/forge-accounts"
    Then the response field "$[0].account.confirmed" is true

  Scenario: A pull request from a confirmed GitHub account is verified
    Given "tm" has the GITHUB account "tm-gh" with id "1234567" on the connection "GitHub" confirmed by "sm"
    When GitHub sends the "pull_request" event "pull_request_opened.json" to the connection "GitHub" as delivery "gh-pr-1"
    And the forge deliveries are processed
    Then the story "Login" has the REVIEW link "7" by the user "tm"

  Scenario: A claimed account that nobody confirmed verifies nothing
    Given "tm" has the GITHUB account "tm-gh" with id "1234567" on the connection "GitHub"
    When GitHub sends the "pull_request" event "pull_request_opened.json" to the connection "GitHub" as delivery "gh-pr-1"
    And the forge deliveries are processed
    Then the story "Login" has the REVIEW link "7" without a matched author

  Scenario: A confirmed account matches by account id, not by login
    Given "tm" has the GITHUB account "tm-gh" with id "7654321" on the connection "GitHub" confirmed by "sm"
    When GitHub sends the "pull_request" event "pull_request_opened.json" to the connection "GitHub" as delivery "gh-pr-1"
    And the forge deliveries are processed
    Then the story "Login" has the REVIEW link "7" without a matched author

  Scenario: Branches created or pushed without commits by a confirmed account are verified
    Given "tm" has the GITHUB account "tm-gh" with id "1234567" on the connection "GitHub" confirmed by "sm"
    When GitHub sends the "create" event to the connection "GitHub" as delivery "gh-create-1" with the body
      """
      {"ref": "feature/KAN-1-login", "ref_type": "branch", "master_branch": "main",
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "tm-gh", "id": 1234567, "type": "User"}}
      """
    And GitHub sends the "push" event to the connection "GitHub" as delivery "gh-push-empty" with the body
      """
      {"ref": "refs/heads/KAN-T1-empty", "before": "0000000000000000000000000000000000000000",
       "after": "6113728f27ae82c7b1a177c8d03f9e96e0adf246", "created": true, "deleted": false, "commits": [],
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "pusher": {"name": "tm-gh", "email": "someone@example.org"},
       "sender": {"login": "tm-gh", "id": 1234567, "type": "User"}}
      """
    And the forge deliveries are processed
    Then the story "Login" has the BRANCH link "feature/KAN-1-login" by the user "tm"
    And the task "Login API" has the BRANCH link "KAN-T1-empty" by the user "tm"

  Scenario: Commits of a confirmed pusher are verified without a matching e-mail, others are not
    Given "tm" has the GITHUB account "tm-gh" with id "1234567" on the connection "GitHub" confirmed by "sm"
    When GitHub sends the "push" event to the connection "GitHub" as delivery "gh-push-noreply" with the body
      """
      {"ref": "refs/heads/main", "before": "6113728f27ae82c7b1a177c8d03f9e96e0adf246",
       "after": "0718293a4b5c6d7e8f901234567890abcdefe5f6", "created": false, "deleted": false,
       "commits": [
         {"id": "1111111111111111111111111111111111111111", "message": "KAN-1 Private address",
          "timestamp": "2026-11-10T08:15:00Z", "url": "https://github.com/octo-org/backend/commit/1111",
          "author": {"name": "Tom Member", "email": "1234567+tm-gh@users.noreply.github.com", "username": "tm-gh"}},
         {"id": "2222222222222222222222222222222222222222", "message": "KAN-1 Someone else",
          "timestamp": "2026-11-10T08:16:00Z", "url": "https://github.com/octo-org/backend/commit/2222",
          "author": {"name": "Olga Outsider", "email": "olga@example.org", "username": "olga-gh"}}],
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "pusher": {"name": "tm-gh", "email": "1234567+tm-gh@users.noreply.github.com"},
       "sender": {"login": "tm-gh", "id": 1234567, "type": "User"}}
      """
    And the forge deliveries are processed
    Then the story "Login" has the COMMIT link "1111111111111111111111111111111111111111" by the user "tm"
    And the story "Login" has the COMMIT link "2222222222222222222222222222222222222222" by the unmatched author "Olga Outsider"

  Scenario: A GitLab push whose pusher e-mail is hidden is verified through the confirmed GitLab user
    Given the forge answers 200 to GET "/api/v4/users" with
      """
      [{"id": 4, "username": "tm", "name": "Tom Member", "state": "active"}]
      """
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/me/forge-accounts/{connection:KAN/GitLab}" with body
      """
      {"login": "tm"}
      """
    Then the response status is 200
    And the response field "$.account.login" is "tm"
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitLab}/accounts/{forgeAccount:tm}/confirm"
    Then the response status is 200
    When GitLab sends "push_redacted.json" to the connection "GitLab" as delivery "gl-push-1" signed with its signing token
    And the forge deliveries are processed
    Then the task "Login API" has the BRANCH link "KAN-T1-api" by the user "tm"

  Scenario: A confirmed account of someone who left the project verifies nothing
    Given "tm" has the GITHUB account "tm-gh" with id "1234567" on the connection "GitHub" confirmed by "sm"
    And "tm" is no longer a member of project "KAN"
    When GitHub sends the "pull_request" event "pull_request_opened.json" to the connection "GitHub" as delivery "gh-pr-1"
    And the forge deliveries are processed
    Then the story "Login" has the REVIEW link "7" without a matched author

  Scenario Outline: A login the forge does not know is refused (<forge>)
    Given the forge answers <status> to GET "<path>" with
      """
      <body>
      """
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/me/forge-accounts/{connection:KAN/<forge>}" with body
      """
      {"login": "ghost"}
      """
    Then the response status is 422
    And the response field "$.code" is "SCM_FORGE_ACCOUNT_NOT_FOUND"

    Examples:
      | forge  | path                | status | body                     |
      | GitHub | /api/v3/users/ghost | 404    | {"message": "Not Found"} |
      | GitLab | /api/v4/users       | 200    | []                       |

  Scenario Outline: A malformed login is refused before the forge is called (<case>)
    Given the client is logged in as "tm"
    When the client calls PUT "/api/v1/me/forge-accounts/{connection:KAN/GitHub}" with body
      """
      {"login": "<login>"}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"
    And the forge received 0 GET "/api/v3/users/<login>"

    Examples:
      | case    | login       |
      | empty   |             |
      | a slash | tm/../admin |
      | a space | tm gh       |

  Scenario: An account already linked by another member is refused
    Given "tm" has the GITHUB account "tm-gh" with id "1234567" on the connection "GitHub"
    And the forge answers 200 to GET "/api/v3/users/tm-gh" with
      """
      {"login": "tm-gh", "id": 1234567, "type": "User"}
      """
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/me/forge-accounts/{connection:KAN/GitHub}" with body
      """
      {"login": "tm-gh"}
      """
    Then the response status is 409
    And the response field "$.code" is "SCM_FORGE_ACCOUNT_TAKEN"

  Scenario: Linking another login drops the confirmation
    Given "tm" has the GITHUB account "tm-gh" with id "1234567" on the connection "GitHub" confirmed by "sm"
    And the forge answers 200 to GET "/api/v3/users/tm-alt" with
      """
      {"login": "tm-alt", "id": 7777777, "type": "User"}
      """
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/me/forge-accounts/{connection:KAN/GitHub}" with body
      """
      {"login": "tm-alt"}
      """
    Then the response status is 200
    And the response field "$.account.login" is "tm-alt"
    And the response field "$.account.confirmed" is false

  Scenario: Members link accounts only on connections of their projects
    Given the client is logged in as "out"
    When the client calls PUT "/api/v1/me/forge-accounts/{connection:KAN/GitHub}" with body
      """
      {"login": "tm-gh"}
      """
    Then the response status is 404
    And the response field "$.code" is "SCM_CONNECTION_NOT_FOUND"
    When the client calls GET "/api/v1/me/forge-accounts"
    Then the response body matches
      """
      []
      """

  Scenario: Accounts cannot be linked in an archived project
    Given the project "KAN" is archived
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/me/forge-accounts/{connection:KAN/GitHub}" with body
      """
      {"login": "tm-gh"}
      """
    Then the response status is 403
    When the client calls GET "/api/v1/me/forge-accounts"
    Then the response body matches
      """
      []
      """

  Scenario: A member unlinks their account and a Scrum Master removes a claim
    Given "tm" has the GITHUB account "tm-gh" with id "1234567" on the connection "GitHub" confirmed by "sm"
    And "po" has the GITLAB account "po-gl" with id "9" on the connection "GitLab"
    And the client is logged in as "tm"
    When the client calls DELETE "/api/v1/me/forge-accounts/{connection:KAN/GitHub}"
    Then the response status is 204
    When the client calls GET "/api/v1/me/forge-accounts"
    Then the response field "$[0].account" is null
    Given the client is logged in as "sm"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitLab}/accounts/{forgeAccount:po-gl}"
    Then the response status is 204
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitLab}/accounts"
    Then the response body matches
      """
      []
      """

  Scenario Outline: Only the Product Owner and the Scrum Master see and confirm the accounts of a connection (<user>)
    Given "tm" has the GITHUB account "tm-gh" with id "1234567" on the connection "GitHub"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitHub}/accounts"
    Then the response status is <list>
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitHub}/accounts/{forgeAccount:tm-gh}/confirm"
    Then the response status is <confirm>

    Examples:
      | user  | list | confirm |
      | po    | 200  | 200     |
      | sm    | 200  | 200     |
      | alice | 200  | 200     |
      | tm    | 403  | 403     |
      | sh    | 403  | 403     |
      | out   | 404  | 404     |

  Scenario: An account of another connection is not found
    Given "tm" has the GITHUB account "tm-gh" with id "1234567" on the connection "GitHub"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitLab}/accounts/{forgeAccount:tm-gh}/confirm"
    Then the response status is 404
    And the response field "$.code" is "SCM_ACCOUNT_NOT_FOUND"

  @mcp
  Scenario: Forge accounts are linked and confirmed through MCP
    Given the forge answers 200 to GET "/api/v3/users/tm-gh" with
      """
      {"login": "tm-gh", "id": 1234567, "type": "User"}
      """
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "link_forge_account" with arguments
      """
      {"connectionId": {connection:KAN/GitHub}, "login": "tm-gh"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "account.login" is "tm-gh"
    When the client calls the MCP tool "list_my_forge_accounts" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "list_forge_accounts" with arguments
      """
      {"projectId": {project:KAN}, "connectionId": {connection:KAN/GitHub}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "sm"
    When the client calls the MCP tool "confirm_forge_account" with arguments
      """
      {"projectId": {project:KAN}, "connectionId": {connection:KAN/GitHub}, "accountId": {forgeAccount:tm-gh}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "confirmed" is "true"
    When the client calls the MCP method "tools/list"
    Then the MCP tool "remove_forge_account" is marked destructive
    And the MCP tool "unlink_forge_account" is marked destructive
    And the MCP tool "confirm_forge_account" is not marked destructive
