Feature: Forge connections, repositories and reference settings API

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

  Scenario Outline: Only the Product Owner and the Scrum Master manage connections
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "GITHUB", "name": "GitHub", "webhookSecret": "test-only-webhook-secret-01"}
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

  Scenario Outline: Connections are read by the Product Owner and the Scrum Master only
    Given the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-webhook-secret-01"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/connections"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | sm   | 200    |
      | tm   | 403    |
      | sh   | 403    |
      | out  | 404    |

  Scenario: An anonymous client cannot reach the connections
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/connections"
    Then the response status is 401

  Scenario: A connection is created with write-only, encrypted secrets
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "GITHUB", "name": "GitHub", "apiCredential": "github_pat_test_only_0001", "webhookSecret": "test-only-webhook-secret-01"}
      """
    Then the response status is 201
    And the response field "$.type" is "GITHUB"
    And the response field "$.baseUrl" is "https://github.com"
    And the response field "$.webhookUrl" is not null
    And the response field "$.hasApiCredential" is true
    And the response field "$.hasWebhookSecret" is true
    And the response field "$.apiCredential" is absent
    And the response field "$.webhookSecret" is absent
    And the response body does not contain "github_pat_test_only_0001"
    And the response body does not contain "test-only-webhook-secret-01"
    And the stored secrets of the connection "GitHub" are encrypted
    And the stored secrets of the connection "GitHub" do not contain "github_pat_test_only_0001"
    And the stored secrets of the connection "GitHub" do not contain "test-only-webhook-secret-01"
    And the connection "GitHub" decrypts its webhook secret to "test-only-webhook-secret-01"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitHub}"
    Then the response status is 200
    And the response body does not contain "github_pat_test_only_0001"

  Scenario: The webhook URL points to the connection
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "GITLAB", "name": "GitLab", "webhookSecret": "test-only-webhook-secret-01"}
      """
    Then the response status is 201
    And the response field "$.baseUrl" is "https://gitlab.com"
    And the response field "$.webhookUrl" is the webhook URL of the connection "GitLab"
    And the response field "$.hasApiCredential" is false

  Scenario: A connection is updated: the credential is removed, the webhook secret kept
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "GITLAB", "name": "GitLab", "baseUrl": "{forge}/", "apiCredential": "glpat-test-only-0001", "webhookSecret": "test-only-webhook-secret-01"}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitLab}" with body
      """
      {"name": "Company GitLab", "baseUrl": "{forge}", "apiCredential": ""}
      """
    Then the response status is 200
    And the response field "$.name" is "Company GitLab"
    And the response field "$.hasApiCredential" is false
    And the response field "$.hasWebhookSecret" is true
    And the connection "Company GitLab" decrypts its webhook secret to "test-only-webhook-secret-01"
    And the response field "$.secretsCleared" is false

  Scenario Outline: Changing the scheme, host, port or path of a connection clears its token and webhook secret
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "GITLAB", "name": "GitLab", <from>"apiCredential": "glpat-test-only-0001", "webhookSecret": "test-only-webhook-secret-01"}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitLab}" with body
      """
      {"name": "GitLab", "baseUrl": "<baseUrl>"}
      """
    Then the response status is 200
    And the response field "$.baseUrl" is "<baseUrl>"
    And the response field "$.hasApiCredential" is false
    And the response field "$.hasWebhookSecret" is false
    And the response field "$.secretsCleared" is true
    And the connection "GitLab" has no stored secret
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitLab}"
    Then the response field "$.hasApiCredential" is false
    And the response field "$.hasWebhookSecret" is false
    And the response field "$.secretsCleared" is false

    Examples:
      | from                                            | baseUrl                        |
      | "baseUrl": "https://forge.example.test:8443", | http://forge.example.test:8443 |
      |                                                 | https://github.com             |
      |                                                 | https://gitlab.com:8443        |
      |                                                 | https://gitlab.com/group       |

  Scenario: The same address written differently keeps the secrets
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "GITLAB", "name": "GitLab", "baseUrl": "https://gitlab.com", "apiCredential": "glpat-test-only-0001", "webhookSecret": "test-only-webhook-secret-01"}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitLab}" with body
      """
      {"name": "GitLab", "baseUrl": "HTTPS://GitLab.com:443/"}
      """
    Then the response status is 200
    And the response field "$.baseUrl" is "https://gitlab.com"
    And the response field "$.hasApiCredential" is true
    And the response field "$.hasWebhookSecret" is true
    And the response field "$.secretsCleared" is false

  Scenario: Secrets given with the new address are kept
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "GITLAB", "name": "GitLab", "apiCredential": "glpat-test-only-0001", "webhookSecret": "test-only-webhook-secret-01"}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitLab}" with body
      """
      {"name": "GitLab", "baseUrl": "https://gitlab.com/group", "apiCredential": "glpat-test-only-0002", "webhookSecret": "test-only-webhook-secret-02"}
      """
    Then the response status is 200
    And the response field "$.hasApiCredential" is true
    And the response field "$.hasWebhookSecret" is true
    And the response field "$.secretsCleared" is false
    And the connection "GitLab" decrypts its webhook secret to "test-only-webhook-secret-02"

  Scenario: Only the secret not given again is cleared with a new address
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "GITLAB", "name": "GitLab", "apiCredential": "glpat-test-only-0001", "webhookSecret": "test-only-webhook-secret-01"}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitLab}" with body
      """
      {"name": "GitLab", "baseUrl": "https://gitlab.com/group", "webhookSecret": "test-only-webhook-secret-02"}
      """
    Then the response status is 200
    And the response field "$.hasApiCredential" is false
    And the response field "$.hasWebhookSecret" is true
    And the response field "$.secretsCleared" is true

  Scenario: A webhook to a connection whose secrets were cleared is refused
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "GITHUB", "name": "GitHub", "baseUrl": "{forge}", "webhookSecret": "test-only-webhook-secret-01"}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitHub}" with body
      """
      {"name": "GitHub", "baseUrl": "https://github.com"}
      """
    When GitHub sends the "ping" event "ping.json" to the connection "GitHub" as delivery "gh-ping-1" signed with "test-only-webhook-secret-01"
    Then the response status is 401

  Scenario Outline: An allowed host with a port allows that port only, a host without a port allows any port
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "GITLAB", "name": "Self-managed", "baseUrl": "<baseUrl>", "webhookSecret": "test-only-webhook-secret-01"}
      """
    Then the response status is <status>

    Examples:
      | baseUrl                             | status |
      | https://forge.example.test:8443     | 201    |
      | https://forge.example.test:8443/git | 201    |
      | https://forge.example.test:9443     | 400    |
      | https://forge.example.test          | 400    |
      | https://gitlab.com:8443             | 201    |

  Scenario Outline: Invalid connections are refused
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      <body>
      """
    Then the response status is <status>
    And the response field "$.code" is "<code>"

    Examples:
      | body                                                                                                         | status | code                     |
      | {"type": "GITEA", "name": "Gitea", "webhookSecret": "test-only-webhook-secret-01"}                         | 400    | SCM_BASE_URL_NOT_ALLOWED |
      | {"type": "FORGEJO", "name": "Forgejo", "baseUrl": "", "webhookSecret": "test-only-webhook-secret-01"}      | 400    | SCM_BASE_URL_NOT_ALLOWED |
      | {"type": "GITLAB", "name": "Evil", "baseUrl": "https://evil.example.com", "webhookSecret": "test-only-webhook-secret-01"} | 400 | SCM_BASE_URL_NOT_ALLOWED |
      | {"type": "GITLAB", "name": "Creds", "baseUrl": "https://user:pw@gitlab.com", "webhookSecret": "test-only-webhook-secret-01"} | 400 | SCM_BASE_URL_NOT_ALLOWED |
      | {"type": "GITLAB", "name": "Query", "baseUrl": "https://gitlab.com/?x=1", "webhookSecret": "test-only-webhook-secret-01"} | 400 | SCM_BASE_URL_NOT_ALLOWED |
      | {"type": "GITLAB", "name": "Plain", "baseUrl": "http://gitlab.com", "webhookSecret": "test-only-webhook-secret-01"} | 400 | SCM_BASE_URL_NOT_ALLOWED |
      | {"type": "GITHUB", "name": "Short", "webhookSecret": "too-short"}                                           | 400    | VALIDATION_ERROR         |
      | {"type": "GITHUB", "name": "NoSecret"}                                                                      | 400    | VALIDATION_ERROR         |

  Scenario: Connection names are unique in a project, ignoring case
    Given the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-webhook-secret-01"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "GITHUB", "name": "github", "webhookSecret": "test-only-webhook-secret-01"}
      """
    Then the response status is 409
    And the response field "$.code" is "SCM_CONNECTION_NAME_TAKEN"

  Scenario: Without an encryption key the application runs but no connection can be stored
    Given the SCM encryption key is not configured
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "GITHUB", "name": "GitHub", "webhookSecret": "test-only-webhook-secret-01"}
      """
    Then the response status is 503
    And the response field "$.code" is "SCM_ENCRYPTION_KEY_MISSING"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/connections"
    Then the response status is 200
    And the response field "$" has 0 items

  Scenario: Deleting a connection unlinks its repositories
    Given the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-webhook-secret-01"
    And the repository "octo-org/backend" is linked to the connection "GitHub"
    And the client is logged in as "sm"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitHub}"
    Then the response status is 204
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories"
    Then the response field "$" has 0 items
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitHub}"
    Then the response status is 404
    And the response field "$.code" is "SCM_CONNECTION_NOT_FOUND"

  Scenario: A GitHub repository is linked after the forge confirms it
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "GITHUB", "name": "GHE", "baseUrl": "{forge}", "apiCredential": "github_pat_test_only_0001", "webhookSecret": "test-only-webhook-secret-01"}
      """
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend" with
      """
      {"id": 835123456, "full_name": "Octo-Org/backend", "default_branch": "main", "html_url": "https://github.example.test/Octo-Org/backend", "private": true}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories" with body
      """
      {"connectionId": {connection:KAN/GHE}, "fullPath": "octo-org/backend"}
      """
    Then the response status is 201
    And the response field "$.fullPath" is "Octo-Org/backend"
    And the response field "$.externalId" is "835123456"
    And the response field "$.defaultBranch" is "main"
    And the response field "$.webUrl" is "https://github.example.test/Octo-Org/backend"
    And the response field "$.type" is "GITHUB"
    And the response field "$.connectionName" is "GHE"
    And the forge received the header "Authorization" with value "Bearer github_pat_test_only_0001"
    And the forge received the header "X-GitHub-Api-Version" with value "2022-11-28"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories" with body
      """
      {"connectionId": {connection:KAN/GHE}, "fullPath": "OCTO-ORG/BACKEND"}
      """
    Then the response status is 409
    And the response field "$.code" is "SCM_REPOSITORY_ALREADY_LINKED"

  Scenario: A GitLab repository in a subgroup is linked through the v4 API
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "GITLAB", "name": "GitLab", "baseUrl": "{forge}", "apiCredential": "glpat-test-only-0001", "webhookSecret": "test-only-webhook-secret-01"}
      """
    And the forge answers 200 to GET "/api/v4/projects/kanop-group%2Fweb%2Ffrontend" with
      """
      {"id": 15, "path_with_namespace": "kanop-group/web/frontend", "default_branch": "develop", "web_url": "https://gitlab.example.test/kanop-group/web/frontend"}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories" with body
      """
      {"connectionId": {connection:KAN/GitLab}, "fullPath": "kanop-group/web/frontend"}
      """
    Then the response status is 201
    And the response field "$.externalId" is "15"
    And the response field "$.defaultBranch" is "develop"
    And the forge received the header "PRIVATE-TOKEN" with value "glpat-test-only-0001"

  Scenario Outline: The forge refusal is reported without its body
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "GITLAB", "name": "GitLab", "baseUrl": "{forge}", "apiCredential": "glpat-test-only-0001", "webhookSecret": "test-only-webhook-secret-01"}
      """
    And the forge answers <forge> to GET "/api/v4/projects/kanop-group%2Ffrontend"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories" with body
      """
      {"connectionId": {connection:KAN/GitLab}, "fullPath": "kanop-group/frontend"}
      """
    Then the response status is <status>
    And the response field "$.code" is "<code>"

    Examples:
      | forge | status | code                           |
      | 404   | 422    | SCM_FORGE_REPOSITORY_NOT_FOUND |
      | 401   | 422    | SCM_FORGE_ACCESS_DENIED        |
      | 403   | 422    | SCM_FORGE_ACCESS_DENIED        |
      | 500   | 502    | SCM_FORGE_UNAVAILABLE          |
      | 302   | 502    | SCM_FORGE_UNAVAILABLE          |

  Scenario Outline: An allowed forge host resolving to <case> is never called
    Given the host "forge.example.test" resolves to "<address>"
    And the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/scm/connections" with body
      """
      {"type": "GITLAB", "name": "Company GitLab", "baseUrl": "https://forge.example.test:8443", "apiCredential": "glpat-test-only-0001", "webhookSecret": "test-only-webhook-secret-01"}
      """
    And the response status is 201
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories" with body
      """
      {"connectionId": {connection:KAN/Company GitLab}, "fullPath": "kanop-group/frontend"}
      """
    Then the response status is 400
    And the response field "$.code" is "SCM_BASE_URL_NOT_ALLOWED"
    And the forge received 0 GET "/api/v4/projects/kanop-group%2Ffrontend"

    Examples:
      | case                        | address         |
      | a private address           | 10.0.0.9        |
      | a cloud metadata address    | 169.254.169.254 |
      | a SIIT address              | ::ffff:0:a00:9  |

  Scenario Outline: Invalid repository paths are refused before calling the forge
    Given the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-webhook-secret-01"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/scm/repositories" with body
      """
      {"connectionId": {connection:KAN/GitHub}, "fullPath": "<path>"}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

    Examples:
      | path              |
      | backend           |
      | octo-org/../admin |
      | octo-org/a/b      |
      | octo org/backend  |

  Scenario Outline: Repositories are read by members and linked by the Product Owner and the Scrum Master
    Given the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-webhook-secret-01"
    And the repository "octo-org/backend" is linked to the connection "GitHub"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/repositories"
    Then the response status is <read>
    When the client calls DELETE "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}"
    Then the response status is <unlink>

    Examples:
      | user | read | unlink |
      | tm   | 200  | 403    |
      | sh   | 200  | 403    |
      | out  | 404  | 404    |
      | sm   | 200  | 204    |

  Scenario: The reference settings default to the project key
    Given the client is logged in as "sm"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/settings"
    Then the response status is 200
    And the response body matches
      """
      {"prefix": null, "effectivePrefix": "KAN", "storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}",
       "closingKeywords": ["fixes", "fixed", "closes", "closed", "resolves", "corrige", "ferme", "résout"]}
      """

  Scenario: The reference settings are customised
    Given the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"prefix": "WEB", "storyPattern": "{prefix}#{uid}", "taskPattern": "{prefix}#T{uid}", "closingKeywords": ["Fixes", "fixes", "règle"]}
      """
    Then the response status is 200
    And the response body matches
      """
      {"prefix": "WEB", "effectivePrefix": "WEB", "storyPattern": "{prefix}#{uid}", "taskPattern": "{prefix}#T{uid}",
       "closingKeywords": ["fixes", "règle"]}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"prefix": "", "storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}", "closingKeywords": []}
      """
    Then the response field "$.prefix" is null
    And the response field "$.effectivePrefix" is "KAN"
    And the response field "$.closingKeywords" has 0 items

  Scenario Outline: Unusable reference patterns are refused
    Given the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"storyPattern": "<story>", "taskPattern": "<task>", "closingKeywords": []}
      """
    Then the response status is 400
    And the response field "$.code" is "<code>"

    Examples:
      | story               | task              | code                      |
      | {prefix}-           | {prefix}-T{uid}   | INVALID_REFERENCE_PATTERN |
      | {prefix}-{uid}{uid} | {prefix}-T{uid}   | INVALID_REFERENCE_PATTERN |
      | {prefix}-{uid}      | {prefix}-{uid}    | INVALID_REFERENCE_PATTERN |
      | {prefix}-{uid}-S    | {prefix}-{uid}    | INVALID_REFERENCE_PATTERN |
      | {prefix}-(.*){uid}  | {prefix}-T{uid}   | VALIDATION_ERROR          |
      | {project}-{uid}     | {prefix}-T{uid}   | VALIDATION_ERROR          |

  Scenario: The branch template and review comments default, change, and are kept when omitted
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/settings"
    Then the response field "$.branchTemplate" is "feature/{ref}-{slug}"
    And the response field "$.commentOnReviews" is false
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}", "closingKeywords": [],
       "branchTemplate": "kanop/{uid}-{slug}", "commentOnReviews": true}
      """
    Then the response status is 200
    And the response field "$.branchTemplate" is "kanop/{uid}-{slug}"
    And the response field "$.commentOnReviews" is true
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}", "closingKeywords": []}
      """
    Then the response field "$.branchTemplate" is "kanop/{uid}-{slug}"
    And the response field "$.commentOnReviews" is true

  Scenario Outline: Unusable branch templates are refused
    Given the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}", "closingKeywords": [], "branchTemplate": "<template>"}
      """
    Then the response status is 400
    And the response field "$.code" is "<code>"

    Examples:
      | template             | code                    |
      | feature/{slug}       | INVALID_BRANCH_TEMPLATE |
      | {ref}/{ref}          | INVALID_BRANCH_TEMPLATE |
      | feature//{ref}       | INVALID_BRANCH_TEMPLATE |
      | feature/{ref}.lock   | INVALID_BRANCH_TEMPLATE |
      | .hidden/{ref}        | INVALID_BRANCH_TEMPLATE |
      | feature/{ref}/       | INVALID_BRANCH_TEMPLATE |
      | feature/..{ref}      | INVALID_BRANCH_TEMPLATE |
      | feat ure/{ref}       | VALIDATION_ERROR        |
      | feature/{name}-{uid} | VALIDATION_ERROR        |
      | feature~{ref}        | VALIDATION_ERROR        |
      |                      | VALIDATION_ERROR        |

  Scenario Outline: Only the Product Owner and the Scrum Master see and change the reference settings
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/settings"
    Then the response status is <status>
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}", "closingKeywords": []}
      """
    Then the response status is <status>

    Examples:
      | user | status |
      | tm   | 403    |
      | sh   | 403    |
      | out  | 404    |

  Scenario: An archived project keeps its connections readable but not editable
    Given the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-webhook-secret-01"
    And the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/connections"
    Then the response status is 200
    When the client calls DELETE "/api/v1/projects/{project:KAN}/scm/connections/{connection:KAN/GitHub}"
    Then the response status is 403
