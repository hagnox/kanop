Feature: Invitations by e-mail

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "out" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And the team "Core" exists with owner "alice"
    And "sm" is SCRUM_MASTER of team "Core"
    And "tm" is TEAM_MEMBER of team "Core"

  Scenario Outline: Only the Scrum Master and the owner see and send the invitations of a project
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/invitations"
    Then the response status is <list>
    When the client calls POST "/api/v1/projects/{project:KAN}/invitations" with body
      """
      {"email": "guest@example.org", "role": "STAKEHOLDER"}
      """
    Then the response status is <invite>

    Examples:
      | user  | list | invite |
      | alice | 200  | 201    |
      | sm    | 200  | 201    |
      | po    | 403  | 403    |
      | tm    | 403  | 403    |
      | out   | 404  | 404    |

  Scenario: An invited stakeholder registers with the mailed link and joins the project at once
    Given the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/invitations" with body
      """
      {"email": "Guest@Example.org", "role": "STAKEHOLDER"}
      """
    Then the response status is 201
    And the response field "$.invitation.email" is "guest@example.org"
    And the response field "$.invitation.role" is "STAKEHOLDER"
    And the response field "$.mailSent" is true
    And the response field "$.link" is null
    And the email to the address "guest@example.org" has the subject "[Kanop] You are invited to join a project"
    And the email to the address "guest@example.org" contains "http://localhost:8080/register?token="
    And the client keeps the invitation link mailed to "guest@example.org"
    And the invitation links are stored hashed
    Given the client drops its credentials
    When the client looks up the kept invitation link
    Then the response status is 200
    And the response field "$.email" is "guest@example.org"
    And the response field "$.targetType" is "PROJECT"
    And the response field "$.role" is "STAKEHOLDER"
    And the response field "$.approvalNeeded" is false
    When the client registers "guest" with the address "guest@example.org" and the kept invitation link
    Then the response status is 202
    And "guest" holds the project role STAKEHOLDER in "KAN"
    And 0 invitations of "guest@example.org" are pending
    When the client logs in as "guest" with password "a-long-enough-secret"
    Then the response status is 200

  Scenario: The invitation link opens registration even when it is closed
    Given self-registration is disabled
    And the client is logged in as "sm"
    And the client calls POST "/api/v1/projects/{project:KAN}/invitations" with body
      """
      {"email": "guest@example.org", "role": "PRODUCT_OWNER"}
      """
    And the client keeps the invitation link mailed to "guest@example.org"
    And the client drops its credentials
    When the client registers "guest" with the address "guest@example.org" and the kept invitation link
    Then the response status is 202
    And "guest" holds the project role PRODUCT_OWNER in "KAN"

  Scenario: The invitation link registers only the invited address
    Given the client is logged in as "sm"
    And the client calls POST "/api/v1/projects/{project:KAN}/invitations" with body
      """
      {"email": "guest@example.org", "role": "STAKEHOLDER"}
      """
    And the client keeps the invitation link mailed to "guest@example.org"
    And the client drops its credentials
    When the client registers "other" with the address "other@example.org" and the kept invitation link
    Then the response status is 400
    And the response field "$.code" is "INVITATION_INVALID"
    And 1 invitation of "guest@example.org" is pending

  Scenario: Inviting the same address again changes the role and replaces the link
    Given the client is logged in as "sm"
    And the client calls POST "/api/v1/projects/{project:KAN}/invitations" with body
      """
      {"email": "guest@example.org", "role": "STAKEHOLDER"}
      """
    And the client keeps the invitation link mailed to "guest@example.org"
    When the client calls POST "/api/v1/projects/{project:KAN}/invitations" with body
      """
      {"email": "guest@example.org", "role": "PRODUCT_OWNER"}
      """
    Then the response status is 201
    And 1 invitation of "guest@example.org" is pending
    When the client calls GET "/api/v1/projects/{project:KAN}/invitations"
    Then the response field "$" has 1 items
    And the response field "$[0].role" is "PRODUCT_OWNER"
    And the response field "$[0].invitedBy.username" is "sm"
    When the client looks up the kept invitation link
    Then the response status is 400
    And the response field "$.code" is "INVITATION_INVALID"
    When the client keeps the invitation link mailed to "guest@example.org"
    And the client drops its credentials
    And the client registers "guest" with the address "guest@example.org" and the kept invitation link
    Then the response status is 202
    And "guest" holds the project role PRODUCT_OWNER in "KAN"

  Scenario: A revoked invitation gives no access
    Given the client is logged in as "sm"
    And the client calls POST "/api/v1/projects/{project:KAN}/invitations" with body
      """
      {"email": "guest@example.org", "role": "STAKEHOLDER"}
      """
    And the client keeps the invitation link mailed to "guest@example.org"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/invitations/{invitation:guest@example.org}"
    Then the response status is 204
    And 0 invitations of "guest@example.org" are pending
    When the client calls DELETE "/api/v1/projects/{project:KAN}/invitations/999999"
    Then the response status is 404
    And the response field "$.code" is "INVITATION_NOT_FOUND"
    Given the client drops its credentials
    When the client registers "guest" with the address "guest@example.org" and the kept invitation link
    Then the response status is 400
    And the response field "$.code" is "INVITATION_INVALID"

  Scenario: An expired invitation stays listed as expired and gives no access
    Given the client is logged in as "sm"
    And the client calls POST "/api/v1/projects/{project:KAN}/invitations" with body
      """
      {"email": "guest@example.org", "role": "STAKEHOLDER"}
      """
    And the client keeps the invitation link mailed to "guest@example.org"
    And the invitation of "guest@example.org" has expired
    When the client calls GET "/api/v1/projects/{project:KAN}/invitations"
    Then the response field "$[0].expired" is true
    Given the client drops its credentials
    When the client looks up the kept invitation link
    Then the response status is 400
    When the client registers "guest" with the address "guest@example.org" and the kept invitation link
    Then the response status is 400
    And the response field "$.code" is "INVITATION_INVALID"

  Scenario: An account that already has the address gets the role at its next sign-in
    Given the user "newbie" exists
    And the client is logged in as "alice"
    And the client calls POST "/api/v1/teams/{team:Core}/invitations" with body
      """
      {"email": "newbie@example.org", "role": "TEAM_MEMBER"}
      """
    And the email to the address "newbie@example.org" has the subject "[Kanop] You are invited to join a team"
    And the client drops its credentials
    When the client logs in as "newbie" with password "correct-horse-battery"
    Then the response status is 200
    And "newbie" holds the team role TEAM_MEMBER in "Core"
    And 0 invitations of "newbie@example.org" are pending

  Scenario: An invitation never takes a role away
    Given the project "CORE" exists with owner "alice"
    And the project "CORE" belongs to the team "Core"
    And "po" is PRODUCT_OWNER of project "CORE"
    And the client is logged in as "alice"
    And the client calls POST "/api/v1/teams/{team:Core}/invitations" with body
      """
      {"email": "sm@example.org", "role": "TEAM_MEMBER"}
      """
    And the client calls POST "/api/v1/teams/{team:Core}/invitations" with body
      """
      {"email": "po@example.org", "role": "TEAM_MEMBER"}
      """
    And the client calls POST "/api/v1/projects/{project:KAN}/invitations" with body
      """
      {"email": "tm@example.org", "role": "STAKEHOLDER"}
      """
    And the client drops its credentials
    When the client logs in as "sm" with password "correct-horse-battery"
    And the client logs in as "tm" with password "correct-horse-battery"
    And the client logs in as "po" with password "correct-horse-battery"
    Then "sm" holds the team role SCRUM_MASTER in "Core"
    And "tm" holds no project role in "KAN"
    And "po" holds the project role PRODUCT_OWNER in "CORE"
    And 0 invitations of "sm@example.org" are pending
    And 0 invitations of "tm@example.org" are pending

  Scenario: Without a mail server the answer carries the link to pass on, and its account waits for an administrator
    Given no mail server is configured
    And the administrator "root" exists
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/invitations" with body
      """
      {"email": "guest@example.org", "role": "STAKEHOLDER"}
      """
    Then the response status is 201
    And the response field "$.mailSent" is false
    And the client keeps the invitation link of the response
    And no email has been sent yet
    Given the client drops its credentials
    When the client looks up the kept invitation link
    Then the response field "$.approvalNeeded" is true
    When the client registers "guest" with the address "guest@example.org" and the kept invitation link
    Then the response status is 202
    And "guest" holds the project role STAKEHOLDER in "KAN"
    When the client logs in as "guest" with password "a-long-enough-secret"
    Then the response status is 401
    Given the client is logged in as "root"
    When the client calls POST "/api/v1/admin/users/{user:guest}/activation"
    Then the response status is 200
    When the client logs in as "guest" with password "a-long-enough-secret"
    Then the response status is 200

  Scenario: Every link sent counts towards the hourly cap, a new link for the same address too
    Given "sm" has sent 29 invitations in the last hour
    And the client is logged in as "sm"
    When the client calls POST "/api/v1/projects/{project:KAN}/invitations" with body
      """
      {"email": "guest@example.org", "role": "STAKEHOLDER"}
      """
    Then the response status is 201
    When the client calls POST "/api/v1/projects/{project:KAN}/invitations" with body
      """
      {"email": "guest@example.org", "role": "STAKEHOLDER"}
      """
    Then the response status is 429
    And the response field "$.code" is "RATE_LIMITED"

  Scenario Outline: Invitations to a project take a project role, and a stakeholder only on a private project
    Given the project "PUB" exists with owner "alice"
    And the project "PUB" is public
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:<project>}/invitations" with body
      """
      {"email": "<email>", "role": "<role>"}
      """
    Then the response status is 400
    And the response field "$.code" is "<code>"

    Examples:
      | project | email             | role         | code                          |
      | PUB     | guest@example.org | STAKEHOLDER  | STAKEHOLDER_ON_PUBLIC_PROJECT |
      | KAN     | guest@example.org | SCRUM_MASTER | INVALID_ROLE_SET              |
      | KAN     | not-an-address    | STAKEHOLDER  | VALIDATION_ERROR              |

  Scenario Outline: Only the owner and the Scrum Masters of a team invite to it
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/teams/{team:Core}/invitations" with body
      """
      {"email": "guest@example.org", "role": "SCRUM_MASTER"}
      """
    Then the response status is <invite>
    When the client calls GET "/api/v1/teams/{team:Core}/invitations"
    Then the response status is <list>

    Examples:
      | user  | invite | list |
      | alice | 201    | 200  |
      | sm    | 201    | 200  |
      | tm    | 403    | 403  |
      | out   | 404    | 404  |
