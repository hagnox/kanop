Feature: Release and sprint notes API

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
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state DONE
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Fix <b> & _x_" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Search" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Report" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Fix <b> & _x_" has the type DEFECT
    And the story "Login" is done in the sprint "S1"
    And the story "Fix <b> & _x_" is done in the sprint "S1"
    And the story "Search" is planned in the sprint "S1"
    And the story "Report" is done in the sprint "S2"
    And the project "KAN" has the tags "Front"
    And the story "Report" is tagged "Front"

  Scenario Outline: Everyone who sees the project reads the templates
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/notes-templates" with body
      """
      {"name": "Notes", "format": "MARKDOWN", "sections": [{"lineTemplate": "- {story.name}"}]}
      """
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/notes-templates"
    Then the response status is <status>

    Examples:
      | user | status |
      | tm   | 200    |
      | sh   | 200    |
      | out  | 404    |

  Scenario: An anonymous client cannot read the templates
    When the client calls GET "/api/v1/projects/{project:KAN}/notes-templates"
    Then the response status is 401

  Scenario Outline: Only the Product Owner and the Scrum Master manage templates
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/notes-templates" with body
      """
      {"name": "Notes", "format": "HTML"}
      """
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 201    |
      | sm   | 201    |
      | tm   | 403    |
      | sh   | 403    |

  Scenario: A Product Owner creates, changes and deletes a template; names are unique ignoring case
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/notes-templates" with body
      """
      {"name": "Notes", "format": "MARKDOWN", "header": "# Notes",
       "sections": [{"header": "## Features", "storyType": "USER_STORY", "tags": ["Front", "front", " Back "],
                     "lineTemplate": "- {story.name}"}]}
      """
    Then the response status is 201
    And the response field "$.position" is the number 1
    And the response field "$.sections[0].storyType" is "USER_STORY"
    And the response field "$.sections[0].tags" has 2 items
    And the response field "$.sections[0].tags[1]" is "Back"
    When the client calls POST "/api/v1/projects/{project:KAN}/notes-templates" with body
      """
      {"name": " NOTES ", "format": "HTML"}
      """
    Then the response status is 409
    And the response field "$.code" is "NOTES_TEMPLATE_NAME_TAKEN"
    When the client calls PUT "/api/v1/projects/{project:KAN}/notes-templates/{notes:Notes}" with body
      """
      {"name": "Release notes", "format": "HTML", "sections": [{"lineTemplate": "<li>{story.name}</li>"}]}
      """
    Then the response status is 200
    And the response field "$.format" is "HTML"
    And the response field "$.header" is null
    And the response field "$.sections" has 1 items
    And the response field "$.sections[0].storyType" is null
    When the client calls DELETE "/api/v1/projects/{project:KAN}/notes-templates/{notes:Release notes}"
    Then the response status is 204
    When the client calls GET "/api/v1/projects/{project:KAN}/notes-templates/{notes:Release notes}"
    Then the response status is 404
    And the response field "$.code" is "NOTES_TEMPLATE_NOT_FOUND"

  Scenario: A template needs a format and every section a line template
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/notes-templates" with body
      """
      {"name": "Notes", "sections": [{"header": "## Features"}]}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario: A new project starts with the Markdown and HTML release notes templates
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/projects" with body
      """
      {"pkey": "NEW1", "name": "New", "startDate": "2026-01-05", "privateProject": true}
      """
    Then the response status is 201
    When the client calls GET "/api/v1/projects/{project:NEW1}/notes-templates"
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[0].name" is "Release notes (Markdown)"
    And the response field "$[0].format" is "MARKDOWN"
    And the response field "$[0].sections[0].storyType" is "USER_STORY"
    And the response field "$[0].sections[1].storyType" is "DEFECT"
    And the response field "$[1].name" is "Release notes (HTML)"
    And the response field "$[1].format" is "HTML"

  Scenario: The sprint notes list its done stories by section, with values escaped for Markdown
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/notes-templates" with body
      """
      {"name": "Notes", "format": "MARKDOWN", "header": "# {project.name} {release.name} - sprint {sprint.number}",
       "sections": [
         {"header": "\n## New features\n", "storyType": "USER_STORY", "lineTemplate": "- [{story.ref}]({story.url}) {story.name}"},
         {"header": "\n## Bug fixes\n", "storyType": "DEFECT", "lineTemplate": "- [{story.ref}]({story.url}) {story.name}"},
         {"header": "\n## Technical\n", "storyType": "TECHNICAL", "lineTemplate": "- {story.name}"}]}
      """
    And the client is logged in as "sh"
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/notes?templateId={notes:Notes}"
    Then the response status is 200
    And the response field "$.format" is "MARKDOWN"
    And the response field "$.fileName" is "KAN-sprint-1-notes.md"
    And the notes text is
      """
      # Project KAN R1 - sprint 1

      ## New features

      - [KAN-1]({base}/projects/{project:KAN}/backlog?story={story:Login}) Login

      ## Bug fixes

      - [KAN-2]({base}/projects/{project:KAN}/backlog?story={story:Fix <b> & _x_}) Fix \<b\> & \_x\_
      """

  Scenario: The release notes cover every sprint, filter by tag and escape values for HTML
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/notes-templates" with body
      """
      {"name": "Notes", "format": "HTML", "header": "<h1>{project.name} {release.name}</h1>",
       "footer": "<p>{unknown.value} {sprint.number}</p>",
       "sections": [
         {"header": "<ul>", "footer": "</ul>", "storyType": "USER_STORY", "tags": ["front"],
          "lineTemplate": "<li>{story.ref} {story.name} (sprint {story.sprint})</li>"},
         {"lineTemplate": "<li>{story.ref} {story.name} (sprint {story.sprint})</li>", "storyType": "DEFECT"}]}
      """
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R1}/notes?templateId={notes:Notes}"
    Then the response status is 200
    And the response field "$.format" is "HTML"
    And the response field "$.fileName" is "KAN-r1-notes.html"
    And the notes text is
      """
      <h1>Project KAN R1</h1>
      <ul>
      <li>KAN-4 Report (sprint 2)</li>
      </ul>
      <li>KAN-2 Fix &lt;b&gt; &amp; _x_ (sprint 1)</li>
      <p>{unknown.value} </p>
      """

  Scenario: Notes cannot use the template of another project nor a sprint of another project
    Given the project "OTH" exists with owner "alice"
    And the client is logged in as "alice"
    And the client calls POST "/api/v1/projects/{project:OTH}/notes-templates" with body
      """
      {"name": "Other", "format": "MARKDOWN"}
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/notes?templateId={notes:Other}"
    Then the response status is 404
    And the response field "$.code" is "NOTES_TEMPLATE_NOT_FOUND"
    When the client calls GET "/api/v1/projects/{project:OTH}/sprints/{sprint:S1}/notes?templateId={notes:Other}"
    Then the response status is 404
    And the response field "$.code" is "SPRINT_NOT_FOUND"
    When the client calls GET "/api/v1/projects/{project:OTH}/releases/{release:R1}/notes?templateId={notes:Other}"
    Then the response status is 404
    And the response field "$.code" is "RELEASE_NOT_FOUND"
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/releases/{release:R1}/notes?templateId={notes:Other}"
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"
