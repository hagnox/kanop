Feature: Event stream API
  Server-sent events of the committed changes, sent only to the users who can read them.

  Background:
    Given the user "alice" exists
    And the user "bob" exists
    And the user "carol" exists
    And the administrator "root" exists
    And a private project "PRV" owned by "alice"
    And a public project "PUB" owned by "carol"

  Scenario: An anonymous client gets 401
    When an anonymous client opens an event stream
    Then the response status is 401
    And the response field "$.code" is "UNAUTHENTICATED"

  Scenario: A member receives the changes of their project with the REST DTO
    Given "alice" opens an event stream
    Then the event stream of "alice" starts with a reconnection delay of 3000 ms
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Checkout", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the event stream of "alice" receives "story.created" with
      | $.projectId      | {project:PRV} |
      | $.entity         | story         |
      | $.id             | {story:Checkout} |
      | $.change         | created       |
      | $.actorId        | {user:alice}  |
      | $.originClientId | null          |
      | $.item.name      | Checkout      |
      | $.item.state     | SUGGESTED     |
    And the event stream of "alice" receives "activity.created" with
      | $.item.code       | CREATED          |
      | $.item.targetType | STORY            |
      | $.item.targetId   | {story:Checkout} |
    When the client calls PUT "/api/v1/projects/{project:PRV}/stories/{story:Checkout}" with body
      """
      {"name": "Checkout v2", "type": "USER_STORY"}
      """
    Then the event stream of "alice" receives "story.updated" with
      | $.item.name | Checkout v2 |
    When the client calls DELETE "/api/v1/projects/{project:PRV}/stories/{story:Checkout v2}"
    Then the response status is 204
    And the event stream of "alice" receives "story.deleted" with
      | $.entity | story |
      | $.item   | null  |

  Scenario: Members are told of others' story creations, the author is not
    Given "bob" is TEAM_MEMBER of project "PRV"
    And "alice" opens an event stream
    And "bob" opens an event stream
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Search", "type": "USER_STORY"}
      """
    Then the event stream of "bob" receives "story.created"
    And the event stream of "bob" receives "activity.unread" with
      | $.item.storyName | Search     |
      | $.item.unread    | true       |
    And the event stream of "alice" receives "story.created" as the next event
    And the event stream of "alice" receives "activity.created" as the next event
    And the event stream of "alice" receives no event

  Scenario: A task change also refreshes its story
    Given the story "Payment" exists in project "PRV" created by "alice"
    And "alice" opens an event stream
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories/{story:Payment}/tasks" with body
      """
      {"name": "Write the form", "estimation": 3}
      """
    Then the response status is 201
    And the event stream of "alice" receives "story.updated" with
      | $.id             | {story:Payment} |
      | $.item.taskCount | 1               |
    And the event stream of "alice" receives "task.created" with
      | $.item.name    | Write the form  |
      | $.item.storyId | {story:Payment} |

  Scenario: A non-member gets nothing from a private project
    Given "bob" opens an event stream
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Secret", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the event stream of "bob" receives no event

  Scenario: Watching a private project gives nothing
    Given "bob" opens an event stream watching "PRV"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Secret", "type": "USER_STORY"}
      """
    Then the event stream of "bob" receives no event

  Scenario: A public project reaches a non-member only through watch
    Given "bob" opens an event stream
    And the client is logged in as "carol"
    When the client calls POST "/api/v1/projects/{project:PUB}/stories" with body
      """
      {"name": "Open idea", "type": "USER_STORY"}
      """
    Then the event stream of "bob" receives no event
    Given "bob" opens an event stream watching "PUB"
    When the client calls POST "/api/v1/projects/{project:PUB}/stories" with body
      """
      {"name": "Another idea", "type": "USER_STORY"}
      """
    Then the event stream of "bob" receives "story.created" with
      | $.projectId | {project:PUB} |
      | $.item.name | Another idea  |

  Scenario Outline: An invalid watch list is refused
    When "bob" opens an event stream watching the ids "<ids>"
    Then the response status is 400

    Examples:
      | ids                                                   |
      | abc                                                   |
      | 0                                                     |
      | 1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21 |

  Scenario: A rolled-back change sends nothing
    Given the user "hookbot" exists
    And the scripting configuration is reloaded
    And the project "SCR" exists with owner "alice"
    And "alice" opens an event stream
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:SCR}/stories" with body
      """
      {"name": "A forbidden story", "type": "USER_STORY"}
      """
    Then the response status is 422
    And the event stream of "alice" receives no event

  Scenario: The tab that made the change is echoed as originClientId
    Given "alice" opens an event stream
    And the client is logged in as "alice"
    And the client sends the header "X-Kanop-Client" with value "tab-42"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Echo", "type": "USER_STORY"}
      """
    Then the event stream of "alice" receives "story.created" with
      | $.originClientId | tab-42 |

  Scenario: A malformed client id is not echoed
    Given "alice" opens an event stream
    And the client is logged in as "alice"
    And the client sends the header "X-Kanop-Client" with value "<script>"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Echo", "type": "USER_STORY"}
      """
    Then the event stream of "alice" receives "story.created" with
      | $.originClientId | null |

  Scenario: Comment rights are rendered for each reader
    Given "bob" is TEAM_MEMBER of project "PRV"
    And the story "Payment" exists in project "PRV" created by "alice"
    And "alice" opens an event stream
    And "bob" opens an event stream
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories/{story:Payment}/comments" with body
      """
      {"body": "Looks good"}
      """
    Then the response status is 201
    And the event stream of "alice" receives "comment.created" with
      | $.item.canEdit   | true |
      | $.item.canDelete | true |
    And the event stream of "bob" receives "comment.created" with
      | $.item.canEdit   | false |
      | $.item.canDelete | false |

  Scenario Outline: A reconnection replays what was missed (<how>)
    Given "alice" opens an event stream
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "One", "type": "USER_STORY"}
      """
    Then the event stream of "alice" receives "story.created"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Two", "type": "USER_STORY"}
      """
    And "alice" reconnects the event stream <how> after the last received event
    Then the event stream of "alice" receives "activity.created" as the next event
    And the event has
      | $.item.targetId | {story:One} |
    And the event stream of "alice" receives "story.created" as the next event
    And the event has
      | $.item.name | Two |

    Examples:
      | how                              |
      | with the header Last-Event-ID    |
      | with the query lastEventId       |

  Scenario: A replay larger than the outbox of the new stream is replaced by a reset
    Given "alice" opens an event stream
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "One", "type": "USER_STORY"}
      """
    Then the event stream of "alice" receives "story.created"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Two", "type": "USER_STORY"}
      """
    And the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Three", "type": "USER_STORY"}
      """
    Given the outbox of a new event stream holds at most 1000 bytes
    When "alice" reconnects the event stream with the header Last-Event-ID after the last received event
    Then the event stream of "alice" receives "reset" as the next event

  Scenario Outline: An unknown or too old last event id gets a reset
    Given "alice" opens an event stream with the last event id "<id>"
    Then the event stream of "alice" receives "reset" as the next event

    Examples:
      | id                  |
      | 1                   |
      | 9999999999999999999 |
      | not-a-number        |

  Scenario: A role change and a removal are told to the member, who then gets nothing more
    Given "bob" is TEAM_MEMBER of project "PRV"
    And "bob" opens an event stream
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:PRV}/members/{user:bob}" with body
      """
      {"roles": ["STAKEHOLDER"]}
      """
    Then the response status is 200
    And the event stream of "bob" receives "membership.changed" with
      | $.projectId      | {project:PRV} |
      | $.id             | {user:bob}    |
      | $.item.myRoles[0] | STAKEHOLDER  |
    When the client calls DELETE "/api/v1/projects/{project:PRV}/members/{user:bob}"
    Then the response status is 204
    And the event stream of "bob" receives "membership.changed" with
      | $.item | null |
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "After bob", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the event stream of "bob" receives no event

  Scenario: The other members see the member change
    Given "bob" is TEAM_MEMBER of project "PRV"
    And "alice" opens an event stream
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:PRV}/members/{user:carol}" with body
      """
      {"roles": ["PRODUCT_OWNER"]}
      """
    Then the event stream of "alice" receives "member.changed" with
      | $.id                | {user:carol}  |
      | $.item.user.username | carol        |
      | $.item.roles[0]     | PRODUCT_OWNER |

  Scenario: A user has at most 10 streams, the oldest is closed
    Given "alice" opens 11 event streams
    Then the first event stream of "alice" is closed
    And the event stream of "alice" is open

  Scenario: Beyond the stream cap of the node a new stream is refused, unless it replaces one of the user's
    Given the node accepts at most 11 event streams
    And "bob" opens an event stream
    And "alice" opens 10 event streams
    When "carol" opens an event stream
    Then the response status is 503
    Given "alice" opens an event stream
    Then the first event stream of "alice" is closed
    And the event stream of "alice" is open
    And the event stream of "bob" is open

  Scenario: The stream ends when the session expires
    Given the client logs in as "alice" with password "correct-horse-battery"
    And "alice" opens an event stream with the client credentials
    And the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/users/{user:alice}/enabled" with body
      """
      {"enabled": false}
      """
    Then the response status is 200
    And the event stream of "alice" is closed

  Scenario: A personal access token with the API scope opens a stream, which ends when the token is revoked
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "laptop", "scopes": ["kanop.mcp", "kanop.api"]}
      """
    And the client uses the token of the last response as bearer
    And "alice" opens an event stream with the client credentials
    Then the response status is 200
    And the event stream of "alice" is open
    Given the personal access token "laptop" is revoked in the database
    Then the event stream of "alice" is closed

  Scenario: A personal access token without the API scope is refused
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/me/tokens" with body
      """
      {"name": "mcp only"}
      """
    And the client uses the token of the last response as bearer
    And "alice" opens an event stream with the client credentials
    Then the response status is 401

  Scenario: Push disabled answers 204 so the browser stops reconnecting
    Given push is disabled
    And "alice" opens an event stream
    Then the response status is 204

  Scenario: The public configuration tells the browser whether push is on
    When the client calls GET "/api/v1/auth/config"
    Then the response status is 200
    And the response field "$.pushEnabled" is true
    Given push is disabled
    When the client calls GET "/api/v1/auth/config"
    Then the response status is 200
    And the response field "$.pushEnabled" is false

  Scenario: An administrator demoted in the database loses the projects they are not in
    Given "root" opens an event stream
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Seen by root", "type": "USER_STORY"}
      """
    Then the event stream of "root" receives "story.created" with
      | $.item.name | Seen by root |
    Given the user "root" is no longer an administrator
    Then the event stream of "root" is closed
    Given "root" opens an event stream with the same principal as before
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Hidden from root", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the event stream of "root" receives no event

  Scenario: A team membership reaches the readers of every project of the team
    Given the project "WEB" exists with owner "alice"
    And the project "WEB" belongs to the team "Team PRV"
    And "alice" opens an event stream
    And "bob" opens an event stream
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/teams/{team:Team PRV}/members/{user:bob}" with body
      """
      {"role": "TEAM_MEMBER"}
      """
    Then the response status is 200
    And the event stream of "bob" receives "membership.changed" for the projects "PRV,WEB"
    And the event stream of "alice" receives "member.changed" for the projects "PRV,WEB"
    When the client calls POST "/api/v1/projects/{project:WEB}/stories" with body
      """
      {"name": "For the team", "type": "USER_STORY"}
      """
    Then the event stream of "bob" receives "story.created" with
      | $.projectId | {project:WEB} |
      | $.item.name | For the team  |

  Scenario: A project update carries the roles of each reader
    Given "bob" is TEAM_MEMBER of project "PRV"
    And "alice" opens an event stream
    And "bob" opens an event stream
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:PRV}" with body
      """
      {"name": "Renamed", "startDate": "2026-02-01", "privateProject": true, "planningPoker": "INTEGER"}
      """
    Then the response status is 200
    And the event stream of "alice" receives "project.updated" with
      | $.item.name             | Renamed |
      | $.item.owned            | true    |
      | $.item.myRoles.length() | 2       |
    And the event stream of "bob" receives "project.updated" with
      | $.item.name             | Renamed     |
      | $.item.owned            | false       |
      | $.item.myRoles.length() | 1           |
      | $.item.myRoles[0]       | TEAM_MEMBER |

  Scenario: A watched public project that turns private no longer reaches the watcher
    Given "bob" opens an event stream watching "PUB"
    And the client is logged in as "carol"
    When the client calls POST "/api/v1/projects/{project:PUB}/stories" with body
      """
      {"name": "While public", "type": "USER_STORY"}
      """
    Then the event stream of "bob" receives "story.created" as the next event
    And the event stream of "bob" receives "activity.created" as the next event
    When the client calls PUT "/api/v1/projects/{project:PUB}" with body
      """
      {"name": "Project PUB", "startDate": "2026-02-01", "privateProject": true, "planningPoker": "INTEGER"}
      """
    Then the response status is 200
    When the client calls POST "/api/v1/projects/{project:PUB}/stories" with body
      """
      {"name": "Now private", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the event stream of "bob" receives no event

  Scenario: Changes dropped by a full builder queue reset the open streams
    Given "alice" opens an event stream
    And the change event queue is full
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Dropped", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the event stream of "alice" receives "reset" as the next event
    Given the change event queue is released
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Kept", "type": "USER_STORY"}
      """
    Then the event stream of "alice" receives "story.created" as the next event
    And the event has
      | $.item.name | Kept |

  Scenario: A membership change dropped by a full builder queue is taken into account after the reset
    Given "bob" opens an event stream
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Before bob", "type": "USER_STORY"}
      """
    Then the event stream of "bob" receives no event
    Given the change event queue is full
    When the client calls PUT "/api/v1/projects/{project:PRV}/members/{user:bob}" with body
      """
      {"roles": ["TEAM_MEMBER"]}
      """
    Then the response status is 200
    And the event stream of "bob" receives "reset" as the next event
    Given the change event queue is released
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "After bob joined", "type": "USER_STORY"}
      """
    Then the event stream of "bob" receives "story.created" with
      | $.item.name | After bob joined |

  Scenario: The client id of a change is echoed to its author only
    Given "bob" is TEAM_MEMBER of project "PRV"
    And "alice" opens an event stream
    And "bob" opens an event stream
    And the client is logged in as "alice"
    And the client sends the header "X-Kanop-Client" with value "tab-42"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Echo", "type": "USER_STORY"}
      """
    Then the event stream of "alice" receives "story.created" with
      | $.originClientId | tab-42 |
    And the event stream of "bob" receives "story.created" with
      | $.originClientId | null |

  Scenario: A replay across a change of the reader's membership is replaced by a reset
    Given "bob" opens an event stream watching "PUB"
    And the client is logged in as "carol"
    When the client calls POST "/api/v1/projects/{project:PUB}/stories" with body
      """
      {"name": "Seen", "type": "USER_STORY"}
      """
    Then the event stream of "bob" receives "story.created"
    Given the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Before bob joined", "type": "USER_STORY"}
      """
    And the client calls PUT "/api/v1/projects/{project:PRV}/members/{user:bob}" with body
      """
      {"roles": ["TEAM_MEMBER"]}
      """
    Then the response status is 200
    When "bob" reconnects the event stream with the header Last-Event-ID after the last received event
    Then the event stream of "bob" receives "reset" as the next event

  Scenario: Members whose streams carried nothing yet are told that the project was deleted
    Given "bob" is TEAM_MEMBER of project "PRV"
    And "carol" is STAKEHOLDER of project "PRV"
    And "bob" opens an event stream
    And "carol" opens an event stream
    And the client is logged in as "alice"
    When the client calls DELETE "/api/v1/projects/{project:PRV}"
    Then the response status is 204
    And the event stream of "bob" receives "project.deleted" with
      | $.entity | project |
      | $.change | deleted |
      | $.item   | null    |
    And the event stream of "carol" receives "project.deleted" as the next event

  Scenario: A member is told that the project was deleted after a rename cleared the reader cache
    Given "bob" is TEAM_MEMBER of project "PRV"
    And "bob" opens an event stream
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Seen by bob", "type": "USER_STORY"}
      """
    Then the event stream of "bob" receives "story.created"
    Given the event dispatcher is held
    When the client calls PUT "/api/v1/projects/{project:PRV}" with body
      """
      {"name": "Renamed", "startDate": "2026-02-01", "privateProject": true, "planningPoker": "INTEGER"}
      """
    Then the response status is 200
    Given the change events are built
    When the client calls DELETE "/api/v1/projects/{project:PRV}"
    Then the response status is 204
    Given the event dispatcher is released
    Then the event stream of "bob" receives "project.deleted"

  Scenario: A non-member gets nothing of a deleted project, even when watching it
    Given "bob" opens an event stream watching "PRV"
    And the client is logged in as "alice"
    When the client calls DELETE "/api/v1/projects/{project:PRV}"
    Then the response status is 204
    And the event stream of "bob" receives no event

  Scenario: The watchers of a deleted public project are told
    Given "bob" opens an event stream watching "PUB"
    And the client is logged in as "carol"
    When the client calls DELETE "/api/v1/projects/{project:PUB}"
    Then the response status is 204
    And the event stream of "bob" receives "project.deleted" as the next event

  Scenario: A project created on an existing team reaches the members of that team only
    Given "bob" is TEAM_MEMBER of project "PRV"
    And "bob" opens an event stream
    And "carol" opens an event stream
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects" with body
      """
      {"pkey": "WEB", "name": "Web", "startDate": "2026-01-05", "privateProject": true,
       "planningPoker": "INTEGER", "teamId": {team:Team PRV}}
      """
    Then the response status is 201
    And the event stream of "bob" receives "project.created" with
      | $.item.pkey       | WEB         |
      | $.item.myRoles[0] | TEAM_MEMBER |
    And the event stream of "carol" receives no event

  Scenario: A project moved to another team reaches the new team, and the old team only learns that it left
    Given "bob" is TEAM_MEMBER of project "PRV"
    And the team "Other" exists with owner "alice"
    And "carol" is TEAM_MEMBER of team "Other"
    And "bob" opens an event stream
    And "carol" opens an event stream
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:PRV}/team" with body
      """
      {"teamId": {team:Other}}
      """
    Then the response status is 200
    And the event stream of "carol" receives "project.updated" with
      | $.item.myRoles[0] | TEAM_MEMBER |
    And the event stream of "bob" receives "membership.changed" as the next event
    And the event has
      | $.item | null |
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "For the new team", "type": "USER_STORY"}
      """
    Then the event stream of "carol" receives "story.created" with
      | $.item.name | For the new team |
    And the event stream of "bob" receives no event

  Scenario: Renaming a project in a loop does not reload the readers of the other projects
    Given 20 members of project "PUB" have an event stream open
    And "alice" opens an event stream
    And the access loads of the event stream readers are counted
    And the client is logged in as "alice"
    When the client renames the private project "PRV" 100 times
    Then the event stream of "alice" receives 100 "project.updated"
    And the access of each of these members was loaded at most once
    And none of these members receives an event

  Scenario: Opening streams in a loop with an old last event id is limited, the other users keep receiving
    Given the clock is stopped
    And "bob" is TEAM_MEMBER of project "PRV"
    And "bob" opens an event stream
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Replayed", "type": "USER_STORY"}
      """
    Then the event stream of "bob" receives "story.created"
    When "alice" opens 25 event streams with the last event id received by "bob"
    Then 5 of these event streams were refused with status 429
    And the event stream of "alice" receives "activity.created" as the next event
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Still live", "type": "USER_STORY"}
      """
    Then the event stream of "bob" receives "story.created" with
      | $.item.name | Still live |
