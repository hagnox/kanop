Feature: Project import

  A signed-in user uploads a Kanop project export (POST /api/v1/project-imports, the zip as the raw body), reads the
  preview, then creates the project with a free key and the Kanop user each person of the file becomes. Nothing is
  created before that second call, and no account is ever created from a file.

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
    And the acceptance test "Wrong password" exists for the story "Login"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state WAIT
    And the story "Login" is planned in the sprint "S1"
    And the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the project "KAN" has the tags "Front"
    And the story "Login" is tagged "Front"
    And "sh" already follows the story "Login"
    And the comment "Looks good" exists on the story "Login" by "tm"
    And the file "spec.pdf" is attached to the story "Login" by "tm"
    And the doc page "Guide" exists in project "KAN"
    And the cleaned diagram "flow.svg" is attached to the doc page "Guide" by "tm"
    And the client is logged in as "alice"
    And the client calls GET "/api/v1/projects/{project:KAN}/export"
    And the client keeps the response body as the export "original"

  Scenario: An exported project comes back with the same items, links, people and files
    When the client uploads the export "original"
    Then the response status is 200
    And the response field "$.source" is "KANOP"
    And the response field "$.project.pkey" is "KAN"
    And the response field "$.keyTaken" is true
    And the response field "$.counts.stories" is the number 2
    And the response field "$.counts.attachments" is the number 2
    And the response field "$.errors" has 0 items
    And the import preview proposes "tm" for the file user "tm"
    When the client creates the import with the key "KAN2" and everyone mapped to themselves
    Then the response status is 201
    And the response field "$.pkey" is "KAN2"
    And the audit trail holds 1 PROJECT_IMPORTED event by "alice" on the project "KAN2"
    When the client calls GET "/api/v1/projects/{project:KAN2}/export"
    And the client keeps the response body as the export "copy"
    Then the export "copy" matches the export "original" apart from ids

  Scenario: A key in use is refused and nothing is created; the file stays for another key
    When the client uploads the export "original"
    And the client creates the import with the key "KAN" and everyone mapped to themselves
    Then the response status is 409
    And the response field "$.code" is "PROJECT_KEY_TAKEN"
    And the audit trail holds 0 PROJECT_IMPORTED events by "alice" on the project "KAN"
    When the client creates the import with the key "KAN3" and everyone mapped to themselves
    Then the response status is 201
    And the response field "$.pkey" is "KAN3"

  Scenario: Without project creation a user cannot import a project
    Given project creation is disabled
    When the client uploads the export "original"
    And the client creates the import with the key "KAN3" and everyone mapped to themselves
    Then the response status is 403
    And the response field "$.code" is "PROJECT_CREATION_DISABLED"

  Scenario: People mapped to nobody leave their items to the importer or to no one
    When the client uploads the export "original"
    And the client creates the import with the key "KAN2" and nobody mapped
    Then the response status is 201
    When the client calls GET "/api/v1/projects/{project:KAN2}/export"
    Then the response body is a project export
    And the export field "$.stories[0].creatorId" is the id of the export user "alice"
    And the export field "$.stories[0].followerIds" has 0 items
    And the export field "$.members" has 1 item

  Scenario: The importer is proposed only people they already work with
    Given the client is logged in as "out"
    When the client uploads the export "original"
    Then the response status is 200
    And the import preview proposes nobody for the file user "tm"

  Scenario: A value that does not fit is listed and the project cannot be created
    When the client uploads the export "original" with the field "$.tags[0].color" set to "#123456"
    Then the response status is 200
    And the response field "$.errors" has 1 items
    When the client creates the import with the key "KAN2" and nobody mapped
    Then the response status is 400
    And the response field "$.code" is "IMPORT_INVALID"

  Scenario: A file that does not match its checksum is refused and nothing is created
    When the client uploads the export "original" with the field "$.attachments[0].sha256" set to "0000000000000000000000000000000000000000000000000000000000000000"
    Then the response status is 200
    When the client creates the import with the key "KAN2" and nobody mapped
    Then the response status is 400
    And the response field "$.code" is "IMPORT_CORRUPTED"
    And no project has the key "KAN2"

  Scenario Outline: A date that breaks a rule is listed and the project cannot be created
    When the client uploads the export "original" with the field "<field>" set to "<value>"
    Then the response status is 200
    And the response field "$.errors" has 1 items
    And the response field "$.errors[0].code" is "<code>"
    And the response field "$.errors[0].text" is "<error>"
    When the client creates the import with the key "KAN2" and nobody mapped
    Then the response status is 400
    And the response field "$.code" is "IMPORT_INVALID"

    Examples:
      | field             | value                | code             | error                                                 |
      | $.project.endDate | 1950-01-01           | END_BEFORE_START | project.endDate: must not be before the start date    |
      | $.project.createdAt | 0500-01-01T00:00:00Z | YEAR_RANGE     | project.createdAt: must be between the years 1900 and 9999 |
      | $.sprints[0].startDate | 1899-12-31     | YEAR_RANGE       | sprints[0].startDate: must be between the years 1900 and 9999 |

  Scenario: A broken rule comes with its code and values, for the screen to translate
    When the client uploads the export "original" with the field "$.sprints[0].startDate" set to "1899-12-31"
    Then the response status is 200
    And the response field "$.errors[0].params.path" is "sprints[0].startDate"
    And the response field "$.errors[0].params.first" is the number 1900
    And the response field "$.errors[0].params.last" is the number 9999

  Scenario: A value refused by a field rule names the rule
    When the client uploads the export "original" with the field "$.stories[0].name" set to ""
    Then the response status is 200
    And the response field "$.errors[0].code" is "INVALID_VALUE"
    And the response field "$.errors[0].params.path" is "stories[0].name"
    And the response field "$.errors[0].params.check" is "NOT_BLANK"
    And the response field "$.errors[0].text" is "stories[0].name: must not be blank"

  Scenario Outline: A plan the boards could not show is listed and the project cannot be created
    When the client uploads the export "original" with the field "<field>" set to the value of "<source>"
    Then the response status is 200
    And the response field "$.errors" has 1 items
    And the response field "$.errors[0].code" is "<code>"
    And the response field "$.errors[0].text" is "<error>"
    When the client creates the import with the key "KAN2" and nobody mapped
    Then the response status is 400
    And the response field "$.code" is "IMPORT_INVALID"

    Examples:
      | field                | source                    | code                | error                                                                |
      | $.stories[1].sprintId | $.stories[0].sprintId    | SUGGESTED_IN_SPRINT | stories[1].sprintId: a suggested story cannot be planned in a sprint |
      | $.tasks[0].sprintId  | $.stories[1].sprintId     | TASK_SPRINT         | tasks[0].sprintId: an unfinished task of a story must be in the sprint of its story |

  Scenario: A done task left in its sprint when its story went back to the backlog still imports
    Given the task "Check form" exists in the story "Login" with state DONE and estimation 0
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/unplan"
    Then the response status is 200
    When the client calls GET "/api/v1/projects/{project:KAN}/export"
    And the client keeps the response body as the export "unplanned"
    And the client uploads the export "unplanned"
    Then the response status is 200
    And the response field "$.errors" has 0 items
    When the client creates the import with the key "KAN2" and everyone mapped to themselves
    Then the response status is 201

  Scenario Outline: An item in a column of the other board is listed
    Given the client calls GET "/api/v1/projects/{project:KAN}/board-columns?board=SCRUM"
    And the client calls GET "/api/v1/projects/{project:KAN}/board-columns?board=KANBAN"
    And the client calls GET "/api/v1/projects/{project:KAN}/export"
    And the client keeps the response body as the export "columns"
    When the client uploads the export "columns" with the field "<field>" set to a column of the <board> board
    Then the response status is 200
    And the response field "$.errors" has 1 items
    And the response field "$.errors[0].code" is "<code>"
    And the response field "$.errors[0].params.path" is "<path>"

    Examples:
      | field                   | board  | code         | path                   |
      | $.stories[0].kanbanColumnId | SCRUM  | STORY_COLUMN | stories[0].kanbanColumnId |
      | $.tasks[0].boardColumnId    | KANBAN | TASK_COLUMN  | tasks[0].boardColumnId    |

  Scenario: A file with more pages than a project may hold is listed and cannot be created
    Given the doc page "Notes" exists in project "KAN"
    And the client calls GET "/api/v1/projects/{project:KAN}/export"
    And the client keeps the response body as the export "two pages"
    And the limit doc-pages is "1"
    When the client uploads the export "two pages"
    Then the response status is 200
    And the response field "$.errors[0].code" is "DOC_PAGE_COUNT"
    And the response field "$.errors[0].text" is "docPages: the project has 2 pages, at most 1"
    When the client creates the import with the key "KAN2" and nobody mapped
    Then the response status is 400
    And the response field "$.code" is "IMPORT_INVALID"

  Scenario: Imported files count against the limit per user of the importer, whoever they are mapped to
    Given the limit attachments-per-user is "1MB"
    And "alice" already added 1 MB of attachments to the story "Logout"
    When the client uploads the export "original"
    Then the response status is 200
    When the client creates the import with the key "KAN2" and everyone mapped to themselves
    Then the response status is 409
    And the response field "$.code" is "ATTACHMENT_QUOTA_EXCEEDED"
    And no project has the key "KAN2"
    Given the client is logged in as "po"
    When the client uploads the export "original"
    And the client creates the import with the key "KAN2" and everyone mapped to themselves
    Then the response status is 201
    And the files of project "KAN2" are charged to "po"

  Scenario: A story that depends on itself is refused at upload
    When the client uploads the export "original" with the field "$.stories[0].dependsOnId" set to the value of "$.stories[0].id"
    Then the response status is 400
    And the response field "$.code" is "IMPORT_CORRUPTED"

  Scenario: The people the import adds to the team and the project are audited
    Given the team "Mine" exists with owner "alice"
    When the client uploads the export "original"
    And the client creates the import with body
      """
      {"pkey": "KAN2", "name": "Copy", "teamId": {team:Mine}, "users": [
        {"fileUserId": {user:tm}, "userId": {user:tm}}, {"fileUserId": {user:po}, "userId": {user:po}}]}
      """
    Then the response status is 201
    And the audit trail holds the TEAM_MEMBER_SET event "tm: TEAM_MEMBER (import)" on the team "Mine"
    And the audit trail holds the PROJECT_MEMBER_SET event "po: [PRODUCT_OWNER] (import)" on the project "KAN2"

  Scenario: Someone who left can no longer be chosen
    When the client uploads the export "original"
    And the user "tm" is disabled
    And the client creates the import with the key "KAN2" and everyone mapped to themselves
    Then the response status is 400
    And the response field "$.code" is "IMPORT_INVALID"
    And no project has the key "KAN2"

  Scenario: A file that is not a Kanop export is refused and not kept
    When the client calls POST "/api/v1/project-imports" with a "application/zip" body "not a zip"
    Then the response status is 400
    And the response field "$.code" is "IMPORT_CORRUPTED"

  Scenario: Another user cannot use the import, and a cancelled import is gone
    When the client uploads the export "original"
    And the client is logged in as "out"
    And the client creates the import with the key "KAN2" and nobody mapped
    Then the response status is 404
    And the response field "$.code" is "IMPORT_NOT_FOUND"
    When the client is logged in as "alice"
    And the client cancels the import
    Then the response status is 204
    When the client creates the import with the key "KAN2" and nobody mapped
    Then the response status is 404

  Scenario: A team of someone else is refused
    Given the team "Others" exists with owner "out"
    When the client uploads the export "original"
    And the client creates the import with body
      """
      {"pkey": "KAN2", "name": "Copy", "teamId": {team:Others}, "users": []}
      """
    Then the response status is 404
    And the response field "$.code" is "TEAM_NOT_FOUND"

  Scenario: A team the importer belongs to without owning it is refused
    Given the team "Others" exists with owner "out"
    And "alice" is TEAM_MEMBER of team "Others"
    When the client uploads the export "original"
    And the client creates the import with body
      """
      {"pkey": "KAN2", "name": "Copy", "teamId": {team:Others}, "users": []}
      """
    Then the response status is 403
    And no project has the key "KAN2"

  Scenario: A read-only token cannot import
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "reader", "scopes": ["kanop.api"], "level": "READ"}
      """
    And the client uses the token of the last response as bearer
    And the client uploads the export "original"
    Then the response status is 403
    And the response field "$.code" is "TOKEN_READ_ONLY"

  Scenario: An anonymous client is refused
    Given the client drops its credentials
    When the client calls POST "/api/v1/project-imports" with a "application/zip" body "not a zip"
    Then the response status is 401

  Scenario: A token limited to some projects cannot import
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "kan only", "scopes": ["kanop.api"], "projectIds": [{project:KAN}]}
      """
    And the client uses the token of the last response as bearer
    And the client uploads the export "original"
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"
