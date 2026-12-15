@gitlab-live
Feature: Live round trip with a local GitLab (opt-in)

  Excluded from the default build (junit-platform.properties) and skipped unless KANOP_E2E_GITLAB=1.
  Needs the GitLab of docker/compose.gitlab.yml (group kanop-test, projects backend and frontend),
  GITLAB_KANOP_TOKEN (Kanop connection, Developer) and GITLAB_ROOT_TOKEN (webhook, developer
  actions, cleanup). GitLab posts its webhooks to a relay of the test server through
  host.docker.internal. Hooks and branches are deleted after each scenario.

  Background:
    Given the user "alice" exists
    And the project "LIVE" exists with owner "alice"
    And the client is logged in as "alice"
    And the project "LIVE" has a live GitLab connection "Local GitLab"
    And the live GitLab repository "kanop-test/backend" is linked to the connection "Local GitLab"
    And the live GitLab repository "kanop-test/backend" sends its webhooks to the connection "Local GitLab"

  Scenario: A pushed commit and a merged merge request become development links, and the merge request is commented
    Given the story "Live traceability" exists in project "LIVE" created by "alice" with state ACCEPTED
    And the client calls PUT "/api/v1/projects/{project:LIVE}/scm/settings" with body
      """
      {"storyPattern": "{prefix}-{uid}", "taskPattern": "{prefix}-T{uid}", "closingKeywords": [], "commentOnReviews": true}
      """
    When a commit referencing the story "Live traceability" is pushed to a new branch of "kanop-test/backend" on GitLab
    And a merge request of that branch referencing the story "Live traceability" is opened and merged on GitLab
    Then within 90 seconds the story "Live traceability" has a COMMIT link, an ACTIVE BRANCH link and a MERGED REVIEW link
    And within 60 seconds the merge request has a Kanop comment referencing the story "Live traceability"

  Scenario: Kanop creates the story branch in the repositories of the story's tasks
    Given the live GitLab repository "kanop-test/frontend" is linked to the connection "Local GitLab"
    And the client calls POST "/api/v1/projects/{project:LIVE}/story-templates" with body
      """
      {"name": "Full stack", "storyType": "USER_STORY", "tasks": [
        {"name": "API", "repositoryId": {repository:kanop-test/backend}},
        {"name": "UI", "repositoryId": {repository:kanop-test/frontend}},
        {"name": "Review"}]}
      """
    And the client calls POST "/api/v1/projects/{project:LIVE}/stories" with body
      """
      {"name": "Live branches", "templateId": {template:Full stack}}
      """
    And the live GitLab repositories "kanop-test/backend" and "kanop-test/frontend" have no branch for the story "Live branches"
    When the client calls POST "/api/v1/projects/{project:LIVE}/stories/{story:Live branches}/scm/branches"
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[0].repositoryPath" is "kanop-test/backend"
    And the response field "$[0].branch" is "feature/LIVE-1-live-branches"
    And the response field "$[0].status" is "CREATED"
    And the response field "$[1].repositoryPath" is "kanop-test/frontend"
    And the response field "$[1].status" is "CREATED"
    And the live GitLab repository "kanop-test/backend" has the branch of the story "Live branches"
    And the live GitLab repository "kanop-test/frontend" has the branch of the story "Live branches"
    And the story "Live branches" has 2 dev links
    When the client calls POST "/api/v1/projects/{project:LIVE}/stories/{story:Live branches}/scm/branches"
    Then the response status is 200
    And the response field "$[0].status" is "EXISTS"
    And the response field "$[1].status" is "EXISTS"

  Scenario: An issue of the live GitLab is listed and imported once as a sandbox story
    Given a GitLab issue "Live imported defect" labelled "bug,ui" exists in "kanop-test/backend"
    When the client lists the issues of "kanop-test/backend" in "LIVE" with the label of the live issue
    Then the response status is 200
    And the response field "$.items" has 1 items
    And the response field "$.items[0].number" is the number of the live issue
    And the response field "$.items[0].title" is "Live imported defect"
    And the response field "$.items[0].story" is null
    When the client imports the live issue of "kanop-test/backend" into "LIVE"
    Then the response status is 200
    And the response field "$[0].status" is "IMPORTED"
    When the client calls GET "/api/v1/projects/{project:LIVE}/stories/{story:Live imported defect}"
    Then the response field "$.type" is "DEFECT"
    And the response field "$.state" is "SUGGESTED"
    When the client imports the live issue of "kanop-test/backend" into "LIVE"
    Then the response field "$[0].status" is "SKIPPED"
    When the client lists the issues of "kanop-test/backend" in "LIVE" with the label of the live issue
    Then the response field "$.items[0].story.name" is "Live imported defect"
