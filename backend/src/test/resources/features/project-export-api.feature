Feature: Project export

  The product owner or the scrum master exports a whole project as a zip: project.json (format
  kanop-project-export, version 1) and the attached files. LP.3b imports it back.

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
    And the feature "Search" exists in project "KAN"
    And the story "Login" exists in project "KAN" created by "tm"
    And the story "Logout" exists in project "KAN" created by "po"
    And the story "Logout" depends on the story "Login"
    And the actor "Customer" exists in project "KAN"
    And the story "Login" names the actor "Customer"
    And the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the acceptance test "Wrong password" exists for the story "Login"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the story "Login" is planned in the sprint "S1"
    And the project "KAN" has the tags "Front"
    And the story "Login" is tagged "Front"
    And "sh" already follows the story "Login"
    And the comment "Looks good" exists on the story "Login" by "tm"
    And the file "spec.pdf" is attached to the story "Login"
    And the doc page "Guide" exists in project "KAN"
    And the diagram "flow.svg" is attached to the doc page "Guide"

  Scenario: The product owner downloads the zip with the JSON document and the files
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/export"
    Then the response status is 200
    And the response header "Content-Type" is "application/zip"
    And the response body is a project export
    And the export holds 3 entries
    And the export field "$.format" is "kanop-project-export"
    And the export field "$.formatVersion" is "1"
    And the export field "$.exportedBy" is "po"
    And the export field "$.project.pkey" is "KAN"
    And the export holds the file of the export field "$.attachments[0].file" with the fixture "a PDF"
    And the export holds the file of the export field "$.docAttachments[0].file" with the fixture "a draw.io diagram"
    And the audit trail holds 1 PROJECT_EXPORTED event by "po" on the project "KAN"

  Scenario: The document holds every kind of item with its links
    Given the client is logged in as "sm"
    And the client calls POST "/api/v1/projects/{project:KAN}/notes-templates" with body
      """
      {"name": "Notes", "format": "HTML", "sections": [{"storyType": "DEFECT", "tags": ["Front"], "lineTemplate": "<li>{story.name}</li>"}]}
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/export"
    Then the response status is 200
    And the response body is a project export
    And the export field "$.stories" has 2 items
    And the export field "$.stories[0].name" is "Login"
    And the export field "$.stories[0].sprintId" is the id of the export field "$.sprints[0].id"
    And the export field "$.stories[0].tags" has 1 item
    And the export field "$.stories[0].tags[0]" is "Front"
    And the export field "$.stories[0].followerIds[0]" is the id of the export user "sh"
    And the export field "$.stories[0].creatorId" is the id of the export user "tm"
    And the export field "$.stories[1].dependsOnId" is the id of the export field "$.stories[0].id"
    And the export field "$.actors[0].name" is "Customer"
    And the export field "$.stories[0].actorIds" has 1 item
    And the export field "$.stories[0].actorIds[0]" is the id of the export field "$.actors[0].id"
    And the export field "$.stories[1].actorIds" has 0 items
    And the export field "$.sprints[0].releaseId" is the id of the export field "$.releases[0].id"
    And the export field "$.releases[0].name" is "R1"
    And the export field "$.features[0].name" is "Search"
    And the export field "$.tasks[0].name" is "Write form"
    And the export field "$.tasks[0].storyId" is the id of the export field "$.stories[0].id"
    And the export field "$.acceptanceTests[0].name" is "Wrong password"
    And the export field "$.acceptanceTests[0].storyId" is the id of the export field "$.stories[0].id"
    And the export field "$.comments[0].body" is "Looks good"
    And the export field "$.comments[0].targetType" is "STORY"
    And the export field "$.comments[0].targetId" is the id of the export field "$.stories[0].id"
    And the export field "$.attachments[0].targetType" is "STORY"
    And the export field "$.attachments[0].name" is "spec.pdf"
    And the export field "$.docPages[0].title" is "Guide"
    And the export field "$.docAttachments[0].pageId" is the id of the export field "$.docPages[0].id"
    And the export field "$.tags[0].name" is "Front"
    And the export field "$.notesTemplates[0].format" is "HTML"
    And the export field "$.notesTemplates[0].sections[0].storyType" is "DEFECT"
    And the export field "$.notesTemplates[0].sections[0].tags[0]" is "Front"
    And the export field "$.notesTemplates[0].sections[0].lineTemplate" is "<li>{story.name}</li>"
    And the export field "$.members" has 6 items
    And the export user "alice" has the email "alice@example.org"

  Scenario Outline: Only the product owner and the scrum master may export
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/export"
    Then the response status is <status>
    And the audit trail holds 0 PROJECT_EXPORTED events by "<user>" on the project "KAN"

    Examples:
      | user | status |
      | tm   | 403    |
      | sh   | 403    |
      | out  | 404    |

  Scenario: An anonymous client is refused
    When the client calls GET "/api/v1/projects/{project:KAN}/export"
    Then the response status is 401

  Scenario: An archived project can still be exported
    Given the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/export"
    Then the response status is 200
    And the response body is a project export
    And the export field "$.project.archived" is "true"
