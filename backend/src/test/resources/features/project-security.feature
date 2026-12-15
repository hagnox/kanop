Feature: Project security bean

  Background:
    Given the user "owner" exists
    And the user "sm" exists
    And the user "dev" exists
    And the user "viewer" exists
    And the user "outsider" exists
    And the administrator "root" exists
    And a private project "PRIV" owned by "owner"
    And the user "sm" has the role "SCRUM_MASTER" in the project "PRIV"
    And the user "dev" has the role "TEAM_MEMBER" in the project "PRIV"
    And the user "viewer" has the role "STAKEHOLDER" in the project "PRIV"

  Scenario Outline: Read access on a private project
    Given the client is logged in as "<user>"
    When the client calls GET "/test-support/projects/PRIV/read"
    Then the response status is <status>

    Examples:
      | user     | status |
      | owner    | 200    |
      | sm       | 200    |
      | dev      | 200    |
      | viewer   | 200    |
      | root     | 200    |
      | outsider | 403    |

  Scenario Outline: Role checks
    Given the client is logged in as "<user>"
    When the client calls GET "/test-support/projects/PRIV/<check>"
    Then the response status is <status>

    Examples:
      | user   | check   | status |
      | owner  | po      | 200    |
      | sm     | po      | 403    |
      | sm     | sm      | 200    |
      | sm     | po-sm   | 200    |
      | dev    | po-sm   | 403    |
      | dev    | team    | 200    |
      | owner  | team    | 200    |
      | viewer | member  | 200    |
      | viewer | team    | 403    |
      | viewer | project | 403    |
      | dev    | project | 200    |

  Scenario: Any authenticated user reads a public project
    Given a public project "PUB" owned by "owner"
    And the client is logged in as "outsider"
    When the client calls GET "/test-support/projects/PUB/read"
    Then the response status is 200
    When the client calls GET "/test-support/projects/PUB/member"
    Then the response status is 403

  Scenario: An archived project stays readable but is not writable
    Given the project "PRIV" is archived
    And the client is logged in as "owner"
    When the client calls GET "/test-support/projects/PRIV/read"
    Then the response status is 200
    When the client calls GET "/test-support/projects/PRIV/po-writable"
    Then the response status is 403

  Scenario: An administrator writes to an archived project
    Given the project "PRIV" is archived
    And the client is logged in as "root"
    When the client calls GET "/test-support/projects/PRIV/po-writable"
    Then the response status is 200

  Scenario: An anonymous client is rejected
    When the client calls GET "/test-support/projects/PRIV/read"
    Then the response status is 401
