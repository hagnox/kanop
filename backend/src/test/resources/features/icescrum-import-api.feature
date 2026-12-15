Feature: iceScrum project import

  The project import also takes an iceScrum export, version 7 or later: the XML file alone, or the zip iceScrum
  writes with the XML at its root and the files under attachments/. The same preview and creation as for a Kanop
  export apply. What Kanop has no place for is listed in the preview warnings, and XML with a DOCTYPE is refused
  before anything is read from it.

  Background:
    Given the user "alice" exists
    And the user "ada.frost" exists
    And the user "bo.snow" exists
    And the user "cy.hail" exists
    And the user "di.sleet" exists
    And the client is logged in as "alice"

  Scenario: The zip export of iceScrum previews and creates the project with its links, people and file
    When the client uploads the iceScrum file "icescrum-v7.xml" zipped with its attachments
    Then the response status is 200
    And the response field "$.source" is "ICESCRUM"
    And the response field "$.sourceVersion" is "7.55"
    And the response field "$.project.pkey" is "ICE"
    And the response field "$.project.name" is "Ice demo"
    And the response field "$.keyTaken" is false
    And the response field "$.counts.releases" is the number 1
    And the response field "$.counts.sprints" is the number 1
    And the response field "$.counts.features" is the number 1
    And the response field "$.counts.actors" is the number 2
    And the response field "$.counts.stories" is the number 3
    And the response field "$.counts.tasks" is the number 3
    And the response field "$.counts.acceptanceTests" is the number 1
    And the response field "$.counts.comments" is the number 2
    And the response field "$.counts.attachments" is the number 1
    And the response field "$.users" has 4 items
    And the response field "$.errors" has 0 items
    And the response text contains "Not imported or changed: 1 link attachments"
    And the response text contains "Texts written in Textile are kept as they are: they are not converted to Markdown"
    When the client creates the import with the key "ICE" and everyone mapped to themselves
    Then the response status is 201
    And the response field "$.privateProject" is true
    And the audit trail holds the PROJECT_IMPORTED event "iceScrum export 7.55: 3 stories, 1 attachments, 0 documentation files" on the project "ICE"
    When the client calls GET "/api/v1/projects/{project:ICE}/export"
    Then the response status is 200
    And the client keeps the response body as the export "imported"
    And the export "imported" has the stories item "Sign up with an email" with the field "state" set to "IN_PROGRESS"
    And the export "imported" has the stories item "Sign up with an email" with the field "description" set to "As a Visitor, I can sign up with my email."
    And the export "imported" has the story "Sign up with an email" linked to the actors "Visitor"
    And the export "imported" has the story "Reset a password" linked to the actors "Member"
    And the export "imported" has the stories item "Reset a password" with the field "state" set to "ESTIMATED"
    And the export "imported" has the stories item "Error page shows a stack trace" with the field "type" set to "DEFECT"
    And the export "imported" has the tasks item "Build the form" with the field "color" set to "#ffcc01"
    And the export "imported" has the tasks item "Fix the staging certificate" with the field "type" set to "URGENT"
    And the export "imported" has 1 items in "attachments"

  Scenario: The bare XML file imports without its files, and says so
    When the client uploads the iceScrum file "icescrum-v7.xml"
    Then the response status is 200
    And the response field "$.source" is "ICESCRUM"
    And the response field "$.counts.stories" is the number 3
    And the response field "$.counts.attachments" is the number 0
    And the response text contains "Not imported or changed: 1 files (only the zip export holds them)"

  Scenario Outline: An iceScrum file that cannot be imported is refused with a clear message
    When the client uploads the iceScrum file "<file>"
    Then the response status is 400
    And the response field "$.code" is "IMPORT_CORRUPTED"
    And the response text contains "<message>"

    Examples:
      | file                     | message                                              |
      | icescrum-r6.xml          | iceScrum exports before version 7 cannot be imported |
      | icescrum-truncated.xml   | The iceScrum export cannot be read: line             |

  Scenario Outline: XML with a DOCTYPE is refused without reading any entity
    When the client uploads the iceScrum file "<file>"
    Then the response status is 400
    And the response field "$.code" is "IMPORT_CORRUPTED"
    And the response text contains "A DOCTYPE is not accepted"
    And the response body does not contain "root:"
    And no project has the key "<key>"

    Examples:
      | file                             | key  |
      | icescrum-internal-entities.xml   | BOMB |
      | icescrum-external-entity.xml     | XXE  |
