Feature: Database connections

  The connection pool closes each connection after its maximum lifetime, the ones that ran the schema
  migrations included. The schema keeps working on the connections that replace them.

  Scenario: Check constraints still work once the connections that created them are closed
    Given the connection pool has replaced all its connections
    And the user "alice" exists
    And the user "bob" exists
    And a private project "PRV" owned by "alice"
    And "bob" is TEAM_MEMBER of project "PRV"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:PRV}/stories" with body
      """
      {"name": "Search", "type": "USER_STORY"}
      """
    Then the response status is 201
