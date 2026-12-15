Feature: Email notifications to story followers

  Background:
    Given the user "alice" exists
    And the user "po" exists with first name "Paula" and last name "Owner"
    And the user "sm" exists with first name "Sam" and last name "Master"
    And the user "tm" exists with first name "Tom" and last name "Member"
    And the user "sh" exists with first name "Sara" and last name "Holder"
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the story "Login" exists in project "KAN" created by "tm"
    And "tm" already follows the story "Login"
    And "sh" already follows the story "Login"

  Scenario: A new comment is mailed to the followers but not to its author
    Given "po" already follows the story "Login"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments" with body
      """
      {"body": "Needs a captcha"}
      """
    Then the response status is 201
    And 2 emails were sent
    And the email to "sh" has the subject "[Kanop] Project KAN · KAN-1 Login: new comment by Paula Owner"
    And the email to "sh" contains "Hello Sara, here is the latest from the project Project KAN."
    And the email to "sh" contains "Paula Owner commented on KAN-1 Login:\n\n    Needs a captcha\n\nOpen the story: http://localhost:8080/projects/{project:KAN}/backlog?story={story:Login}"
    And the email to "sh" contains "you follow this story."
    And the email to "sh" contains "turn off email notifications in your preferences: http://localhost:8080/settings/notifications"
    And the emails come from "Kanop <kanop@localhost>"
    And the email to "tm" has the subject "[Kanop] Project KAN · KAN-1 Login: new comment by Paula Owner"
    And no email was sent to "po"

  Scenario: The mail follows the language of the recipient
    Given the user "sh" reads emails in "fr"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments" with body
      """
      {"body": "Il faut un captcha"}
      """
    Then the email to "sh" has the subject "[Kanop] Project KAN · KAN-1 Login : nouveau commentaire de Paula Owner"
    And the email to "sh" contains "Bonjour Sara, voici les nouveautés du projet Project KAN."
    And the email to "sh" contains "vous suivez cette story."
    And the email to "sh" contains "Paula Owner a commenté KAN-1 Login :"
    And the email to "sh" contains "Ouvrir la story : http://localhost:8080/projects/"
    And the email to "tm" contains "Hello Tom,"

  Scenario: A long comment is truncated in the mail
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments" with a comment of 1500 characters
    Then the response status is 201
    And the email to "sh" contains "x…"
    And the email to "sh" is shorter than 1500 characters

  Scenario: An edited comment is announced without its text
    Given the comment "Draft" exists on the story "Login" by "po"
    And the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/comments/{comment:Draft}" with body
      """
      {"body": "Secret rewrite"}
      """
    Then the response status is 200
    And the email to "sh" has the subject "[Kanop] Project KAN · KAN-1 Login: comment edited by Paula Owner"
    And the email to "sh" contains "Paula Owner edited a comment on KAN-1 Login."
    And the email to "sh" does not contain "Secret rewrite"

  Scenario: A comment on a task sends nothing
    Given the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/tasks/{task:Write form}/comments" with body
      """
      {"body": "Use the design system"}
      """
    Then the response status is 201
    And 0 emails were sent

  Scenario: Followers who opted out, are disabled or lost access get nothing
    Given the user "out" exists
    And "out" already follows the story "Login"
    And the user "sh" turned off email notifications
    And the user "tm" is disabled
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments" with body
      """
      {"body": "Anyone?"}
      """
    Then the response status is 201
    And 0 emails were sent

  Scenario: A follower removed from a private project gets nothing
    Given "sh" is no longer a member of project "KAN"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments" with body
      """
      {"body": "Members only"}
      """
    Then the response status is 201
    And no email was sent to "sh"
    And the email to "tm" contains "Members only"

  Scenario: A follower removed from a public project still gets the mails
    Given "sh" is no longer a member of project "KAN"
    And the project "KAN" is public
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments" with body
      """
      {"body": "Open to all"}
      """
    Then the email to "sh" contains "Open to all"

  Scenario: Accepting a story announces the state change
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/accept"
    Then the response status is 200
    And 2 emails were sent
    And the email to "sh" has the subject "[Kanop] Project KAN · KAN-1 Login: Suggested → Accepted"
    And the email to "sh" contains "KAN-1 Login: Suggested → Accepted (by Paula Owner)"

  Scenario: State names are localized
    Given the user "sh" reads emails in "fr"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/accept"
    Then the email to "sh" has the subject "[Kanop] Project KAN · KAN-1 Login : Suggérée → Acceptée"
    And the email to "sh" contains "(par Paula Owner)"

  Scenario: The actor of a state change gets nothing
    Given the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Login}/follow"
    And the client is logged in as "po"
    And the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/accept"
    Then no email was sent to "po"
    And the email to "tm" contains "Suggested → Accepted"

  Scenario: Estimating a story announces it, re-estimating does not
    Given the story "Search" exists in project "KAN" created by "tm" with state ACCEPTED
    And "sh" already follows the story "Search"
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Search}/estimate" with body
      """
      {"effort": 3}
      """
    Then the response status is 200
    And the email to "sh" has the subject "[Kanop] Project KAN · KAN-2 Search: Accepted → Estimated"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Search}/estimate" with body
      """
      {"effort": 5}
      """
    Then the response status is 200
    And 1 emails were sent

  Scenario: Planning a story in a running sprint announces it as in progress
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Search" exists in project "KAN" created by "tm" with state ESTIMATED
    And "sh" already follows the story "Search"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Search}/plan" with body
      """
      {"sprintId": {sprint:S1}}
      """
    Then the response status is 200
    And the email to "sh" has the subject "[Kanop] Project KAN · KAN-2 Search: Estimated → In progress"

  Scenario: Finishing the last task of a story announces it as done
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Search" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Search" is started in the sprint "S1"
    And the task "Index" exists in the story "Search" with state IN_PROGRESS and estimation 2
    And "sh" already follows the story "Search"
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Index}/state" with body
      """
      {"state": "DONE"}
      """
    Then the response status is 200
    And the email to "sh" has the subject "[Kanop] Project KAN · KAN-2 Search: In progress → Done"

  Scenario: Closing a sprint sends one grouped mail per follower
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the story "Search" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Export" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Search" is started in the sprint "S1"
    And the story "Export" is started in the sprint "S1"
    And "sh" already follows the story "Search"
    And "sh" already follows the story "Export"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/close"
    Then the response status is 200
    And 1 emails were sent
    And the email to "sh" has the subject "[Kanop] Project KAN: 2 stories changed"
    And the email to "sh" contains "KAN-2 Search: Sprint 1 closed: In progress → Planned (by Sam Master)"
    And the email to "sh" contains "KAN-3 Export: Sprint 1 closed: In progress → Planned (by Sam Master)"
    And the email to "sh" contains "you follow these stories."

  Scenario: Closing the last sprint announces the return to the backlog
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Search" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Search" is started in the sprint "S1"
    And "sh" already follows the story "Search"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/close"
    Then the response status is 200
    And the email to "sh" has the subject "[Kanop] Project KAN · KAN-2 Search: In progress → Estimated"
    And the email to "sh" contains "KAN-2 Search: Sprint 1 closed: In progress → Estimated (by Sam Master)"

  Scenario: Starting a sprint announces its stories as in progress
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the story "Search" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Search" is planned in the sprint "S1"
    And "sh" already follows the story "Search"
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/sprints/{sprint:S1}/activate"
    Then the response status is 200
    And the email to "sh" contains "KAN-2 Search: Sprint 1 started: Planned → In progress (by Sam Master)"

  Scenario: A long story name is shortened in the subject only
    Given the story "A story name long enough to be cut in the subject line of the mail" exists in project "KAN" created by "tm"
    And "sh" already follows the story "A story name long enough to be cut in the subject line of the mail"
    And the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:A story name long enough to be cut in the subject line of the mail}/accept"
    Then the email to "sh" has the subject "[Kanop] Project KAN · KAN-2 A story name long enough to be cut in the subject line of th…: Suggested → Accepted"
    And the email to "sh" contains "KAN-2 A story name long enough to be cut in the subject line of the mail: Suggested → Accepted"

  Scenario: A rolled back transaction sends nothing
    When a transaction moves the story "Login" from SUGGESTED to ACCEPTED and rolls-back
    Then 0 emails were sent
    When a transaction moves the story "Login" from SUGGESTED to ACCEPTED and commits
    Then 2 emails were sent
    And the email to "sh" contains "Suggested → Accepted (by Someone)"

  Scenario: A rejected request sends nothing
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments" with body
      """
      {"body": "   "}
      """
    Then the response status is 400
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/done"
    Then the response status is 409
    And 0 emails were sent

  @mcp
  Scenario: A comment added through MCP is mailed too
    Given the client has an MCP token for the user "po"
    When the client calls the MCP tool "add_comment" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "STORY", "targetId": {story:Login}, "body": "From my assistant"}
      """
    Then the MCP tool call succeeds
    And the email to "sh" contains "Paula Owner commented on KAN-1 Login:\n\n    From my assistant"
