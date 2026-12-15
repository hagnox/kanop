@mcp
Feature: MCP backlog tools

  Background:
    Given the user "alice" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the project "KAN" has the tags "Java, Talend, auth"

  Scenario: The backlog tools are listed with stable names
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_features                |
      | create_feature               |
      | update_feature               |
      | delete_feature               |
      | list_stories                 |
      | list_tags                    |
      | get_story                    |
      | create_story                 |
      | update_story                 |
      | delete_story                 |
      | accept_story                 |
      | return_story_to_sandbox      |
      | estimate_story               |
      | rank_story                   |
      | list_acceptance_tests        |
      | get_acceptance_test          |
      | create_acceptance_test       |
      | update_acceptance_test_state |
      | get_feature                  |
      | rank_feature                 |
      | mark_feature_done            |
      | reopen_feature               |
      | update_acceptance_test       |
      | rank_acceptance_test         |
      | delete_acceptance_test       |
    And the MCP tool "delete_feature" is marked destructive
    And the MCP tool "delete_acceptance_test" is marked destructive
    And the MCP tool "delete_story" is marked destructive

  Scenario: The product owner works on features and stories
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "create_feature" with arguments
      """
      {"projectId": {project:KAN}, "name": "Auth", "color": "#ff0000"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "Auth"
    When the client calls the MCP tool "list_features" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool result has 1 items
    When the client calls the MCP tool "create_story" with arguments
      """
      {"projectId": {project:KAN}, "name": "Login", "type": "USER_STORY", "featureId": {feature:Auth}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.state" is "SUGGESTED"
    When the client calls the MCP tool "accept_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool call succeeds
    And the story "Login" has the state ACCEPTED
    When the client calls the MCP tool "estimate_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "effort": 5}
      """
    Then the MCP tool call succeeds
    And the story "Login" has the state ESTIMATED
    When the client calls the MCP tool "list_stories" with arguments
      """
      {"projectId": {project:KAN}, "bucket": "BACKLOG"}
      """
    Then the MCP tool result has 1 items
    When the client calls the MCP tool "get_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool result field "$.name" is "Login"
    And the MCP tool result field "$.commentCount" is "0"
    And the MCP tool result field "$.docCount" is "0"

  Scenario: Acceptance tests are managed through the tools
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" has the effort 5
    And the story "Login" is started in the sprint "S1"
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "create_acceptance_test" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "name": "Valid credentials"}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "update_acceptance_test_state" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "acceptanceTestId": {test:Valid credentials}, "state": "SUCCESS"}
      """
    Then the MCP tool call succeeds
    And the acceptance test "Valid credentials" has the state SUCCESS
    When the client calls the MCP tool "list_acceptance_tests" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool result has 1 items

  Scenario: A story is deleted through the destructive tool
    Given the story "Login" exists in project "KAN" created by "tm"
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "delete_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool call succeeds
    And the story "Login" does not exist

  Scenario: Invalid arguments are reported with the validation code
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "create_feature" with arguments
      """
      {"projectId": {project:KAN}, "name": "Auth", "color": "red"}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario: A team member cannot manage features or accept stories
    Given the story "Login" exists in project "KAN" created by "tm"
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "create_feature" with arguments
      """
      {"projectId": {project:KAN}, "name": "Auth"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "accept_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: A stakeholder reads but cannot write
    Given the story "Login" exists in project "KAN" created by "tm"
    And the client has an MCP token for the user "sh"
    When the client calls the MCP tool "list_stories" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool result has 1 items
    When the client calls the MCP tool "create_feature" with arguments
      """
      {"projectId": {project:KAN}, "name": "Auth"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "delete_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: A non-member does not see the backlog
    Given the story "Login" exists in project "KAN" created by "tm"
    And the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_stories" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"
    When the client calls the MCP tool "get_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"

  Scenario: An unauthenticated call is rejected
    When the client calls the MCP tool "list_stories" with arguments
      """
      {"projectId": 1}
      """
    Then the response status is 401
    And the response header "WWW-Authenticate" contains "resource_metadata"

  Scenario: Stories are tagged and tag suggestions listed through the tools
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "create_story" with arguments
      """
      {"projectId": {project:KAN}, "name": "Upload", "type": "USER_STORY", "tags": ["Java", "java", "Talend"]}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.tags[0]" is "Java"
    And the MCP tool result field "$.tags[1]" is "Talend"
    When the client calls the MCP tool "list_tags" with arguments
      """
      {"projectId": {project:KAN}, "term": "ja"}
      """
    Then the MCP tool result has 1 items
    When the client calls the MCP tool "list_stories" with arguments
      """
      {"projectId": {project:KAN}, "tag": "talend"}
      """
    Then the MCP tool result has 1 items

  Scenario: A user outside the project cannot list its tags
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_tags" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"

  Scenario: An unauthenticated tag listing is rejected
    When the client calls the MCP tool "list_tags" with arguments
      """
      {"projectId": 1}
      """
    Then the response status is 401

  Scenario: A story is updated partially through the tool
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "create_story" with arguments
      """
      {"projectId": {project:KAN}, "name": "Login", "description": "First", "notes": "Keep me", "type": "USER_STORY", "tags": ["auth"]}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "update_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "description": "Second"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.description" is "Second"
    And the MCP tool result field "$.name" is "Login"
    And the MCP tool result field "$.type" is "USER_STORY"
    And the MCP tool result field "$.notes" is "Keep me"
    And the MCP tool result field "$.tags[0]" is "auth"
    When the client calls the MCP tool "update_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "notes": ""}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.description" is "Second"
    And the MCP tool result field "$.notes" is "null"

  Scenario: The product owner reads, ranks, closes and reopens a feature
    Given the feature "Search" exists in project "KAN"
    And the feature "Export" exists in project "KAN"
    And the story "Login" exists in project "KAN" created by "tm" with state DONE
    And the story "Login" belongs to the feature "Search"
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "get_feature" with arguments
      """
      {"projectId": {project:KAN}, "featureId": {feature:Search}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "Search"
    And the MCP tool result field "$.storyCount" is "1"
    When the client calls the MCP tool "rank_feature" with arguments
      """
      {"projectId": {project:KAN}, "featureId": {feature:Export}, "rank": 1}
      """
    Then the MCP tool call succeeds
    And the MCP tool result item 0 field "$.name" is "Export"
    And the feature "Export" has the rank 1
    And the feature "Search" has the rank 2
    When the client calls the MCP tool "mark_feature_done" with arguments
      """
      {"projectId": {project:KAN}, "featureId": {feature:Search}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.state" is "DONE"
    When the client calls the MCP tool "reopen_feature" with arguments
      """
      {"projectId": {project:KAN}, "featureId": {feature:Search}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.state" is "IN_PROGRESS"

  Scenario: The feature tools report the domain errors
    Given the feature "Search" exists in project "KAN"
    And the story "Login" exists in project "KAN" created by "tm" with state ACCEPTED
    And the story "Login" belongs to the feature "Search"
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "mark_feature_done" with arguments
      """
      {"projectId": {project:KAN}, "featureId": {feature:Search}}
      """
    Then the MCP tool call fails with "FEATURE_HAS_OPEN_STORIES"
    When the client calls the MCP tool "get_feature" with arguments
      """
      {"projectId": {project:KAN}, "featureId": 999999}
      """
    Then the MCP tool call fails with "FEATURE_NOT_FOUND"
    When the client calls the MCP tool "rank_feature" with arguments
      """
      {"projectId": {project:KAN}, "featureId": {feature:Search}, "rank": 0}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario: A team member reads a feature but cannot rank, close or reopen it
    Given the feature "Search" exists in project "KAN"
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "get_feature" with arguments
      """
      {"projectId": {project:KAN}, "featureId": {feature:Search}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "rank_feature" with arguments
      """
      {"projectId": {project:KAN}, "featureId": {feature:Search}, "rank": 1}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "mark_feature_done" with arguments
      """
      {"projectId": {project:KAN}, "featureId": {feature:Search}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "reopen_feature" with arguments
      """
      {"projectId": {project:KAN}, "featureId": {feature:Search}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "get_feature" with arguments
      """
      {"projectId": {project:KAN}, "featureId": {feature:Search}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"

  Scenario: A team member edits, ranks and deletes acceptance tests, keeping omitted fields
    Given the story "Login" exists in project "KAN" created by "tm" with state ACCEPTED
    And the acceptance test "Valid login" exists for the story "Login"
    And the acceptance test "Wrong password" exists for the story "Login"
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "update_acceptance_test" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "acceptanceTestId": {test:Valid login}, "description": "Given a known user"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "Valid login"
    And the MCP tool result field "$.description" is "Given a known user"
    When the client calls the MCP tool "update_acceptance_test" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "acceptanceTestId": {test:Valid login}, "name": "Known user logs in"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "Known user logs in"
    And the MCP tool result field "$.description" is "Given a known user"
    When the client calls the MCP tool "rank_acceptance_test" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "acceptanceTestId": {test:Wrong password}, "rank": 1}
      """
    Then the MCP tool call succeeds
    And the MCP tool result item 0 field "$.name" is "Wrong password"
    And the acceptance test "Wrong password" has the rank 1
    When the client calls the MCP tool "delete_acceptance_test" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "acceptanceTestId": {test:Wrong password}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "list_acceptance_tests" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool result has 1 items
    And the acceptance test "Known user logs in" has the rank 1

  Scenario: Acceptance tests of a done story cannot be edited and unknown tests are reported
    Given the story "Login" exists in project "KAN" created by "tm" with state DONE
    And the acceptance test "Valid login" exists for the story "Login"
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "update_acceptance_test" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "acceptanceTestId": {test:Valid login}, "name": "Other"}
      """
    Then the MCP tool call fails with "STORY_DONE"
    When the client calls the MCP tool "delete_acceptance_test" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "acceptanceTestId": {test:Valid login}}
      """
    Then the MCP tool call fails with "STORY_DONE"
    When the client calls the MCP tool "rank_acceptance_test" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "acceptanceTestId": 999999, "rank": 1}
      """
    Then the MCP tool call fails with "ACCEPTANCE_TEST_NOT_FOUND"

  Scenario: One acceptance test is read with the rights of the list
    Given the story "Login" exists in project "KAN" created by "tm" with state ACCEPTED
    And the acceptance test "Valid login" exists for the story "Login"
    And the story "Other" exists in project "KAN" created by "tm"
    And the acceptance test "Other test" exists for the story "Other"
    And the client has an MCP token for the user "sh"
    When the client calls the MCP tool "get_acceptance_test" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "acceptanceTestId": {test:Valid login}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "Valid login"
    And the MCP tool result field "$.state" is "TO_CHECK"
    When the client calls the MCP tool "get_acceptance_test" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "acceptanceTestId": {test:Other test}}
      """
    Then the MCP tool call fails with "ACCEPTANCE_TEST_NOT_FOUND"
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "get_acceptance_test" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "acceptanceTestId": {test:Valid login}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"
    When the client calls the MCP tool "list_acceptance_tests" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"

  Scenario: A stakeholder cannot edit, rank or delete acceptance tests
    Given the story "Login" exists in project "KAN" created by "tm" with state ACCEPTED
    And the acceptance test "Valid login" exists for the story "Login"
    And the client has an MCP token for the user "sh"
    When the client calls the MCP tool "update_acceptance_test" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "acceptanceTestId": {test:Valid login}, "name": "Other"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "rank_acceptance_test" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "acceptanceTestId": {test:Valid login}, "rank": 1}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "delete_acceptance_test" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "acceptanceTestId": {test:Valid login}}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: The story read through the tools carries its comment and doc counts
    Given the story "Login" exists in project "KAN" created by "tm"
    And the comment "First" exists on the story "Login" by "tm"
    And the comment "Second" exists on the story "Login" by "sh"
    And the doc page "Guide" exists in project "KAN"
    And the doc page "Guide" of project "KAN" is saved by "tm" with the body "See KAN-1"
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "get_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.commentCount" is "2"
    And the MCP tool result field "$.docCount" is "1"

  Scenario: The story color is set, kept, cleared and validated through the tools
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "create_story" with arguments
      """
      {"projectId": {project:KAN}, "name": "Ship", "type": "TECHNICAL", "color": "#00aa55"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.color" is "#00aa55"
    When the client calls the MCP tool "update_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Ship}, "name": "Ship 1.2"}
      """
    Then the MCP tool result field "$.color" is "#00aa55"
    When the client calls the MCP tool "update_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Ship 1.2}, "color": "#112233"}
      """
    Then the MCP tool result field "$.color" is "#112233"
    When the client calls the MCP tool "update_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Ship 1.2}, "color": "green"}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"
    When the client calls the MCP tool "update_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Ship 1.2}, "color": ""}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.color" is "null"

  Scenario: A stakeholder cannot color an accepted story through the tool
    Given the story "Login" exists in project "KAN" created by "tm" with state ACCEPTED
    And the client has an MCP token for the user "sh"
    When the client calls the MCP tool "update_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "color": "#ff0000"}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: The product owner manages actors and writes stories for them
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "create_actor" with arguments
      """
      {"projectId": {project:KAN}, "name": "Customer"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "Customer"
    When the client calls the MCP tool "create_story" with arguments
      """
      {"projectId": {project:KAN}, "name": "Login", "type": "USER_STORY", "actorIds": [{actor:Customer}]}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "update_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "name": "Sign in"}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "list_stories" with arguments
      """
      {"projectId": {project:KAN}, "actorId": {actor:Customer}}
      """
    Then the MCP tool result has 1 items
    When the client calls the MCP tool "update_actor" with arguments
      """
      {"projectId": {project:KAN}, "actorId": {actor:Customer}, "name": "Buyer"}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "list_actors" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool result has 1 items
    When the client calls the MCP tool "delete_actor" with arguments
      """
      {"projectId": {project:KAN}, "actorId": {actor:Buyer}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "list_stories" with arguments
      """
      {"projectId": {project:KAN}, "actorId": {actor:Buyer}}
      """
    Then the MCP tool result has 0 items

  Scenario: A team member reads the actors but cannot change them
    Given the actor "Customer" exists in project "KAN"
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "list_actors" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool result has 1 items
    When the client calls the MCP tool "create_actor" with arguments
      """
      {"projectId": {project:KAN}, "name": "Admin"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "delete_actor" with arguments
      """
      {"projectId": {project:KAN}, "actorId": {actor:Customer}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
