@teams
Feature: Team API

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "sh" exists
    And the user "out" exists
    And the user "newbie" exists
    And the administrator "root" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"

  Scenario: An anonymous client cannot list teams
    When the client calls GET "/api/v1/teams"
    Then the response status is 401

  Scenario Outline: Teams listed per user
    Given the team "Spare" exists with owner "newbie"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/teams"
    Then the response status is 200
    And the response field "$" has <count> items

    Examples:
      | user   | count |
      | alice  | 1     |
      | sm     | 1     |
      | tm     | 0     |
      | po     | 0     |
      | newbie | 1     |
      | root   | 2     |

  Scenario: A team shows its owner, projects, members and velocity
    Given the client is logged in as "sm"
    When the client calls GET "/api/v1/teams/{team:Team KAN}"
    Then the response status is 200
    And the response field "$.name" is "Team KAN"
    And the response field "$.owner.username" is "alice"
    And the response field "$.projects[0].pkey" is "KAN"
    And the response field "$.members" has 3 items
    And the response field "$.members[0].user.username" is "alice"
    And the response field "$.members[0].role" is "SCRUM_MASTER"
    And the response field "$.members[2].user.username" is "tm"
    And the response field "$.members[2].role" is "TEAM_MEMBER"
    And the response field "$.velocity" is null

  Scenario Outline: Reading a team by id
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/teams/{team:Team KAN}"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | sm    | 200    |
      | root  | 200    |
      | tm    | 403    |
      | po    | 404    |
      | out   | 404    |

  Scenario: An unknown team gives the same answer as an invisible one
    Given the client is logged in as "out"
    When the client calls GET "/api/v1/teams/999999"
    Then the response status is 404
    And the response field "$.code" is "TEAM_NOT_FOUND"

  Scenario Outline: The team of a project is read by whoever reads the project
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/team"
    Then the response status is <status>

    Examples:
      | user | status |
      | tm   | 200    |
      | po   | 200    |
      | sh   | 200    |
      | out  | 404    |

  Scenario: Any user reads a reduced view of the team of a public project
    Given the project "KAN" is public
    And the project "SEC" exists with owner "alice"
    And the project "SEC" belongs to the team "Team KAN"
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/team"
    Then the response status is 200
    And the response field "$.name" is "Team KAN"
    And the response field "$.members" has 0 items
    And the response field "$.velocity" is null
    And the response field "$.projects" has 1 items
    And the response field "$.projects[0].pkey" is "KAN"

  Scenario Outline: Only team members see the members and every project of the team
    Given the project "SEC" exists with owner "alice"
    And the project "SEC" belongs to the team "Team KAN"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/team"
    Then the response field "$.members" has <members> items
    And the response field "$.projects" has <projects> items

    Examples:
      | user | members | projects |
      | tm   | 3       | 2        |
      | sm   | 3       | 2        |
      | root | 3       | 2        |
      | po   | 0       | 1        |
      | sh   | 0       | 1        |

  Scenario: Any user creates a team and becomes its owner and Scrum Master
    Given the client is logged in as "newbie"
    When the client calls POST "/api/v1/teams" with body
      """
      {"name": " Rocket ", "description": "Platform team"}
      """
    Then the response status is 201
    And the response field "$.name" is "Rocket"
    And the response field "$.description" is "Platform team"
    And the response field "$.owner.username" is "newbie"
    And the response field "$.members[0].user.username" is "newbie"
    And the response field "$.members[0].role" is "SCRUM_MASTER"
    And the response field "$.projects" has 0 items

  Scenario: Team names are unique whatever the case
    Given the client is logged in as "newbie"
    When the client calls POST "/api/v1/teams" with body
      """
      {"name": "team kan"}
      """
    Then the response status is 409
    And the response field "$.code" is "TEAM_NAME_TAKEN"

  Scenario Outline: Invalid team bodies are rejected
    Given the client is logged in as "newbie"
    When the client calls POST "/api/v1/teams" with body
      """
      <body>
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

    Examples:
      | body                                  |
      | {"name": " "}                         |
      | {}                                    |

  Scenario Outline: Renaming a team
    Given the client is logged in as "<user>"
    When the client calls PUT "/api/v1/teams/{team:Team KAN}" with body
      """
      {"name": "Kanop", "description": "Core team"}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | sm    | 200    |
      | root  | 200    |
      | tm    | 403    |
      | out   | 404    |

  Scenario: A team cannot take the name of another team
    Given the team "Spare" exists with owner "alice"
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/teams/{team:Team KAN}" with body
      """
      {"name": "SPARE"}
      """
    Then the response status is 409
    And the response field "$.code" is "TEAM_NAME_TAKEN"

  Scenario: A team with projects cannot be deleted
    Given the client is logged in as "alice"
    When the client calls DELETE "/api/v1/teams/{team:Team KAN}"
    Then the response status is 409
    And the response field "$.code" is "TEAM_HAS_PROJECTS"

  Scenario Outline: Only the owner deletes an empty team
    Given the team "Spare" exists with owner "alice"
    And "sm" is SCRUM_MASTER of team "Spare"
    And the client is logged in as "<user>"
    When the client calls DELETE "/api/v1/teams/{team:Spare}"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 204    |
      | root  | 204    |
      | sm    | 403    |
      | out   | 404    |

  Scenario Outline: Adding a team member
    Given the client is logged in as "<user>"
    When the client calls PUT "/api/v1/teams/{team:Team KAN}/members/{user:newbie}" with body
      """
      {"role": "TEAM_MEMBER"}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | sm    | 200    |
      | root  | 200    |
      | tm    | 403    |
      | po    | 404    |

  Scenario: A team role applies to every project of the team
    Given the project "WEB" exists with owner "alice"
    And the project "WEB" belongs to the team "Team KAN"
    And the client is logged in as "sm"
    When the client calls PUT "/api/v1/teams/{team:Team KAN}/members/{user:newbie}" with body
      """
      {"role": "TEAM_MEMBER"}
      """
    Then the response status is 200
    And the response field "$.projects" has 2 items
    Given the client is logged in as "newbie"
    When the client calls GET "/api/v1/projects/{project:WEB}"
    Then the response status is 200
    And the response field "$.myRoles[0]" is "TEAM_MEMBER"
    When the client calls GET "/api/v1/projects?scope=mine"
    Then the response field "$" has 2 items

  Scenario: A Product Owner who becomes a plain team member loses Product Owner
    Given the client is logged in as "sm"
    When the client calls PUT "/api/v1/teams/{team:Team KAN}/members/{user:po}" with body
      """
      {"role": "TEAM_MEMBER"}
      """
    Then the response status is 200
    And "po" has the team role TEAM_MEMBER in the team "Team KAN"
    And "po" has no project role in project "KAN"

  Scenario: A Product Owner who becomes Scrum Master keeps Product Owner
    Given the client is logged in as "sm"
    When the client calls PUT "/api/v1/teams/{team:Team KAN}/members/{user:po}" with body
      """
      {"role": "SCRUM_MASTER"}
      """
    Then the response status is 200
    And "po" has the project role PRODUCT_OWNER in project "KAN"
    Given the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response field "$.myRoles" has 2 items

  Scenario: A stakeholder who joins the team loses Stakeholder
    Given the client is logged in as "sm"
    When the client calls PUT "/api/v1/teams/{team:Team KAN}/members/{user:sh}" with body
      """
      {"role": "SCRUM_MASTER"}
      """
    Then the response status is 200
    And "sh" has no project role in project "KAN"

  Scenario: The role of the team owner cannot be changed
    Given the client is logged in as "sm"
    When the client calls PUT "/api/v1/teams/{team:Team KAN}/members/{user:alice}" with body
      """
      {"role": "TEAM_MEMBER"}
      """
    Then the response status is 409
    And the response field "$.code" is "OWNER_NOT_REMOVABLE"

  Scenario Outline: Invalid team member changes
    Given the client is logged in as "sm"
    When the client calls PUT "/api/v1/teams/{team:Team KAN}/members/<user>" with body
      """
      <body>
      """
    Then the response status is <status>
    And the response field "$.code" is "<code>"

    Examples:
      | user          | body                     | status | code             |
      | 999999        | {"role": "TEAM_MEMBER"}  | 404    | USER_NOT_FOUND   |
      | {user:newbie} | {"role": "STAKEHOLDER"}  | 400    | INVALID_REQUEST  |
      | {user:newbie} | {}                       | 400    | VALIDATION_ERROR |

  Scenario Outline: Removing a team member
    Given the client is logged in as "<user>"
    When the client calls DELETE "/api/v1/teams/{team:Team KAN}/members/{user:<target>}"
    Then the response status is <status>

    Examples:
      | user  | target | status |
      | sm    | tm     | 204    |
      | alice | sm     | 204    |
      | tm    | tm     | 204    |
      | tm    | sm     | 403    |
      | sm    | po     | 404    |
      | sm    | alice  | 409    |

  Scenario: A removed team member loses the projects of the team
    Given the client is logged in as "sm"
    And the client calls DELETE "/api/v1/teams/{team:Team KAN}/members/{user:tm}"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response status is 404

  Scenario: A Product Owner of another project of the team loses it when removed from the team
    Given the project "WEB" exists with owner "alice"
    And the project "WEB" belongs to the team "Team KAN"
    And "sm" is PRODUCT_OWNER of project "WEB"
    And the client is logged in as "alice"
    When the client calls DELETE "/api/v1/teams/{team:Team KAN}/members/{user:sm}"
    Then the response status is 204
    And "sm" has no project role in project "WEB"
    Given the client is logged in as "sm"
    When the client calls GET "/api/v1/projects/{project:WEB}"
    Then the response status is 404

  Scenario: A Scrum Master who is also Product Owner leaves the team and every role in its projects
    Given "newbie" is SCRUM_MASTER of team "Team KAN"
    And "newbie" is PRODUCT_OWNER of project "KAN"
    And the client is logged in as "newbie"
    When the client calls DELETE "/api/v1/teams/{team:Team KAN}/members/{user:newbie}"
    Then the response status is 204
    And "newbie" is not in the team "Team KAN"
    And "newbie" has no project role in project "KAN"
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response status is 404

  Scenario: Leaving a project leaves its team
    Given the client is logged in as "tm"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/members/{user:tm}"
    Then the response status is 204
    And "tm" is not in the team "Team KAN"

  Scenario Outline: Only an administrator changes the owner of a team
    Given the client is logged in as "<user>"
    When the client calls PUT "/api/v1/teams/{team:Team KAN}/owner" with body
      """
      {"userId": {user:newbie}}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | root  | 200    |
      | alice | 403    |
      | sm    | 403    |

  Scenario: A new team owner owns every project of the team
    Given the client is logged in as "root"
    When the client calls PUT "/api/v1/teams/{team:Team KAN}/owner" with body
      """
      {"userId": {user:newbie}}
      """
    Then the response field "$.owner.username" is "newbie"
    And "newbie" has the team role SCRUM_MASTER in the team "Team KAN"
    And "alice" has the team role SCRUM_MASTER in the team "Team KAN"
    Given the client is logged in as "newbie"
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response field "$.owner.username" is "newbie"
    And the response field "$.owned" is true
    And the response field "$.myRoles" has 2 items
    When the client calls DELETE "/api/v1/teams/{team:Team KAN}/members/{user:alice}"
    Then the response status is 204

  Scenario: A disabled user cannot become the owner of a team
    Given the user "gone" exists
    And the administrator "root" sets the user "gone" enabled to false
    And the client is logged in as "root"
    When the client calls PUT "/api/v1/teams/{team:Team KAN}/owner" with body
      """
      {"userId": {user:gone}}
      """
    Then the response status is 404
    And the response field "$.code" is "USER_NOT_FOUND"

  Scenario: The owner of both teams moves a project to another team
    Given the team "Other" exists with owner "alice"
    And "po" is TEAM_MEMBER of team "Other"
    And "newbie" is SCRUM_MASTER of team "Other"
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:KAN}/team" with body
      """
      {"teamId": {team:Other}}
      """
    Then the response status is 200
    And the response field "$.name" is "Other"
    And the response field "$.projects[0].pkey" is "KAN"
    And "po" has no project role in project "KAN"
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response status is 404
    Given the client is logged in as "newbie"
    When the client calls GET "/api/v1/projects/{project:KAN}"
    Then the response field "$.team.name" is "Other"
    And the response field "$.myRoles[0]" is "SCRUM_MASTER"

  Scenario Outline: Moving a project needs the ownership of both teams
    Given the team "Other" exists with owner "<target owner>"
    And "sm" is SCRUM_MASTER of team "Other"
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/team" with body
      """
      {"teamId": {team:Other}}
      """
    Then the response status is <status>

    Examples:
      | user  | target owner | status |
      | sm    | sm           | 403    |
      | alice | newbie       | 404    |
      | tm    | alice        | 403    |
      | root  | newbie       | 200    |

  Scenario: A project created with an existing team joins it
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/projects" with body
      """
      {"pkey": "WEB", "name": "Website", "startDate": "2026-01-05", "privateProject": true, "teamId": {team:Team KAN}}
      """
    Then the response status is 201
    And the response field "$.team.name" is "Team KAN"
    And the response field "$.owner.username" is "alice"
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:WEB}"
    Then the response status is 200
    And the response field "$.myRoles[0]" is "TEAM_MEMBER"

  Scenario Outline: Only the team owner creates a project in a team
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects" with body
      """
      {"pkey": "WEB", "name": "Website", "startDate": "2026-01-05", "privateProject": true, "teamId": {team:Team KAN}}
      """
    Then the response status is <status>

    Examples:
      | user | status |
      | sm   | 403    |
      | out  | 404    |
      | root | 201    |

  Scenario: A project created without a team gets a new team named after it
    Given the client is logged in as "newbie"
    When the client calls POST "/api/v1/projects" with body
      """
      {"pkey": "WEB", "name": "Team KAN", "startDate": "2026-01-05", "privateProject": true}
      """
    Then the response status is 201
    And the response field "$.team.name" is "Team KAN (WEB)"
    And the response field "$.owned" is true
    And the project "WEB" belongs to the team "Team KAN (WEB)" owned by "newbie"
    And "newbie" has the team role SCRUM_MASTER in the team "Team KAN (WEB)"

  Scenario: Creating a project never fails on the name of its new team
    Given the team "Team KAN (WEB)" exists with owner "alice"
    And the client is logged in as "newbie"
    When the client calls POST "/api/v1/projects" with body
      """
      {"pkey": "WEB", "name": "Team KAN", "startDate": "2026-01-05", "privateProject": true}
      """
    Then the response status is 201
    And the response field "$.team.name" is "Team KAN (WEB) [2]"

  Scenario: Members show their team role and the owner
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/members"
    Then the response field "$[0].user.username" is "alice"
    And the response field "$[0].owner" is true
    And the response field "$[0].teamRole" is "SCRUM_MASTER"
    And the response field "$[1].user.username" is "po"
    And the response field "$[1].teamRole" is null
    And the response field "$[4].user.username" is "tm"
    And the response field "$[4].teamRole" is "TEAM_MEMBER"
    And the response field "$[4].owner" is false

  Scenario: Project roles split between the project and its team
    Given the client is logged in as "sm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/members/{user:newbie}" with body
      """
      {"roles": ["PRODUCT_OWNER", "SCRUM_MASTER"]}
      """
    Then the response status is 200
    And the response field "$.teamRole" is "SCRUM_MASTER"
    And "newbie" has the team role SCRUM_MASTER in the team "Team KAN"
    And "newbie" has the project role PRODUCT_OWNER in project "KAN"
    When the client calls PUT "/api/v1/projects/{project:KAN}/members/{user:newbie}" with body
      """
      {"roles": ["PRODUCT_OWNER"]}
      """
    Then the response status is 200
    And "newbie" is not in the team "Team KAN"
    And "newbie" has the project role PRODUCT_OWNER in project "KAN"

  Scenario: The team velocity is the average of its last three closed sprints
    Given the project "WEB" exists with owner "alice"
    And the project "WEB" belongs to the team "Team KAN"
    And the release "R1" exists in project "KAN" from "2026-01-05" to "2026-06-30" with state IN_PROGRESS
    And the release "R2" exists in project "WEB" from "2026-01-05" to "2026-06-30" with state IN_PROGRESS
    And the sprint "S1" exists in the release "R1" from "2026-01-05" to "2026-01-16" with state WAIT
    And the sprint "S2" exists in the release "R1" from "2026-01-19" to "2026-01-30" with state WAIT
    And the sprint "W1" exists in the release "R2" from "2026-01-05" to "2026-01-16" with state WAIT
    And the sprint "S3" exists in the release "R1" from "2026-02-02" to "2026-02-13" with state WAIT
    And the sprint "S1" was closed with the velocity 100
    And the sprint "S2" was closed with the velocity 10
    And the sprint "W1" was closed with the velocity 20
    And the sprint "S3" was closed with the velocity 25
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/teams/{team:Team KAN}"
    Then the response field "$.velocity" is the number 18.33

  Scenario: Separate teams do not share their velocity
    Given the project "WEB" exists with owner "alice"
    And the release "R2" exists in project "WEB" from "2026-01-05" to "2026-06-30" with state IN_PROGRESS
    And the sprint "W1" exists in the release "R2" from "2026-01-05" to "2026-01-16" with state WAIT
    And the sprint "W1" was closed with the velocity 20
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/teams/{team:Team KAN}"
    Then the response field "$.velocity" is null
    When the client calls GET "/api/v1/teams/{team:Team WEB}"
    Then the response field "$.velocity" is the number 20.0

  Scenario: The V26 migration gives every project a team built from its members
    Given a separate database migrated to version 25
    And the separate database contains
      """
      insert into app_user (id, created_at, updated_at, username, email, first_name, last_name, language)
        values (1, current_timestamp, current_timestamp, 'owner', 'o@x.test', 'N', 'N', 'en');
      insert into app_user (id, created_at, updated_at, username, email, first_name, last_name, language)
        values (2, current_timestamp, current_timestamp, 'sm', 's@x.test', 'N', 'N', 'en');
      insert into app_user (id, created_at, updated_at, username, email, first_name, last_name, language)
        values (3, current_timestamp, current_timestamp, 'tm', 't@x.test', 'N', 'N', 'en');
      insert into app_user (id, created_at, updated_at, username, email, first_name, last_name, language)
        values (4, current_timestamp, current_timestamp, 'po', 'p@x.test', 'N', 'N', 'en');
      insert into project (id, created_at, updated_at, pkey, name, start_date, owner_id)
        values (10, current_timestamp, current_timestamp, 'AAA', 'Same', current_date, 1),
               (11, current_timestamp, current_timestamp, 'BBB', 'same', current_date, 2),
               (12, current_timestamp, current_timestamp, 'CCC', 'Same (BBB)', current_date, 1),
               (13, current_timestamp, current_timestamp, 'DDD', repeat('L', 200), current_date, 1),
               (14, current_timestamp, current_timestamp, 'EEE', repeat('L', 200), current_date, 1);
      insert into project_member (created_at, updated_at, project_id, user_id, role, source)
        values (current_timestamp, current_timestamp, 10, 1, 'PRODUCT_OWNER', null),
               (current_timestamp, current_timestamp, 10, 1, 'SCRUM_MASTER', null),
               (current_timestamp, current_timestamp, 10, 2, 'SCRUM_MASTER', null),
               (current_timestamp, current_timestamp, 10, 3, 'TEAM_MEMBER', 'idm'),
               (current_timestamp, current_timestamp, 10, 4, 'PRODUCT_OWNER', null),
               (current_timestamp, current_timestamp, 11, 3, 'TEAM_MEMBER', null),
               (current_timestamp, current_timestamp, 11, 4, 'STAKEHOLDER', null)
      """
    When the separate database is migrated to the latest version
    Then the separate database query "select p.pkey, t.name, u.username from project p join team t on t.id = p.team_id join app_user u on u.id = t.owner_id where p.pkey in ('AAA', 'BBB', 'CCC') order by p.pkey" returns "AAA|Same|owner, BBB|same (BBB)|sm, CCC|Same (BBB) [2]|owner"
    And the separate database query "select p.pkey, length(t.name), right(t.name, 6) from project p join team t on t.id = p.team_id where p.pkey in ('DDD', 'EEE') order by p.pkey" returns "DDD|200|LLLLLL, EEE|206| (EEE)"
    And the separate database query "select p.pkey, u.username, m.role, m.source from team_member m join project p on p.team_id = m.team_id join app_user u on u.id = m.user_id where p.pkey in ('AAA', 'BBB') order by p.pkey, u.username" returns "AAA|owner|SCRUM_MASTER|null, AAA|sm|SCRUM_MASTER|null, AAA|tm|TEAM_MEMBER|idm, BBB|sm|SCRUM_MASTER|null, BBB|tm|TEAM_MEMBER|null"
    And the separate database query "select p.pkey, u.username, m.role from project_member m join project p on p.id = m.project_id join app_user u on u.id = m.user_id order by p.pkey, u.username" returns "AAA|owner|PRODUCT_OWNER, AAA|po|PRODUCT_OWNER, BBB|po|STAKEHOLDER"
