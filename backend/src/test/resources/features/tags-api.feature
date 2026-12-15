Feature: Tags API

  Background:
    Given the user "alice" exists
    And the administrator "root" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And the project "OTHER" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the release "R1" exists in project "KAN" from "2030-01-01" to "2030-03-31" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2030-01-01" to "2030-01-14" with state IN_PROGRESS
    And the story "Login" exists in project "KAN" created by "tm" with state ESTIMATED
    And the story "Login" has the effort 5
    And the story "Login" is started in the sprint "S1"
    And the story "Draft" exists in project "KAN" created by "tm"
    And the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the feature "Search" exists in project "KAN"
    And the project "KAN" has the tags "Java, talend, Front, Epic"
    And the project "OTHER" has the tags "Kotlin"
    And the global tag "Security" exists

  Scenario: The Product Owner tags a story with catalogue names; case follows the catalogue
    Given the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Draft}" with body
      """
      {"name": "Draft", "type": "USER_STORY", "tags": ["TALEND", " java ", "", "Talend", "security"]}
      """
    Then the response status is 200
    And the response field "$.tags" has 3 items
    And the response field "$.tags[0]" is "Java"
    And the response field "$.tags[1]" is "Security"
    And the response field "$.tags[2]" is "talend"

  Scenario: Omitting the tags keeps them
    Given the client is logged in as "po"
    And the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Draft}" with body
      """
      {"name": "Draft", "type": "USER_STORY", "tags": ["Java"]}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Draft}" with body
      """
      {"name": "Draft renamed", "type": "USER_STORY"}
      """
    Then the response status is 200
    And the response field "$.tags[0]" is "Java"

  Scenario: A name outside the catalogue is refused with the close names
    Given the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Draft}" with body
      """
      {"name": "Draft", "type": "USER_STORY", "tags": ["Java", "Jav", "Kotlin"]}
      """
    Then the response status is 400
    And the response field "$.code" is "TAG_UNKNOWN"
    And the response field "$.message" is "Tags not in the catalogue: Jav, Kotlin. Close names: Java"
    And the story "Draft" carries the tags ""

  Scenario: Tasks and features refuse names outside the catalogue too
    Given the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}" with body
      """
      {"name": "Write form", "estimation": 3, "tags": ["Backend"]}
      """
    Then the response status is 400
    And the response field "$.code" is "TAG_UNKNOWN"
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/features" with body
      """
      {"name": "Export", "businessValue": 0, "tags": ["Epics"]}
      """
    Then the response status is 400
    And the response field "$.code" is "TAG_UNKNOWN"

  Scenario: An archived tag stays on its items but cannot be added
    Given the client is logged in as "po"
    And the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Draft}" with body
      """
      {"name": "Draft", "type": "USER_STORY", "tags": ["Java"]}
      """
    And the tag "Java" is archived
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Draft}" with body
      """
      {"name": "Draft", "type": "USER_STORY", "tags": ["Java", "Epic"]}
      """
    Then the response status is 200
    And the response field "$.tags" has 2 items
    When the client calls PUT "/api/v1/projects/{project:KAN}/features/{feature:Search}" with body
      """
      {"name": "Search", "businessValue": 0, "tags": ["Java"]}
      """
    Then the response status is 400
    And the response field "$.code" is "TAG_ARCHIVED"

  Scenario: A stakeholder cannot tag a story
    Given the client is logged in as "sh"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Draft}" with body
      """
      {"name": "Draft", "type": "USER_STORY", "tags": ["Java"]}
      """
    Then the response status is 403

  Scenario: Too long a tag is rejected
    Given the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Draft}" with body
      """
      {"name": "Draft", "type": "USER_STORY", "tags": ["123456789012345678901234567890123456789012345678901"]}
      """
    Then the response status is 400

  Scenario: A team member tags a task and the Product Owner tags a feature
    Given the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tasks/{task:Write form}" with body
      """
      {"name": "Write form", "estimation": 3, "tags": ["Front"]}
      """
    Then the response status is 200
    And the response field "$.tags[0]" is "Front"
    Given the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/features/{feature:Search}" with body
      """
      {"name": "Search", "businessValue": 0, "tags": ["Epic"]}
      """
    Then the response status is 200
    And the response field "$.tags[0]" is "Epic"

  Scenario: A member lists the global tags and the project's, by prefix, archived ones on request
    Given the tag "Epic" is archived
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/tags"
    Then the response status is 200
    And the response field "$" has 4 items
    And the response field "$[0].name" is "Front"
    And the response field "$[2].name" is "Security"
    And the response field "$[2].scope" is "GLOBAL"
    And the response field "$[2].projectId" is null
    And the response field "$[1].scope" is "PROJECT"
    And the response field "$[1].color" is "#ff6b1c"
    And the response field "$[1].archived" is false
    When the client calls GET "/api/v1/projects/{project:KAN}/tags?term=ja"
    Then the response field "$" has 1 items
    And the response field "$[0].name" is "Java"
    When the client calls GET "/api/v1/projects/{project:KAN}/tags?includeArchived=true"
    Then the response field "$" has 5 items
    And the response field "$[0].name" is "Epic"
    And the response field "$[0].archived" is true

  Scenario Outline: Reading the tag catalogue of a project
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/tags"
    Then the response status is <status>

    Examples:
      | user | status |
      | po   | 200    |
      | tm   | 200    |
      | sh   | 200    |
      | out  | 404    |

  Scenario: An anonymous client cannot read the tag catalogue
    When the client calls GET "/api/v1/projects/{project:KAN}/tags"
    Then the response status is 401

  Scenario: The Product Owner creates, renames, recolours, archives and deletes a project tag
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/tags" with body
      """
      {"name": " Backend ", "color": "#297AFC", "description": "Server side"}
      """
    Then the response status is 201
    And the response field "$.name" is "Backend"
    And the response field "$.color" is "#297afc"
    And the response field "$.scope" is "PROJECT"
    And the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Draft}" with body
      """
      {"name": "Draft", "type": "USER_STORY", "tags": ["backend"]}
      """
    When the client calls PUT "/api/v1/projects/{project:KAN}/tags/{tag:Backend}" with body
      """
      {"name": "API", "color": "#27d285", "description": null, "archived": true}
      """
    Then the response status is 200
    And the response field "$.archived" is true
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Draft}"
    Then the response field "$.tags[0]" is "API"
    When the client calls GET "/api/v1/projects/{project:KAN}/tags/{tag:API}/usage"
    Then the response body matches
      """
      {"stories": 1, "tasks": 0, "features": 0}
      """
    When the client calls DELETE "/api/v1/projects/{project:KAN}/tags/{tag:API}"
    Then the response status is 204
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Draft}"
    Then the response field "$.tags" has 0 items

  Scenario: The Scrum Master manages project tags too
    Given the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/tags" with body
      """
      {"name": "Ops", "color": "#ffcc01"}
      """
    Then the response status is 201

  Scenario Outline: Only the Product Owner and the Scrum Master manage project tags
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/tags" with body
      """
      {"name": "Ops", "color": "#ffcc01"}
      """
    Then the response status is <create>
    When the client calls PUT "/api/v1/projects/{project:KAN}/tags/{tag:KAN/Java}" with body
      """
      {"name": "Java", "color": "#ffcc01"}
      """
    Then the response status is <change>
    When the client calls GET "/api/v1/projects/{project:KAN}/tags/{tag:KAN/Java}/usage"
    Then the response status is <change>
    When the client calls DELETE "/api/v1/projects/{project:KAN}/tags/{tag:KAN/Java}"
    Then the response status is <change>

    Examples:
      | user | create | change |
      | tm   | 403    | 403    |
      | sh   | 403    | 403    |
      | out  | 404    | 404    |

  Scenario: Names are unique ignoring case, and a project tag cannot take a global name
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/tags" with body
      """
      {"name": "JAVA", "color": "#ffcc01"}
      """
    Then the response status is 409
    And the response field "$.code" is "TAG_NAME_TAKEN"
    When the client calls POST "/api/v1/projects/{project:KAN}/tags" with body
      """
      {"name": "security", "color": "#ffcc01"}
      """
    Then the response status is 409
    And the response field "$.code" is "TAG_NAME_TAKEN"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tags/{tag:Front}" with body
      """
      {"name": "Epic", "color": "#ffcc01"}
      """
    Then the response status is 409
    When the client calls POST "/api/v1/projects/{project:KAN}/tags" with body
      """
      {"name": "Kotlin", "color": "#ffcc01"}
      """
    Then the response status is 201

  Scenario: A colour outside the palette is refused
    Given the client is logged in as "po"
    When the client calls POST "/api/v1/projects/{project:KAN}/tags" with body
      """
      {"name": "Ops", "color": "#123456"}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario: A project cannot reach the tags of another project
    Given the client is logged in as "po"
    When the client calls PUT "/api/v1/projects/{project:KAN}/tags/{tag:Kotlin}" with body
      """
      {"name": "Kotlin", "color": "#ffcc01"}
      """
    Then the response status is 404
    And the response field "$.code" is "TAG_NOT_FOUND"
    When the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Draft}" with body
      """
      {"name": "Draft", "type": "USER_STORY", "tags": ["Kotlin"]}
      """
    Then the response status is 400
    When the client calls DELETE "/api/v1/projects/{project:KAN}/tags/{tag:Security}"
    Then the response status is 404

  Scenario: The administrator manages the global tags and a global name cannot repeat a project one
    Given the client is logged in as "root"
    When the client calls POST "/api/v1/admin/tags" with body
      """
      {"name": "Legal", "color": "#e6007e", "description": "Reviewed by legal"}
      """
    Then the response status is 201
    And the response field "$.scope" is "GLOBAL"
    When the client calls POST "/api/v1/admin/tags" with body
      """
      {"name": "kotlin", "color": "#e6007e"}
      """
    Then the response status is 409
    And the response field "$.code" is "TAG_NAME_TAKEN"
    When the client calls GET "/api/v1/admin/tags"
    Then the response field "$" has 2 items
    When the client calls PUT "/api/v1/admin/tags/{tag:Legal}" with body
      """
      {"name": "Legal", "color": "#3f51b5", "archived": true}
      """
    Then the response status is 200
    And the response field "$.archived" is true
    When the client calls GET "/api/v1/admin/tags/{tag:Legal}/usage"
    Then the response body matches
      """
      {"stories": 0, "tasks": 0, "features": 0}
      """
    When the client calls DELETE "/api/v1/admin/tags/{tag:Legal}"
    Then the response status is 204

  Scenario Outline: Only administrators manage the global tags
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/admin/tags"
    Then the response status is 403
    When the client calls POST "/api/v1/admin/tags" with body
      """
      {"name": "Legal", "color": "#e6007e"}
      """
    Then the response status is 403
    When the client calls PUT "/api/v1/admin/tags/{tag:Security}" with body
      """
      {"name": "Security", "color": "#e6007e"}
      """
    Then the response status is 403
    When the client calls DELETE "/api/v1/admin/tags/{tag:Security}"
    Then the response status is 403

    Examples:
      | user  |
      | po    |
      | alice |

  Scenario: Stories are filtered by tag, ignoring case
    Given the client is logged in as "po"
    And the client calls PUT "/api/v1/projects/{project:KAN}/stories/{story:Draft}" with body
      """
      {"name": "Draft", "type": "USER_STORY", "tags": ["Java"]}
      """
    When the client calls GET "/api/v1/projects/{project:KAN}/stories?tag=JAVA"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].name" is "Draft"

  Scenario: The migration moves every tag name into the catalogue of its project with its former colour
    Given a separate database migrated to version 69
    And the separate database contains
      """
      insert into app_user (id, created_at, updated_at, username, email, first_name, last_name, language)
        values (1, current_timestamp, current_timestamp, 'owner', 'o@x.test', 'N', 'N', 'en');
      insert into team (id, created_at, updated_at, name, owner_id)
        values (1, current_timestamp, current_timestamp, 'Team', 1);
      insert into project (id, created_at, updated_at, pkey, name, start_date, team_id)
        values (10, current_timestamp, current_timestamp, 'AAA', 'First', current_date, 1),
               (11, current_timestamp, current_timestamp, 'BBB', 'Second', current_date, 1);
      insert into story (id, created_at, updated_at, project_id, uid, name, state, rank)
        values (100, current_timestamp, current_timestamp, 10, 1, 's1', 'ACCEPTED', 1),
               (101, current_timestamp, current_timestamp, 10, 2, 's2', 'ACCEPTED', 2),
               (110, current_timestamp, current_timestamp, 11, 1, 's3', 'ACCEPTED', 1);
      insert into feature (id, created_at, updated_at, project_id, uid, name, rank, color, business_value, type)
        values (200, current_timestamp, current_timestamp, 10, 1, 'f1', 1, '#0067e8', 0, 'FUNCTIONAL');
      insert into task (id, created_at, updated_at, project_id, uid, rank, name, creator_id)
        values (300, current_timestamp, current_timestamp, 10, 1, 1, 't1', 1);
      insert into task_tag (task_id, name) values (300, 'JAVA'), (300, 'Review');
      insert into story_tag (story_id, name) values (100, 'java'), (100, 'Talend'), (101, 'Java'), (110, 'java');
      insert into feature_tag (feature_id, name) values (200, 'talend'), (200, 'Epic')
      """
    When the separate database is migrated to the latest version
    Then the separate database query "select project_id, name, color, archived from tag order by project_id, name_key" returns "10|Epic|#00bae8|false, 10|JAVA|#ff6b1c|false, 10|Review|#ff6b1c|false, 10|Talend|#c88cff|false, 11|java|#ff6b1c|false"
    And the separate database query "select s.name as item, t.name as tag from story_tag l join story s on s.id = l.story_id join tag t on t.id = l.tag_id order by s.id, t.name_key" returns "s1|JAVA, s1|Talend, s2|JAVA, s3|java"
    And the separate database query "select t.name from task_tag l join tag t on t.id = l.tag_id order by t.name_key" returns "JAVA, Review"
    And the separate database query "select t.name from feature_tag l join tag t on t.id = l.tag_id order by t.name_key" returns "Epic, Talend"
