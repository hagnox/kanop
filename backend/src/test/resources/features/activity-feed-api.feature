Feature: Header notifications API (recent story activities of the user's projects)

  Background:
    Given the user "alice" exists
    And the user "po" exists with first name "Paula" and last name "Owner"
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"

  Scenario: Story creations and state changes by others are listed newest first, with their project and story
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "type": "USER_STORY"}
      """
    And the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}" with body
      """
      {"name": "Login", "type": "USER_STORY", "businessValue": 5}
      """
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/accept"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments" with body
      """
      {"body": "Ready"}
      """
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/me/activities"
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[0].code" is "STATE"
    And the response field "$[0].newValue" is "ACCEPTED"
    And the response field "$[0].unread" is true
    And the response field "$[0].projectPkey" is "KAN"
    And the response field "$[0].storyId" is the id "{story:Login}"
    And the response field "$[0].storyName" is "Login"
    And the response field "$[0].user.firstName" is "Paula"
    And the response field "$[1].code" is "CREATED"

  Scenario: The user's own activities are not listed
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "type": "USER_STORY"}
      """
    When the client calls GET "/api/v1/me/activities"
    Then the response status is 200
    And the response field "$" has 0 items
    When the client calls GET "/api/v1/me/activities/unread-count"
    Then the response field "$.count" is the number 0

  Scenario: Marking as read clears the unread count and the unread marks until a new activity
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "type": "USER_STORY"}
      """
    And the client is logged in as "sh"
    When the client calls GET "/api/v1/me/activities/unread-count"
    Then the response status is 200
    And the response field "$.count" is the number 1
    When the client calls POST "/api/v1/me/activities/read"
    Then the response status is 204
    When the client calls GET "/api/v1/me/activities/unread-count"
    Then the response field "$.count" is the number 0
    When the client calls GET "/api/v1/me/activities"
    Then the response field "$" has 1 items
    And the response field "$[0].unread" is false
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/accept"
    And the client is logged in as "sh"
    When the client calls GET "/api/v1/me/activities/unread-count"
    Then the response field "$.count" is the number 1
    When the client calls GET "/api/v1/me/activities"
    Then the response field "$[0].unread" is true
    And the response field "$[1].unread" is false

  Scenario: Activities of projects the user does not belong to are not listed, even public ones
    Given the project "KAN" is public
    And the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "type": "USER_STORY"}
      """
    And the client is logged in as "out"
    When the client calls GET "/api/v1/me/activities"
    Then the response status is 200
    And the response field "$" has 0 items
    When the client calls GET "/api/v1/me/activities/unread-count"
    Then the response field "$.count" is the number 0

  Scenario: A removed member no longer sees the project's activities
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "type": "USER_STORY"}
      """
    And "tm" is no longer a member of project "KAN"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/me/activities"
    Then the response field "$" has 0 items

  Scenario: The project owner sees the activities of the members
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "type": "USER_STORY"}
      """
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/me/activities"
    Then the response field "$" has 1 items

  Scenario: A deleted story disappears from the notifications
    Given the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories" with body
      """
      {"name": "Login", "type": "USER_STORY"}
      """
    And the client calls DELETE "/api/v1/projects/{project:KAN}/stories/{story:Login}"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/me/activities"
    Then the response field "$" has 0 items

  Scenario: The notifications work with an API bearer token
    Given the client has a bearer token for the user "tm"
    And the client does not send the CSRF token
    When the client calls POST "/api/v1/me/activities/read"
    Then the response status is 204

  Scenario: Marking as read requires the CSRF token in a browser session
    Given the client is logged in as "tm"
    And the client does not send the CSRF token
    When the client calls POST "/api/v1/me/activities/read"
    Then the response status is 403

  Scenario: The notifications require authentication
    When the client calls GET "/api/v1/me/activities"
    Then the response status is 401
    When the client calls GET "/api/v1/me/activities/unread-count"
    Then the response status is 401
    When the client calls POST "/api/v1/me/activities/read"
    Then the response status is 401
