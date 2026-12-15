Feature: Git tags linked to releases

  A tag whose name matches the project's release tag pattern (default v{version}) is linked to the release
  named after the version. A tag naming no release is kept (3 per repository in the tests) and linked when that
  release is created or renamed. Members read the tags of the releases; the story and task links of the commits
  in a tag do not change.

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the release "1.2.0" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the release "1.3.0" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the story "Login" exists in project "KAN" created by "po" with state ACCEPTED
    And the project "KAN" has a GITHUB connection "GitHub" with the webhook secret "test-only-github-secret-0001"
    And the repository "octo-org/backend" is linked to the connection "GitHub"
    And the project "KAN" has a GITLAB connection "GitLab" with the webhook secret "whsec_dGVzdC1vbmx5LWdpdGxhYi1zaWduaW5nLWtleS0wMDAx"
    And the repository "kanop-group/frontend" is linked to the connection "GitLab"

  Scenario: A tag v1.2.0 links to release 1.2.0 and members read it
    When GitHub sends the "push" event to the connection "GitHub" as delivery "gh-tag-1" with the body
      """
      {"ref": "refs/tags/v1.2.0", "before": "0000000000000000000000000000000000000000",
       "after": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "created": true, "deleted": false, "commits": [],
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "pusher": {"name": "tm-gh"}, "sender": {"login": "tm-gh", "id": 1234567}}
      """
    Then the response status is 202
    And the response field "$.status" is "ACCEPTED"
    When the forge deliveries are processed
    And the client is logged in as "sh"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags"
    Then the response status is 200
    And the response body matches
      """
      [{"releaseName": "1.2.0", "name": "v1.2.0",
        "sha": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678",
        "url": "https://github.com/octo-org/backend/releases/tag/v1.2.0",
        "repositoryPath": "octo-org/backend", "forge": "GITHUB"}]
      """
    And the response field "$[0].releaseId" is the id "{release:1.2.0}"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags?releaseId={release:1.3.0}"
    Then the response field "$" has 0 items

  Scenario: A GitLab tag push links its tag and leaves the story links of its message alone
    When GitLab sends to the connection "GitLab" as delivery "gl-tag-1" signed with its signing token the body
      """
      {"object_kind": "tag_push", "before": "0000000000000000000000000000000000000000",
       "after": "82b3d5ae55f7080f1e6022629cdb57bfae7cccc7", "ref": "refs/tags/v1.3.0",
       "checkout_sha": "82b3d5ae55f7080f1e6022629cdb57bfae7cccc7", "message": "Release 1.3.0, closes KAN-1",
       "user_name": "Paula Owner", "user_email": "po@example.org",
       "project": {"path_with_namespace": "kanop-group/frontend", "web_url": "https://gitlab.example.test/kanop-group/frontend"},
       "commits": [{"id": "82b3d5ae55f7080f1e6022629cdb57bfae7cccc7", "message": "KAN-1 last change",
         "timestamp": "2026-11-10T14:27:31+02:00", "url": "https://gitlab.example.test/c/82b3d5a",
         "author": {"name": "Paula Owner", "email": "po@example.org"}}]}
      """
    And the forge deliveries are processed
    Then the story "Login" has 0 dev links
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags?releaseId={release:1.3.0}"
    Then the response body matches
      """
      [{"name": "v1.3.0", "sha": "82b3d5ae55f7080f1e6022629cdb57bfae7cccc7",
        "url": "https://gitlab.example.test/kanop-group/frontend/-/tags/v1.3.0", "forge": "GITLAB"}]
      """

  Scenario: The same version tagged in two repositories links both tags, a moved tag keeps one link
    Given GitHub sends the "create" event to the connection "GitHub" as delivery "gh-tag-1" with the body
      """
      {"ref": "v1.2.0", "ref_type": "tag", "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"},
       "sender": {"login": "tm-gh", "id": 1234567}}
      """
    And GitLab sends to the connection "GitLab" as delivery "gl-tag-1" signed with its signing token the body
      """
      {"object_kind": "tag_push", "before": "0000000000000000000000000000000000000000",
       "after": "82b3d5ae55f7080f1e6022629cdb57bfae7cccc7", "ref": "refs/tags/v1.2.0",
       "project": {"path_with_namespace": "kanop-group/frontend", "web_url": "https://gitlab.example.test/kanop-group/frontend"},
       "commits": []}
      """
    And GitHub sends the "push" event to the connection "GitHub" as delivery "gh-tag-2" with the body
      """
      {"ref": "refs/tags/v1.2.0", "before": "0000000000000000000000000000000000000000",
       "after": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "created": true, "deleted": false, "commits": [],
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"}}
      """
    And the forge deliveries are processed
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags?releaseId={release:1.2.0}"
    Then the response field "$" has 2 items
    And the response field "$[?(@.forge == 'GITHUB')].sha" is "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678"

  Scenario: A deleted tag is unlinked
    Given GitHub sends the "push" event to the connection "GitHub" as delivery "gh-tag-1" with the body
      """
      {"ref": "refs/tags/v1.2.0", "before": "0000000000000000000000000000000000000000",
       "after": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "created": true, "deleted": false, "commits": [],
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"}}
      """
    And the forge deliveries are processed
    When GitHub sends the "delete" event to the connection "GitHub" as delivery "gh-tag-2" with the body
      """
      {"ref": "v1.2.0", "ref_type": "tag", "repository": {"full_name": "octo-org/backend"}}
      """
    And the forge deliveries are processed
    And the client is logged in as "tm"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags"
    Then the response field "$" has 0 items

  Scenario Outline: Tags that do not name a release are not linked
    When GitHub sends the "push" event to the connection "GitHub" as delivery "gh-tag-1" with the body
      """
      {"ref": "refs/tags/<tag>", "before": "0000000000000000000000000000000000000000",
       "after": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "created": true, "deleted": false, "commits": [],
       "repository": {"full_name": "octo-org/backend", "html_url": "https://github.com/octo-org/backend"}}
      """
    And the forge deliveries are processed
    And the client is logged in as "tm"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags"
    Then the response field "$" has 0 items

    Examples:
      | tag          |
      | v9.9.9       |
      | 1.2.0        |
      | release-1.2.0 |
      | v1.2.0-rc1   |

  Scenario: A custom release tag pattern links its tags, the default one no longer does
    Given the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}", "closingKeywords": [],
       "releaseTagPattern": "release-{version}"}
      """
    Then the response status is 200
    And the response field "$.releaseTagPattern" is "release-{version}"
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}", "closingKeywords": []}
      """
    Then the response field "$.releaseTagPattern" is "release-{version}"
    When GitHub sends the "push" event to the connection "GitHub" as delivery "gh-tag-1" with the body
      """
      {"ref": "refs/tags/v1.2.0", "after": "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "created": true,
       "deleted": false, "commits": [], "repository": {"full_name": "octo-org/backend"}}
      """
    And GitHub sends the "push" event to the connection "GitHub" as delivery "gh-tag-2" with the body
      """
      {"ref": "refs/tags/Release-1.3.0", "after": "b1b2c3d4e5f60718293a4b5c6d7e8f9012345678", "created": true,
       "deleted": false, "commits": [], "repository": {"full_name": "octo-org/backend"}}
      """
    And the forge deliveries are processed
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags"
    Then the response field "$" has 1 items
    And the response field "$[0].name" is "Release-1.3.0"
    And the response field "$[0].releaseName" is "1.3.0"

  Scenario Outline: Invalid release tag patterns are refused
    Given the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/scm/settings" with body
      """
      {"storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}", "closingKeywords": [],
       "releaseTagPattern": "<pattern>"}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

    Examples:
      | pattern               |
      | v1.2                  |
      | v{version}-{version}  |
      | v {version}           |
      |                       |

  Scenario: The release tag pattern defaults to v{version}
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/settings"
    Then the response field "$.releaseTagPattern" is "v{version}"

  Scenario Outline: Release tags are read by project members only
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags"
    Then the response status is <status>

    Examples:
      | user  | status |
      | tm    | 200    |
      | sh    | 200    |
      | alice | 200    |
      | out   | 404    |

  Scenario: An unknown release is not found
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags?releaseId=999999"
    Then the response status is 404
    And the response field "$.code" is "RELEASE_NOT_FOUND"

  Scenario: A tag pushed before its release is linked when the release is created
    Given GitHub pushes the tags "v2.0.0" of "octo-org/backend" to the connection "GitHub"
    And the forge deliveries are processed
    And the client is logged in as "po"
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags"
    And the response field "$" has 0 items
    When the client calls POST "/api/v1/projects/{project:KAN}/releases" with body
      """
      {"name": "2.0.0", "startDate": "2030-07-01", "endDate": "2030-09-30"}
      """
    Then the response status is 201
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags"
    Then the response field "$" has 1 items
    And the response field "$[0].name" is "v2.0.0"
    And the response field "$[0].releaseName" is "2.0.0"
    And the response field "$[0].sha" is "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678"

  Scenario: Renaming a release links the tags of its new name and keeps those of the old one for later
    Given GitHub pushes the tags "v1.3.0, v1.4.0" of "octo-org/backend" to the connection "GitHub"
    And the forge deliveries are processed
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/releases/{release:1.3.0}" with body
      """
      {"name": "1.4.0", "startDate": "2030-04-01", "endDate": "2030-06-30"}
      """
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags?releaseId={release:1.4.0}"
    Then the response field "$" has 1 items
    And the response field "$[0].name" is "v1.4.0"
    When the client calls PUT "/api/v1/projects/{project:KAN}/releases/{release:1.4.0}" with body
      """
      {"name": "1.3.0", "startDate": "2030-04-01", "endDate": "2030-06-30"}
      """
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags?releaseId={release:1.3.0}"
    Then the response field "$" has 1 items
    And the response field "$[0].name" is "v1.3.0"

  Scenario: Above the bound, the oldest tags naming no release are dropped
    Given the repository "octo-org/other" is linked to the connection "GitHub"
    And GitHub pushes the tags "v3.0.1, v3.0.2, v3.0.3, v3.0.4" of "octo-org/backend" to the connection "GitHub"
    And GitHub pushes the tags "v3.0.1" of "octo-org/other" to the connection "GitHub"
    And the forge deliveries are processed
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases" with body
      """
      {"name": "3.0.1", "startDate": "2030-07-01", "endDate": "2030-07-31"}
      """
    And the client calls POST "/api/v1/projects/{project:KAN}/releases" with body
      """
      {"name": "3.0.4", "startDate": "2030-08-01", "endDate": "2030-08-31"}
      """
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags"
    Then the response field "$" has 2 items
    And the response field "$[0].releaseName" is "3.0.4"
    And the response field "$[0].repositoryPath" is "octo-org/backend"
    And the response field "$[1].releaseName" is "3.0.1"
    And the response field "$[1].repositoryPath" is "octo-org/other"

  Scenario: Unlinking a repository drops its stored tags
    Given GitHub pushes the tags "v2.0.0" of "octo-org/backend" to the connection "GitHub"
    And the forge deliveries are processed
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/scm/repositories/{repository:octo-org/backend}"
    Then the response status is 204
    Given the repository "octo-org/backend" is linked to the connection "GitHub"
    When the client calls POST "/api/v1/projects/{project:KAN}/releases" with body
      """
      {"name": "2.0.0", "startDate": "2030-07-01", "endDate": "2030-09-30"}
      """
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags"
    Then the response field "$" has 0 items

  Scenario: Deleting a release keeps its tags for a release created later with the name
    Given GitHub pushes the tags "v1.3.0" of "octo-org/backend" to the connection "GitHub"
    And the forge deliveries are processed
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/releases/{release:1.3.0}"
    Then the response status is 204
    When the client calls POST "/api/v1/projects/{project:KAN}/releases" with body
      """
      {"name": "1.3.0", "startDate": "2030-04-01", "endDate": "2030-06-30"}
      """
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags"
    Then the response field "$" has 1 items
    And the response field "$[0].name" is "v1.3.0"

  Scenario: Deleting a release keeps the stored tags within the bound
    Given GitHub pushes the tags "v9.0.1, v9.0.2, v9.0.3, v1.3.0" of "octo-org/backend" to the connection "GitHub"
    And the forge deliveries are processed
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/releases/{release:1.3.0}"
    Then the response status is 204
    When the client calls POST "/api/v1/projects/{project:KAN}/releases" with body
      """
      {"name": "1.3.0", "startDate": "2030-04-01", "endDate": "2030-06-30"}
      """
    And the client calls POST "/api/v1/projects/{project:KAN}/releases" with body
      """
      {"name": "9.0.1", "startDate": "2030-07-01", "endDate": "2030-07-31"}
      """
    And the client calls GET "/api/v1/projects/{project:KAN}/scm/release-tags"
    Then the response field "$" has 1 items
    And the response field "$[0].name" is "v1.3.0"
