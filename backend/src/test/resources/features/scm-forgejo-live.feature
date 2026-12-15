@forgejo-live
Feature: Live round trip with a local Forgejo (opt-in)

  Excluded from the default build (junit-platform.properties) and skipped unless KANOP_E2E_FORGEJO=1.
  Needs the Forgejo of docker/compose.forgejo.yml with its Actions runner (profile ci): organization kanop-test,
  repositories backend and frontend, user kanop-bot (FORGEJO_KANOP_TOKEN, the Kanop connection, write access)
  and user kanop-admin (FORGEJO_ADMIN_TOKEN: webhook, developer actions, cleanup). Forgejo posts its webhooks to
  a relay of the test server through host.docker.internal. Hooks, branches and tags are deleted after each
  scenario.

  Background:
    Given the user "alice" exists
    And the project "LIVE" exists with owner "alice"
    And the client is logged in as "alice"
    And the project "LIVE" has a live Forgejo connection "Local Forgejo"
    And the live Forgejo repository "kanop-test/backend" is linked to the connection "Local Forgejo"
    And the live Forgejo repository "kanop-test/backend" sends its webhooks to the connection "Local Forgejo"

  Scenario: A pushed commit, its CI run and a merged pull request become development links, the pull request is commented
    Given the story "Live traceability" exists in project "LIVE" created by "alice" with state ACCEPTED
    And the client calls PUT "/api/v1/projects/{project:LIVE}/scm/settings" with body
      """
      {"storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}", "closingKeywords": [], "commentOnReviews": true}
      """
    And the client calls PUT "/api/v1/me/forge-accounts/{connection:LIVE/Local Forgejo}" with body
      """
      {"login": "kanop-admin"}
      """
    And the response status is 200
    And the client calls POST "/api/v1/projects/{project:LIVE}/scm/connections/{connection:LIVE/Local Forgejo}/accounts/{forgeAccount:kanop-admin}/confirm"
    And the response status is 200
    When a commit referencing the story "Live traceability" with a passing workflow is pushed to a new branch of "kanop-test/backend" on Forgejo
    And a pull request of that branch referencing the story "Live traceability" is opened and merged on Forgejo
    Then within 90 seconds the story "Live traceability" has a COMMIT link, an ACTIVE BRANCH link and a MERGED REVIEW link
    And the REVIEW link of the story "Live traceability" is attributed to "alice"
    And within 60 seconds the pull request has a Kanop comment referencing the story "Live traceability"
    And within 120 seconds the commit link of the story "Live traceability" has the CI status SUCCESS

  Scenario: Kanop creates the story branch on Forgejo, then finds it there
    Given the story "Live branches" exists in project "LIVE" created by "alice" with state ACCEPTED
    And the live Forgejo repository "kanop-test/backend" has no branch for the story "Live branches"
    When the client calls POST "/api/v1/projects/{project:LIVE}/stories/{story:Live branches}/scm/branches"
    Then the response status is 200
    And the response field "$[0].repositoryPath" is "kanop-test/backend"
    And the response field "$[0].status" is "CREATED"
    And the live Forgejo repository "kanop-test/backend" has the branch of the story "Live branches"
    When the client calls POST "/api/v1/projects/{project:LIVE}/stories/{story:Live branches}/scm/branches"
    Then the response field "$[0].status" is "EXISTS"

  Scenario: A tag of the release version is listed on the release, then dropped when deleted on Forgejo
    Given the release "9.8.7" exists in project "LIVE" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    When the tag "v9.8.7" is created on the default branch of "kanop-test/backend" on Forgejo
    Then within 60 seconds the project "LIVE" lists 1 release tags
    When that tag is deleted on Forgejo
    Then within 60 seconds the project "LIVE" lists 0 release tags

  Scenario: An issue of the live Forgejo is listed and imported once as a sandbox story, its pull requests left out
    Given a Forgejo issue "Live imported Forgejo defect" labelled "bug,ui" exists in "kanop-test/backend"
    When the client lists the issues of "kanop-test/backend" in "LIVE" with the label of the live issue
    Then the response status is 200
    And the response field "$.items" has 1 items
    And the response field "$.items[0].number" is the number of the live issue
    And the response field "$.items[0].title" is "Live imported Forgejo defect"
    And the response field "$.items[0].labels" has 3 items
    And the response field "$.items[0].story" is null
    When the client calls GET "/api/v1/projects/{project:LIVE}/scm/repositories/{repository:kanop-test/backend}/issues?state=ALL&perPage=50"
    Then the response status is 200
    And no listed issue is a pull request of "kanop-test/backend" on Forgejo
    When the client imports the live issue of "kanop-test/backend" into "LIVE"
    Then the response status is 200
    And the response field "$[0].status" is "IMPORTED"
    When the client calls GET "/api/v1/projects/{project:LIVE}/stories/{story:Live imported Forgejo defect}"
    Then the response field "$.type" is "DEFECT"
    And the response field "$.state" is "SUGGESTED"
    When the client imports the live issue of "kanop-test/backend" into "LIVE"
    Then the response field "$[0].status" is "SKIPPED"
    When the client lists the issues of "kanop-test/backend" in "LIVE" with the label of the live issue
    Then the response field "$.items[0].story.name" is "Live imported Forgejo defect"

  Scenario: A status that an external CI posts through the Forgejo API is polled onto the commit link
    Given the story "Live status" exists in project "LIVE" created by "alice" with state ACCEPTED
    When a commit referencing the story "Live status" is pushed to a new branch of "kanop-test/backend" on Forgejo
    Then within 60 seconds the story "Live status" has a COMMIT link
    When an external CI posts the status success "kanop-live/external-ci" for that commit on Forgejo
    And the CI status poller runs
    Then 1 commits are known to the CI status poller
    And within 5 seconds the commit link of the story "Live status" has the CI status SUCCESS
