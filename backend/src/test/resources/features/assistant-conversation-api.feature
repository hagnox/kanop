@assistant
Feature: Assistant conversations

  A signed-in user talks with the built-in assistant from a project page. The assistant uses the MCP tools of that
  project with the user's rights: reads run at once, every write waits for the user to confirm it. The model
  provider is a local OpenAI-compatible stub ({forge}/v1); each model turn is queued in advance.

  Background:
    Given the user "alice" exists
    And the user "bob" exists
    And the user "sh" exists
    And the user "newbie" exists
    And the administrator "root" exists
    And the project "KAN" exists with owner "alice"
    And the project "OPS" exists with owner "alice"
    And "sh" is STAKEHOLDER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the story "Login" exists in project "KAN" created by "alice" with state ESTIMATED
    And the story "Login" has the effort 5
    And the story "Deploy" exists in project "OPS" created by "alice"
    And the assistant is enabled on the model provider stub

  Scenario: A read runs at once with the user's rights, on the project of the page only
    Given the model calls the tool "list_stories" with
      """
      {"projectId": {project:OPS}}
      """
    And the model answers "KAN has one story: Login."
    And the client is logged in as "alice"
    When the client asks the assistant "Which stories are there?" on the project "KAN"
    Then the response status is 200
    And the assistant events are "conversation, running, tool, message, done"
    And the assistant event "running" field "$.toolName" is "list_stories"
    And the assistant event "running" field "$.arguments.projectId" is "{project:KAN}"
    And the assistant event "tool" field "$.toolName" is "list_stories"
    And the assistant event "tool" field "$.error" is "false"
    And the assistant event "message" field "$.content" is "KAN has one story: Login."
    And the assistant event "done" field "$.waiting" is "false"
    And the model provider received 2 requests
    And the model provider received the header "Authorization" with value "Bearer sk-test-only-conv-0001"
    And the model provider request 1 contains "Which stories are there?"
    And the model provider request 1 contains "list_stories"
    And the model provider request 1 does not contain "\"projectId\":{"
    And the model provider request 1 does not contain "resolve_doc_references"
    And the model provider request 1 does not contain "list_item_doc_pages"
    And the model provider request 1 does not contain "search_items"
    And the model provider request 2 contains "Login"
    And the model provider request 2 does not contain "Deploy"
    When the client calls GET on the conversation
    Then the response status is 200
    And the response field "$.title" is "Which stories are there?"
    And the response field "$.projectId" is the id "{project:KAN}"
    And the response field "$.messages" has 4 items
    And the response field "$.messages[2].role" is "TOOL"
    And the response field "$.messages[2].arguments.projectId" is the id "{project:KAN}"
    And no log event contains "Which stories are there?"
    And no log event contains "sk-test-only-conv-0001"

  Scenario: A user who cannot see the project gets nothing from it, and nothing is sent to the provider
    Given the model answers "Should not be asked."
    And the client is logged in as "bob"
    When the client asks the assistant "List the stories" on the project "KAN"
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"
    And the model provider received 0 requests

  Scenario: Without a project page the assistant has no tools
    Given the model calls the tool "list_stories" with
      """
      {}
      """
    And the model answers "Open a project first."
    And the client is logged in as "alice"
    When the client asks the assistant "List the stories" outside any project
    Then the assistant events are "conversation, tool, message, done"
    And the assistant event "tool" field "$.error" is "true"
    And the assistant event "tool" field "$.content" contains "UNKNOWN_TOOL"
    And the model provider request 1 does not contain "list_stories"

  Scenario: A write waits for the confirmation, and runs as the user once confirmed
    Given the model calls the tool "plan_story" with
      """
      {"storyId": {story:Login}, "sprintId": {sprint:S1}}
      """
    And the client is logged in as "alice"
    When the client asks the assistant "Plan Login in S1" on the project "KAN"
    Then the response status is 200
    And the assistant events are "conversation, confirmation, done"
    And the assistant event "confirmation" field "$.toolName" is "plan_story"
    And the assistant event "confirmation" field "$.arguments.sprintId" is "{sprint:S1}"
    And the assistant event "confirmation" field "$.arguments.projectId" is "{project:KAN}"
    And the assistant event "confirmation" field "$.before" contains "Login"
    And the assistant event "done" field "$.waiting" is "true"
    And the story "Login" is in no sprint
    And the model provider received 1 request
    Given the model answers "Login is planned in S1."
    When the client confirms the change
    Then the response status is 200
    And the assistant events are "tool, message, done"
    And the assistant event "tool" field "$.confirmation" is "CONFIRMED"
    And the assistant event "tool" field "$.error" is "false"
    And the story "Login" is in the sprint "S1"
    And the story "Login" has a history entry from the assistant by "alice"
    And the model provider received 2 requests
    When the client confirms the change
    Then the response status is 409
    And the response field "$.code" is "ASSISTANT_CONFIRMATION_RESOLVED"
    And no log event contains "Plan Login in S1"

  Scenario: A cancelled write changes nothing and the model is told
    Given the model calls the tool "plan_story" with
      """
      {"storyId": {story:Login}, "sprintId": {sprint:S1}}
      """
    And the model answers "Nothing was changed."
    And the client is logged in as "alice"
    When the client asks the assistant "Plan Login in S1" on the project "KAN"
    And the client cancels the change
    Then the response status is 200
    And the assistant events are "tool, message, done"
    And the assistant event "tool" field "$.confirmation" is "CANCELLED"
    And the assistant event "tool" field "$.content" contains "CANCELLED"
    And the story "Login" is in no sprint
    And the story "Login" has no history entry from the assistant
    And the model provider request 2 contains "CANCELLED"

  Scenario: A new message cancels the change still waiting
    Given the model calls the tool "plan_story" with
      """
      {"storyId": {story:Login}, "sprintId": {sprint:S1}}
      """
    And the model answers "Fine, I will not plan it."
    And the client is logged in as "alice"
    When the client asks the assistant "Plan Login in S1" on the project "KAN"
    And the client asks the assistant again "No, leave it" on the project "KAN"
    Then the assistant events are "message, done"
    And the model provider request 2 contains "CANCELLED"
    When the client confirms the change
    Then the response status is 409
    And the response field "$.code" is "ASSISTANT_CONFIRMATION_RESOLVED"
    And the story "Login" is in no sprint

  Scenario: A refusal of the user's rights is passed on as it is
    Given the model calls the tool "plan_story" with
      """
      {"storyId": {story:Login}, "sprintId": {sprint:S1}}
      """
    And the model answers "You are not allowed to plan stories in KAN."
    And the client is logged in as "sh"
    When the client asks the assistant "Plan Login in S1" on the project "KAN"
    And the client confirms the change
    Then the response status is 200
    And the assistant events are "tool, message, done"
    And the assistant event "tool" field "$.error" is "true"
    And the assistant event "tool" field "$.content" contains "FORBIDDEN"
    And the story "Login" is in no sprint
    And the model provider request 2 contains "FORBIDDEN"

  Scenario: A project outside the allowed list is refused, also in the middle of a conversation
    Given the model calls the tool "plan_story" with
      """
      {"storyId": {story:Login}, "sprintId": {sprint:S1}}
      """
    And the client is logged in as "alice"
    When the client asks the assistant "Plan Login in S1" on the project "KAN"
    Then the assistant events are "conversation, confirmation, done"
    Given the assistant is allowed only on the project "OPS"
    When the client confirms the change
    Then the response status is 403
    And the response field "$.code" is "ASSISTANT_PROJECT_NOT_ALLOWED"
    And the story "Login" is in no sprint
    When the client asks the assistant again "Then list them" on the project "KAN"
    Then the response status is 403
    And the response field "$.code" is "ASSISTANT_PROJECT_NOT_ALLOWED"
    When the client asks the assistant "Hello" on the project "KAN"
    Then the response status is 403
    And the response field "$.code" is "ASSISTANT_PROJECT_NOT_ALLOWED"
    And the model provider received 1 request

  Scenario: A conversation stays on the project it started on
    Given the model calls the tool "list_stories" with
      """
      {}
      """
    And the model answers "KAN has one story: Login."
    And the client is logged in as "alice"
    When the client asks the assistant "Which stories are there?" on the project "KAN"
    Then the assistant events are "conversation, running, tool, message, done"
    When the client asks the assistant again "And here?" on the project "OPS"
    Then the response status is 409
    And the response field "$.code" is "ASSISTANT_PROJECT_CHANGED"
    When the client asks the assistant again "And outside?" outside any project
    Then the response status is 409
    And the response field "$.code" is "ASSISTANT_PROJECT_CHANGED"
    And the model provider received 2 requests

  Scenario: The usage cap stops the conversation with the date it resets
    Given the assistant usage cap is 1 request a day
    And the model calls the tool "list_stories" with
      """
      {}
      """
    And the client is logged in as "alice"
    When the client asks the assistant "Which stories are there?" on the project "KAN"
    Then the assistant events are "conversation, running, tool, error"
    And the assistant event "error" field "$.code" is "ASSISTANT_USAGE_CAP_REACHED"
    And the assistant event "error" field "$.resetsAt" is not null
    And the model provider received 1 request
    When the client asks the assistant again "And now?" on the project "KAN"
    Then the response status is 429
    And the response field "$.code" is "ASSISTANT_USAGE_CAP_REACHED"
    And the model provider received 1 request

  Scenario: A turned off assistant answers nothing
    Given the assistant is turned off
    And the client is logged in as "alice"
    When the client asks the assistant "Hello" on the project "KAN"
    Then the response status is 409
    And the response field "$.code" is "ASSISTANT_NOT_ENABLED"
    And the model provider received 0 requests

  Scenario: The provider failing is reported without its answer
    Given the model provider answers 401 to POST "/v1/chat/completions" with
      """
      {"error": {"message": "Incorrect API key provided: sk-test-only-conv-0001", "code": "invalid_api_key"}}
      """
    And the client is logged in as "alice"
    When the client asks the assistant "Hello" on the project "KAN"
    Then the assistant events are "conversation, error"
    And the assistant event "error" field "$.code" is "ASSISTANT_PROVIDER_FAILED"
    And the assistant event "error" field "$.outcome" is "AUTH_REFUSED"
    And the response body does not contain "sk-test-only-conv-0001"
    And no log event contains "sk-test-only-conv-0001"

  Scenario: Sending again a message the provider did not answer keeps it once
    Given the model provider answers 503 to POST "/v1/chat/completions" with
      """
      {"error": {"message": "overloaded"}}
      """
    And the client is logged in as "alice"
    When the client asks the assistant "Hello" on the project "KAN"
    Then the assistant events are "conversation, error"
    Given the model answers "Hello Alice."
    When the client asks the assistant again "Hello" on the project "KAN"
    Then the assistant events are "message, done"
    When the client calls GET on the conversation
    Then the response field "$.messages" has 2 items
    And the response field "$.messages[0].content" is "Hello"
    And the response field "$.messages[1].content" is "Hello Alice."

  Scenario: Conversations belong to their user and can be deleted
    Given the model answers "Hello Alice."
    And the client is logged in as "alice"
    When the client asks the assistant "Hello" on the project "KAN"
    And the client calls GET "/api/v1/assistant/conversations"
    Then the response field "$" has 1 items
    And the response field "$[0].title" is "Hello"
    Given the client is logged in as "bob"
    When the client calls GET "/api/v1/assistant/conversations"
    Then the response field "$" has 0 items
    When the client calls GET on the conversation
    Then the response status is 404
    And the response field "$.code" is "ASSISTANT_CONVERSATION_NOT_FOUND"
    When the client calls DELETE on the conversation
    Then the response status is 404
    Given the client is logged in as "alice"
    When the client calls DELETE on the conversation
    Then the response status is 204
    When the client calls GET on the conversation
    Then the response status is 404

  Scenario: A confirmed write is audited as the user, with the source assistant
    Given the model calls the tool "set_member_roles" with
      """
      {"userId": {user:newbie}, "roles": ["TEAM_MEMBER"]}
      """
    And the model answers "newbie joined the team."
    And the client is logged in as "alice"
    When the client asks the assistant "Add newbie to the team" on the project "KAN"
    And the client confirms the change
    Then the assistant event "tool" field "$.error" is "false"
    And the audit event PROJECT_MEMBER_SET by "alice" has the source "ASSISTANT"

  Scenario: The panel reads whether it can be used, on the page's project
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/assistant/status?projectId={project:KAN}"
    Then the response status is 200
    And the response field "$.enabled" is "true"
    And the response field "$.projectAllowed" is "true"
    And the response field "$.capReached" is "false"
    When the client calls GET "/api/v1/assistant/status"
    Then the response field "$.enabled" is "true"
    And the response field "$.projectAllowed" is null
    Given the assistant usage cap is 1 request a day
    And the model answers "Hello Alice."
    When the client asks the assistant "Hello" on the project "KAN"
    And the assistant is allowed only on the project "OPS"
    And the client calls GET "/api/v1/assistant/status?projectId={project:KAN}"
    Then the response field "$.projectAllowed" is "false"
    And the response field "$.capReached" is "true"
    And the response field "$.resetsAt" is not null
    When the client is logged in as "bob"
    And the client calls GET "/api/v1/assistant/status?projectId={project:KAN}"
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"
    Given the assistant is turned off
    When the client is logged in as "alice"
    And the client calls GET "/api/v1/assistant/status?projectId={project:KAN}"
    Then the response status is 200
    And the response field "$.enabled" is "false"
    And the response field "$.projectAllowed" is null

  Scenario: Only a signed-in browser session reads the assistant status
    When the client calls GET "/api/v1/assistant/status"
    Then the response status is 401
    Given the user "alice" holds a personal access token with the scopes "kanop.api"
    When the client calls GET "/api/v1/assistant/status"
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"
