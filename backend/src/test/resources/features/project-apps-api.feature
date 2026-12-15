@apps
Feature: Project apps API

  The apps of the catalogue are defined in code. A project's Product Owner or Scrum Master switches them on and
  off; every reader of the project sees them. An app acts only while the project enabled it; switching it off
  keeps its data. The scenarios use the test app of the test sources.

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

  Scenario: Every app is listed, off until the project enables it
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/apps/test-app"
    Then the response status is 200
    And the response body matches
      """
      {"id": "test-app", "name": "Test app", "description": "An app that exists in the tests only.",
       "docsPath": "user-guide/apps/", "enabled": false, "active": false, "updatedAt": null, "updatedBy": null}
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/apps"
    Then the response status is 200
    And the response field "$[?(@.id == 'test-app')].enabled" is false
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response field "$.apps" has 0 items

  Scenario: The Product Owner enables an app; it acts and the project lists it
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/apps/test-app/enable"
    Then the response status is 200
    And the response field "$.enabled" is true
    And the response field "$.active" is true
    And the response field "$.updatedBy.username" is "po"
    And the response field "$.updatedAt" is not null
    And the app "test-app" is active in the project "KAN"
    And the hooks of the test app in the project "KAN" ran "enable"
    When the client calls POST "/api/v1/projects/{project:KAN}/apps/test-app/enable"
    Then the response status is 200
    And the hooks of the test app in the project "KAN" ran "enable"
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response body matches
      """
      {"apps": [{"id": "test-app", "active": true}]}
      """

  Scenario: The Scrum Master disables an app: it stops acting and its row is kept
    Given the app "test-app" is enabled in the project "KAN"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/apps/test-app/disable"
    Then the response status is 200
    And the response field "$.enabled" is false
    And the response field "$.active" is false
    And the response field "$.updatedBy.username" is "sm"
    And the app "test-app" is not active in the project "KAN"
    And the hooks of the test app in the project "KAN" ran "disable"
    When the client calls POST "/api/v1/projects/{project:KAN}/apps/test-app/disable"
    Then the response status is 200
    And the hooks of the test app in the project "KAN" ran "disable"
    When the client calls POST "/api/v1/projects/{project:KAN}/apps/test-app/enable"
    Then the response field "$.active" is true
    And the hooks of the test app in the project "KAN" ran "disable,enable"
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response field "$.apps[0].id" is "test-app"

  Scenario Outline: Only the Product Owner and the Scrum Master switch apps
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/apps/test-app/<action>"
    Then the response status is <status>

    Examples:
      | user  | action  | status |
      | po    | enable  | 200    |
      | sm    | enable  | 200    |
      | alice | enable  | 200    |
      | tm    | enable  | 403    |
      | sh    | enable  | 403    |
      | out   | enable  | 404    |
      | tm    | disable | 403    |
      | sh    | disable | 403    |
      | out   | disable | 404    |

  Scenario Outline: Every reader of the project sees the apps
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/apps"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | tm   | 200    |
      | sh   | 200    |
      | out  | 404    |

  Scenario: A reader outside a public project sees which apps act, not who switched them
    Given the project "KAN" is public
    And the app "test-app" is enabled in the project "KAN"
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/apps/test-app"
    Then the response status is 200
    And the response body matches
      """
      {"id": "test-app", "name": "Test app", "docsPath": "user-guide/apps/", "active": true,
       "enabled": null, "updatedAt": null, "updatedBy": null}
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/apps"
    Then the response field "$[?(@.id == 'test-app')].active" is true
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response field "$.apps[0].id" is "test-app"

  Scenario: An anonymous client cannot reach the apps
    When the client calls GET "/api/v1/projects/{project:KAN}/apps"
    Then the response status is 401

  Scenario: An unknown app is not found
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/apps/no-such-app/enable"
    Then the response status is 404
    And the response field "$.code" is "APP_NOT_FOUND"
    When the client calls GET "/api/v1/projects/{project:KAN}/apps/no-such-app"
    Then the response status is 404

  Scenario: The apps of an archived project are read only
    Given the project "KAN" is archived
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/apps/test-app/enable"
    Then the response status is 403
    When the client calls GET "/api/v1/projects/{project:KAN}/apps"
    Then the response status is 200

  Scenario: Open pages of the project learn that an app was switched
    Given "tm" opens an event stream
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/apps/test-app/enable"
    Then the response status is 200
    And the event stream of "tm" receives "project.updated" with
      | $.projectId       | {project:KAN} |
      | $.item.apps[0].id | test-app      |
