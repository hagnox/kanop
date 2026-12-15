@mcp
Feature: MCP planning tools

  Background:
    Given the user "alice" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"

  Scenario: The planning tools are listed with stable names
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_releases     |
      | create_release    |
      | activate_release  |
      | close_release     |
      | list_sprints      |
      | create_sprint     |
      | activate_sprint   |
      | close_sprint      |
      | plan_story        |
      | unplan_story      |
      | autoplan_sprint   |
      | unplan_sprint_stories |
      | autoplan_release  |
      | unplan_release_stories |
      | mark_story_done   |
      | mark_story_undone |
      | get_release       |
      | update_release    |
      | delete_release    |
      | reopen_release    |
      | get_sprint        |
      | update_sprint     |
      | delete_sprint     |
      | reopen_sprint     |
      | generate_sprints  |
    And the MCP tool "delete_release" is marked destructive
    And the MCP tool "delete_sprint" is marked destructive

  Scenario: A scrum master plans a release and a sprint
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "create_release" with arguments
      """
      {"projectId": {project:KAN}, "name": "R1", "startDate": "2030-01-01", "endDate": "2030-03-31"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "R1"
    When the client calls the MCP tool "create_sprint" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}, "goal": "S1", "startDate": "2030-01-01", "endDate": "2030-01-14"}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "list_sprints" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}}
      """
    Then the MCP tool result has 1 items
    When the client calls the MCP tool "list_releases" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool result has 1 items

  Scenario: A waiting release is activated and a second one cannot be
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state WAIT
    And the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "activate_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}}
      """
    Then the MCP tool call succeeds
    And the release "R1" has the state IN_PROGRESS
    When the client calls the MCP tool "activate_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R2}}
      """
    Then the MCP tool call fails with "ANOTHER_RELEASE_IN_PROGRESS"

  Scenario: A story is planned and unplanned
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" has the effort 5
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "plan_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}, "sprintId": {sprint:S1}}
      """
    Then the MCP tool call succeeds
    And the story "Login" is in the sprint "S1"
    When the client calls the MCP tool "unplan_story" with arguments
      """
      {"projectId": {project:KAN}, "storyId": {story:Login}}
      """
    Then the MCP tool call succeeds
    And the story "Login" is in no sprint

  Scenario: A sprint is auto planned and all its stories are unplanned
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Logout" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Search" exists in project "KAN" created by "tm" with state ESTIMATED
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "autoplan_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}, "plannedVelocity": 6}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 2 items
    And the story "Login" is in the sprint "S1"
    And the story "Logout" is in the sprint "S1"
    And the story "Search" is in no sprint
    When the client calls the MCP tool "unplan_sprint_stories" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 2 items
    And the story "Login" is in no sprint
    And the story "Logout" is in no sprint

  Scenario: A release is auto planned and its waiting sprints are emptied
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Logout" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Search" exists in project "KAN" created by "tm" with state ESTIMATED
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "autoplan_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}, "plannedVelocity": 6}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 3 items
    And the story "Login" is in the sprint "S1"
    And the story "Logout" is in the sprint "S1"
    And the story "Search" is in the sprint "S2"
    When the client calls the MCP tool "unplan_release_stories" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 3 items
    And the story "Search" is in no sprint
    And the story "Login" is in no sprint

  Scenario Outline: A team member or a stakeholder cannot auto plan or unplan a release
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the client has an MCP token for the user "<user>"
    When the client calls the MCP tool "autoplan_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}, "plannedVelocity": 6}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "unplan_release_stories" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}}
      """
    Then the MCP tool call fails with "FORBIDDEN"

    Examples:
      | user |
      | tm   |
      | sh   |

  Scenario Outline: A team member or a stakeholder cannot auto plan or unplan a sprint
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client has an MCP token for the user "<user>"
    When the client calls the MCP tool "autoplan_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}, "plannedVelocity": 6}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "unplan_sprint_stories" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}}
      """
    Then the MCP tool call fails with "FORBIDDEN"

    Examples:
      | user |
      | tm   |
      | sh   |

  Scenario: Auto planning is rejected in a Kanban project
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the project "KAN" is of type KANBAN
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "autoplan_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}, "plannedVelocity": 6}
      """
    Then the MCP tool call fails with "PROJECT_TYPE_MISMATCH"
    When the client calls the MCP tool "unplan_sprint_stories" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}}
      """
    Then the MCP tool call fails with "PROJECT_TYPE_MISMATCH"

  Scenario: A sprint is activated and closed
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "activate_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}}
      """
    Then the MCP tool call succeeds
    And the sprint "S1" has the state IN_PROGRESS
    When the client calls the MCP tool "close_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}}
      """
    Then the MCP tool call succeeds
    And the sprint "S1" has the state DONE

  Scenario: A release is read and partially updated
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state WAIT
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "update_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}, "vision": "Ship it", "endDate": "2030-04-30"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "R1"
    And the MCP tool result field "$.startDate" is "2030-01-01"
    And the MCP tool result field "$.endDate" is "2030-04-30"
    When the client calls the MCP tool "update_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}, "endDate": "2030-01-10"}
      """
    Then the MCP tool call fails with "SPRINTS_OUTSIDE_RELEASE"
    When the client calls the MCP tool "update_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}, "name": "R1b"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.vision" is "Ship it"
    And the MCP tool result field "$.endDate" is "2030-04-30"
    When the client calls the MCP tool "get_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1b}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.name" is "R1b"
    And the MCP tool result field "$.sprintCount" is "1"
    When the client calls the MCP tool "update_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1b}, "vision": ""}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.vision" is "null"

  Scenario: A waiting release is deleted, an active one is not
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state WAIT
    And the sprint "S2" exists in the release "R2" from "2030-04-01" to "2030-04-14" with state WAIT
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "delete_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}}
      """
    Then the MCP tool call fails with "INVALID_RELEASE_STATE"
    When the client calls the MCP tool "delete_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R2}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.done" is "true"
    And the release "R2" does not exist
    And the sprint "S2" does not exist

  Scenario: A done release is reopened unless the next one has started
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state DONE
    And the release "R2" exists in project "KAN" from "2030-04-01" to "2030-06-30" with state IN_PROGRESS
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "reopen_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}}
      """
    Then the MCP tool call fails with "ANOTHER_RELEASE_IN_PROGRESS"
    And the release "R1" has the state DONE
    When the client calls the MCP tool "reopen_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R2}}
      """
    Then the MCP tool call fails with "INVALID_RELEASE_STATE"

  Scenario: The last done release is reopened
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state DONE
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "reopen_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.state" is "IN_PROGRESS"
    And the release "R1" has the state IN_PROGRESS

  Scenario: A sprint is read and partially updated
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "update_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}, "doneDefinition": "Reviewed", "retrospective": "Good"}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "update_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}, "deliveredVersion": "1.0", "endDate": "2030-01-12"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.goal" is "S1"
    And the MCP tool result field "$.startDate" is "2030-01-01"
    And the MCP tool result field "$.endDate" is "2030-01-12"
    And the MCP tool result field "$.deliveredVersion" is "1.0"
    And the MCP tool result field "$.retrospective" is "Good"
    And the sprint "S1" has the done definition "Reviewed"
    When the client calls the MCP tool "update_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}, "endDate": "2030-01-16"}
      """
    Then the MCP tool call fails with "SPRINT_OVERLAP"
    When the client calls the MCP tool "update_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}, "retrospective": ""}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.retrospective" is "null"
    When the client calls the MCP tool "get_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.deliveredVersion" is "1.0"
    And the MCP tool result field "$.state" is "WAIT"

  Scenario: Locked sprint dates are refused and the kept values are accepted
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state DONE
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state IN_PROGRESS
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "update_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S2}, "startDate": "2030-01-16"}
      """
    Then the MCP tool call fails with "SPRINT_DATES_LOCKED"
    When the client calls the MCP tool "update_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S2}, "startDate": "2030-01-15", "endDate": "2030-01-27"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.startDate" is "2030-01-15"
    And the MCP tool result field "$.endDate" is "2030-01-27"
    When the client calls the MCP tool "update_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}, "endDate": "2030-01-13", "retrospective": "Too late"}
      """
    Then the MCP tool call fails with "SPRINT_DATES_LOCKED"
    And the sprint "S1" runs from "2030-01-01" to "2030-01-14"
    When the client calls the MCP tool "update_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}, "retrospective": "Learned"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.retrospective" is "Learned"
    And the MCP tool result field "$.state" is "DONE"
    When the client calls the MCP tool "update_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}, "startDate": "2030-01-01", "endDate": "2030-01-14", "deliveredVersion": "1.0"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.deliveredVersion" is "1.0"
    And the MCP tool result field "$.retrospective" is "Learned"
    And the sprint "S1" runs from "2030-01-01" to "2030-01-14"

  Scenario: A waiting sprint is deleted, an active one is not
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" is planned in the sprint "S2"
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "delete_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}}
      """
    Then the MCP tool call fails with "INVALID_SPRINT_STATE"
    And the sprint "S1" has the state IN_PROGRESS
    When the client calls the MCP tool "delete_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S2}}
      """
    Then the MCP tool call succeeds
    And the sprint "S2" does not exist
    And the story "Login" is in no sprint

  Scenario: A done sprint is reopened, a waiting one is not
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state DONE
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "reopen_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S2}}
      """
    Then the MCP tool call fails with "INVALID_SPRINT_STATE"
    When the client calls the MCP tool "reopen_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.state" is "IN_PROGRESS"
    And the sprint "S1" has the state IN_PROGRESS

  Scenario: Sprints are generated until the release is full
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the client has an MCP token for the user "alice"
    When the client calls the MCP tool "generate_sprints" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}, "durationDays": 30}
      """
    Then the MCP tool call succeeds
    And the MCP tool result has 3 items
    And the MCP tool result item 2 field "$.endDate" is "2030-03-31"
    When the client calls the MCP tool "generate_sprints" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}}
      """
    Then the MCP tool call fails with "NO_ROOM_FOR_SPRINT"
    When the client calls the MCP tool "generate_sprints" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}, "durationDays": 61}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  Scenario Outline: A team member or a stakeholder cannot change releases and sprints but can read them
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the release "R0" exists in project "KAN" from "2029-10-01" to "2029-12-31" with state DONE
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state DONE
    And the sprint "S2" exists in the release "R1" from "2030-01-15" to "2030-01-28" with state WAIT
    And the client has an MCP token for the user "<user>"
    When the client calls the MCP tool "get_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "get_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S2}}
      """
    Then the MCP tool call succeeds
    When the client calls the MCP tool "update_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}, "vision": "Mine"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "delete_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "reopen_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R0}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "update_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S2}, "goal": "Mine"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "delete_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S2}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "reopen_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "generate_sprints" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    And the sprint "S2" has the state WAIT

    Examples:
      | user |
      | tm   |
      | sh   |

  Scenario: A non-member cannot read a release or a sprint
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client has an MCP token for the user "out"
    When the client calls the MCP tool "get_release" with arguments
      """
      {"projectId": {project:KAN}, "releaseId": {release:R1}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"
    When the client calls the MCP tool "get_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"

  Scenario: Invalid dates are reported with the domain code
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "create_release" with arguments
      """
      {"projectId": {project:KAN}, "name": "R1", "startDate": "2030-03-31", "endDate": "2030-01-01"}
      """
    Then the MCP tool call fails with "INVALID_DATES"

  Scenario: A team member cannot change the planning but can read it
    Given the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the client has an MCP token for the user "tm"
    When the client calls the MCP tool "activate_sprint" with arguments
      """
      {"projectId": {project:KAN}, "sprintId": {sprint:S1}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "list_sprints" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool result has 1 items

  Scenario: A stakeholder cannot create a release
    Given the client has an MCP token for the user "sh"
    When the client calls the MCP tool "create_release" with arguments
      """
      {"projectId": {project:KAN}, "name": "R2", "startDate": "2031-01-01", "endDate": "2031-03-31"}
      """
    Then the MCP tool call fails with "FORBIDDEN"

  Scenario: A non-member does not see the planning
    Given the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_releases" with arguments
      """
      {"projectId": {project:KAN}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"

  Scenario: An unauthenticated call is rejected
    When the client calls the MCP tool "list_releases" with arguments
      """
      {"projectId": 1}
      """
    Then the response status is 401
    And the response header "WWW-Authenticate" contains "resource_metadata"
