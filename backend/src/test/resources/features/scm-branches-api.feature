Feature: Story branches created on the forges

  The forge APIs are stubbed (ForgeStub); "{forge}" is its base URL. A GitHub connection on a host
  other than github.com calls {base}/api/v3, a GitLab connection {base}/api/v4.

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
    And the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-github-secret-0001"
    And the repository "octo-org/backend" is linked to the connection "GitHub" with default branch "main"
    And the project "KAN" has a GITLAB connection "GitLab" with the webhook secret "test-only-gitlab-secret-0001"
    And the repository "kanop-group/frontend" is linked to the connection "GitLab" with default branch "develop"

  Scenario: A GitHub branch is created from the default branch and linked to the story
    Given the forge answers 200 to GET "/api/v3/repos/octo-org/backend/git/ref/heads/main" with
      """
      {"ref": "refs/heads/main", "object": {"sha": "1111111111111111111111111111111111111111", "type": "commit"}}
      """
    And the forge answers 201 to POST "/api/v3/repos/octo-org/backend/git/refs" with
      """
      {"ref": "refs/heads/feature/KAN-1-login", "object": {"sha": "1111111111111111111111111111111111111111"}}
      """
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/scm/branches" with body
      """
      {"repositoryIds": [{repository:octo-org/backend}]}
      """
    Then the response status is 200
    And the response body matches
      """
      [{"repositoryPath": "octo-org/backend",
        "branch": "feature/KAN-1-login", "url": "https://forge.example.test/octo-org/backend/tree/feature/KAN-1-login",
        "status": "CREATED", "code": null}]
      """
    And the response field "$" has 1 items
    And the response field "$[0].repositoryId" is the id "{repository:octo-org/backend}"
    And the forge received POST "/api/v3/repos/octo-org/backend/git/refs" with the body
      """
      {"ref": "refs/heads/feature/KAN-1-login", "sha": "1111111111111111111111111111111111111111"}
      """
    And the forge received 0 POST "/api/v4/projects/kanop-group%2Ffrontend/repository/branches"
    And the story "Login" has the BRANCH link "feature/KAN-1-login" with state ACTIVE
    And the story "Login" has the BRANCH link "feature/KAN-1-login" by the user "tm"

  Scenario: A GitLab branch is created from the default branch
    Given the forge answers 201 to POST "/api/v4/projects/kanop-group%2Ffrontend/repository/branches" with
      """
      {"name": "feature/KAN-1-login"}
      """
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/scm/branches" with body
      """
      {"repositoryIds": [{repository:kanop-group/frontend}]}
      """
    Then the response status is 200
    And the response field "$[0].status" is "CREATED"
    And the response field "$[0].url" is "https://forge.example.test/kanop-group/frontend/-/tree/feature/KAN-1-login"
    And the forge received POST "/api/v4/projects/kanop-group%2Ffrontend/repository/branches" with the body
      """
      {"branch": "feature/KAN-1-login", "ref": "develop"}
      """
    And the story "Login" has the BRANCH link "feature/KAN-1-login" with state ACTIVE

  Scenario: Existing branches are reported and linked, so the call can be repeated
    Given the forge answers 200 to GET "/api/v3/repos/octo-org/backend/git/ref/heads/main" with
      """
      {"ref": "refs/heads/main", "object": {"sha": "1111111111111111111111111111111111111111"}}
      """
    And the forge answers 422 to POST "/api/v3/repos/octo-org/backend/git/refs" with
      """
      {"message": "Reference already exists"}
      """
    And the forge answers 200 to GET "/api/v3/repos/octo-org/backend/git/ref/heads/feature/KAN-1-login" with
      """
      {"ref": "refs/heads/feature/KAN-1-login", "object": {"sha": "2222222222222222222222222222222222222222"}}
      """
    And the forge answers 400 to POST "/api/v4/projects/kanop-group%2Ffrontend/repository/branches" with
      """
      {"message": "Branch already exists"}
      """
    And the forge answers 200 to GET "/api/v4/projects/kanop-group%2Ffrontend/repository/branches/feature%2FKAN-1-login" with
      """
      {"name": "feature/KAN-1-login"}
      """
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/scm/branches"
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[0].repositoryPath" is "octo-org/backend"
    And the response field "$[0].status" is "EXISTS"
    And the response field "$[1].repositoryPath" is "kanop-group/frontend"
    And the response field "$[1].status" is "EXISTS"
    And the story "Login" has 2 dev links
    And the story "Login" has the BRANCH link "feature/KAN-1-login" without a matched author
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/scm/branches" with body
      """
      {"repositoryIds": []}
      """
    Then the response status is 200
    And the response field "$" has 2 items
    And the story "Login" has 2 dev links

  Scenario: A refused creation is reported per repository and not linked
    Given the forge answers 404 to GET "/api/v3/repos/octo-org/backend/git/ref/heads/main"
    And the forge answers 403 to POST "/api/v4/projects/kanop-group%2Ffrontend/repository/branches"
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/scm/branches" with body
      """
      {}
      """
    Then the response status is 200
    And the response body matches
      """
      [{"repositoryPath": "octo-org/backend", "branch": "feature/KAN-1-login", "url": null, "status": "FAILED",
        "code": "SCM_FORGE_REPOSITORY_NOT_FOUND"},
       {"repositoryPath": "kanop-group/frontend", "status": "FAILED", "code": "SCM_FORGE_ACCESS_DENIED"}]
      """
    And the forge received 0 POST "/api/v3/repos/octo-org/backend/git/refs"
    And the story "Login" has 0 dev links

  Scenario: An unknown default branch is read from the forge first
    Given the repository "octo-org/web" is linked to the connection "GitHub"
    And the forge answers 200 to GET "/api/v3/repos/octo-org/web" with
      """
      {"id": 42, "full_name": "octo-org/web", "default_branch": "trunk", "html_url": "https://github.example.test/octo-org/web"}
      """
    And the forge answers 200 to GET "/api/v3/repos/octo-org/web/git/ref/heads/trunk" with
      """
      {"ref": "refs/heads/trunk", "object": {"sha": "3333333333333333333333333333333333333333"}}
      """
    And the forge answers 201 to POST "/api/v3/repos/octo-org/web/git/refs" with
      """
      {}
      """
    And the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/scm/branches" with body
      """
      {"repositoryIds": [{repository:octo-org/web}]}
      """
    Then the response status is 200
    And the response field "$[0].status" is "CREATED"
    And the response field "$[0].url" is "https://github.example.test/octo-org/web/tree/feature/KAN-1-login"

  Scenario: By default the branches go to the repositories of the story's tasks
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": "Web change", "tasks": [{"name": "UI", "repositoryId": {repository:kanop-group/frontend}}, {"name": "Review"}]}
      """
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/apply-template" with body
      """
      {"templateId": {template:Web change}}
      """
    And the response field "$.created[0].repositoryId" is the id "{repository:kanop-group/frontend}"
    And the response field "$.created[1].repositoryId" is null
    And the forge answers 201 to POST "/api/v4/projects/kanop-group%2Ffrontend/repository/branches" with
      """
      {}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/scm/branches"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].repositoryPath" is "kanop-group/frontend"
    And the response field "$[0].status" is "CREATED"
    And the forge received 0 GET "/api/v3/repos/octo-org/backend/git/ref/heads/main"

  Scenario: The branch name follows the project branch template
    Given the story "Créer la page d’accueil — v2!" exists in project "KAN" created by "po" with state ACCEPTED
    And the client is logged in as "po"
    And the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}", "closingKeywords": [], "branchTemplate": "kanop/{uid}_{slug}"}
      """
    And the forge answers 201 to POST "/api/v4/projects/kanop-group%2Ffrontend/repository/branches" with
      """
      {}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Créer la page d’accueil — v2!}/scm/branches" with body
      """
      {"repositoryIds": [{repository:kanop-group/frontend}]}
      """
    Then the response status is 200
    And the response field "$[0].branch" is "kanop/2_creer-la-page-d-accueil-v2"

  Scenario: Repositories of another project and stories without repositories are refused
    Given the project "OTH" exists with owner "alice"
    And the project "OTH" has a GITHUB connection "Other GitHub" with the webhook secret "test-only-github-secret-0002"
    And the repository "other/repo" is linked to the connection "Other GitHub" with default branch "main"
    And the story "Elsewhere" exists in project "OTH" created by "alice" with state ACCEPTED
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/scm/branches" with body
      """
      {"repositoryIds": [{repository:other/repo}]}
      """
    Then the response status is 404
    And the response field "$.code" is "SCM_REPOSITORY_NOT_FOUND"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Elsewhere}/scm/branches"
    Then the response status is 404
    And the response field "$.code" is "STORY_NOT_FOUND"
    When the client calls DELETE "/api/v1/projects/{project:OTH}/scm/connections/{connection:OTH/Other GitHub}"
    And the client calls POST "/api/v1/projects/{project:OTH}/stories/{story:Elsewhere}/scm/branches"
    Then the response status is 422
    And the response field "$.code" is "SCM_NO_REPOSITORY"

  Scenario Outline: The team creates branches, stakeholders and outsiders cannot
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/scm/branches" with body
      """
      {"repositoryIds": [{repository:octo-org/backend}]}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | tm    | 200    |
      | sm    | 200    |
      | po    | 200    |
      | alice | 200    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: An anonymous client cannot create branches
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/scm/branches"
    Then the response status is 401

  Scenario: No branch is created in an archived project
    Given the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/scm/branches"
    Then the response status is 403
