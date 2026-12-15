Feature: Story color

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

  Scenario: A story has no color until one is set, keeps it when omitted and loses it when cleared
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the response field "$.color" is null
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login", "type": "USER_STORY", "color": "#3366FF"}
      """
    Then the response status is 200
    And the response field "$.color" is "#3366FF"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login v2", "type": "USER_STORY"}
      """
    Then the response status is 200
    And the response field "$.color" is "#3366FF"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories"
    Then the response field "$[0].color" is "#3366FF"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login v2}" with body
      """
      {"name": "Login v2", "type": "USER_STORY", "color": ""}
      """
    Then the response status is 200
    And the response field "$.color" is null

  Scenario: A story is created with its color
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Delivery", "type": "TECHNICAL", "color": "#00aa55"}
      """
    Then the response status is 201
    And the response field "$.color" is "#00aa55"

  Scenario Outline: An invalid color is rejected
    Given the story "Login" exists in project "KAN" created by "tm"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login", "type": "USER_STORY", "color": "<color>"}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Other", "type": "USER_STORY", "color": "<color>"}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

    Examples:
      | color    |
      | red      |
      | #12345   |
      | #1234567 |
      | 123456   |
      | #gg0000  |

  Scenario Outline: The color follows the rights of editing the story
    Given the story "Login" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login", "type": "USER_STORY", "color": "#ff0000"}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | po    | 200    |
      | sm    | 403    |
      | tm    | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: The color change shows in the story activity
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "type": "USER_STORY"}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login", "type": "USER_STORY", "color": "#ff0000"}
      """
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/activities"
    Then the response status is 200
    And the response field "$[0].code" is "UPDATED"
    And the response field "$[0].field" is "color"
    And the response field "$[0].newValue" is "#ff0000"

  Scenario: A story template gives its color to the stories created from it
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": "Delivery", "storyType": "TECHNICAL", "color": "#00aa55"}
      """
    Then the response status is 201
    And the response field "$.color" is "#00aa55"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Ship 1.2", "templateId": {template:Delivery}}
      """
    Then the response status is 201
    And the response field "$.color" is "#00aa55"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Ship 1.3", "templateId": {template:Delivery}, "color": "#112233"}
      """
    Then the response field "$.color" is "#112233"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Ship 1.4", "templateId": {template:Delivery}, "color": ""}
      """
    Then the response field "$.color" is null

  Scenario: A template color is kept when omitted, cleared with an empty string and validated
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/story-templates" with body
      """
      {"name": "Delivery", "color": "#00aa55"}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/story-templates/{template:Delivery}" with body
      """
      {"name": "Delivery", "description": "Ship it"}
      """
    Then the response status is 200
    And the response field "$.color" is "#00aa55"
    When the client calls PUT "/api/v1/projects/{project:KAN}/story-templates/{template:Delivery}" with body
      """
      {"name": "Delivery", "color": ""}
      """
    Then the response field "$.color" is null
    When the client calls PUT "/api/v1/projects/{project:KAN}/story-templates/{template:Delivery}" with body
      """
      {"name": "Delivery", "color": "blue"}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario: A copy and the parts of a split keep the color
    Given the story "Login" exists in project "KAN" created by "tm"
    And the client is logged in as "po"
    And the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login", "type": "USER_STORY", "color": "#abcdef"}
      """
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/copy"
    Then the response status is 201
    And the response field "$.color" is "#abcdef"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/split" with body
      """
      {"names": ["Login form", "Login errors"]}
      """
    Then the response status is 200
    And the response field "$[0].color" is "#abcdef"
    And the response field "$[1].color" is "#abcdef"
