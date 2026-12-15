Feature: Comment API

  Background:
    Given the user "alice" exists
    And the user "po" exists
    And the user "sm" exists
    And the user "tm" exists
    And the user "tm2" exists
    And the user "sh" exists
    And the user "out" exists
    And the administrator "root" exists
    And the project "KAN" exists with owner "alice"
    And "po" is PRODUCT_OWNER of project "KAN"
    And "sm" is SCRUM_MASTER of project "KAN"
    And "tm" is TEAM_MEMBER of project "KAN"
    And "tm2" is TEAM_MEMBER of project "KAN"
    And "sh" is STAKEHOLDER of project "KAN"
    And the story "Login" exists in project "KAN" created by "tm"
    And the task "Write form" exists in the story "Login" with state TODO and estimation 3
    And the feature "Search" exists in project "KAN"
    And the doc page "Guide" exists in project "KAN"

  Scenario Outline: Listing comments
    Given the comment "Looks good" exists on the <type> "<target>" by "tm"
    And the client is logged in as "<user>"
    When the client calls GET "/api/v1/projects/{project:KAN}/<path>/comments"
    Then the response status is <status>

    Examples:
      | type    | target     | path                     | user | status |
      | story   | Login      | stories/{story:Login}    | po   | 200    |
      | story   | Login      | stories/{story:Login}    | sm   | 200    |
      | story   | Login      | stories/{story:Login}    | tm   | 200    |
      | story   | Login      | stories/{story:Login}    | sh   | 200    |
      | story   | Login      | stories/{story:Login}    | root | 200    |
      | story   | Login      | stories/{story:Login}    | out  | 404    |
      | task    | Write form | tasks/{task:Write form}  | sh   | 200    |
      | task    | Write form | tasks/{task:Write form}  | out  | 404    |
      | feature | Search     | features/{feature:Search} | sh  | 200    |
      | feature | Search     | features/{feature:Search} | out | 404    |
      | page    | Guide      | doc-pages/{page:Guide}   | po   | 200    |
      | page    | Guide      | doc-pages/{page:Guide}   | sh   | 200    |
      | page    | Guide      | doc-pages/{page:Guide}   | root | 200    |
      | page    | Guide      | doc-pages/{page:Guide}   | out  | 404    |

  Scenario: Comments are listed oldest first with the rights of the caller
    Given the comment "First" exists on the story "Login" by "tm"
    And the comment "Second" exists on the story "Login" by "po"
    And the comment "Elsewhere" exists on the task "Write form" by "tm"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments"
    Then the response status is 200
    And the response field "$" has 2 items
    And the response field "$[0].body" is "First"
    And the response field "$[0].targetType" is "STORY"
    And the response field "$[0].targetId" is the id "{story:Login}"
    And the response field "$[0].author.username" is "tm"
    And the response field "$[0].createdAt" is not null
    And the response field "$[0].editedAt" is null
    And the response field "$[0].canEdit" is true
    And the response field "$[0].canDelete" is true
    And the response field "$[1].body" is "Second"
    And the response field "$[1].canEdit" is false
    And the response field "$[1].canDelete" is false

  Scenario: The Product Owner may delete but not edit the comments of others
    Given the comment "First" exists on the story "Login" by "tm"
    And the client is logged in as "po"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments"
    Then the response field "$[0].canEdit" is false
    And the response field "$[0].canDelete" is true

  Scenario: An anonymous client cannot list comments
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments"
    Then the response status is 401

  Scenario Outline: Adding a comment
    Given the client is logged in as "<user>"
    When the client calls POST "/api/v1/projects/{project:KAN}/<path>/comments" with body
      """
      {"body": "Nice work"}
      """
    Then the response status is <status>

    Examples:
      | path                      | user  | status |
      | stories/{story:Login}     | po    | 201    |
      | stories/{story:Login}     | sm    | 201    |
      | stories/{story:Login}     | tm    | 201    |
      | stories/{story:Login}     | sh    | 201    |
      | stories/{story:Login}     | alice | 201    |
      | stories/{story:Login}     | root  | 201    |
      | stories/{story:Login}     | out   | 404    |
      | tasks/{task:Write form}   | sh    | 201    |
      | tasks/{task:Write form}   | out   | 404    |
      | features/{feature:Search} | sh    | 201    |
      | features/{feature:Search} | out   | 404    |
      | doc-pages/{page:Guide}    | po    | 201    |
      | doc-pages/{page:Guide}    | sm    | 201    |
      | doc-pages/{page:Guide}    | tm    | 201    |
      | doc-pages/{page:Guide}    | sh    | 201    |
      | doc-pages/{page:Guide}    | out   | 404    |

  Scenario Outline: A new comment is returned with its target and author
    Given the client is logged in as "sh"
    When the client calls POST "/api/v1/projects/{project:KAN}/<path>/comments" with body
      """
      {"body": "  Line one  "}
      """
    Then the response status is 201
    And the response field "$.id" is not null
    And the response field "$.body" is "Line one"
    And the response field "$.targetType" is "<type>"
    And the response field "$.targetId" is the id "<id>"
    And the response field "$.author.username" is "sh"
    And the response field "$.editedAt" is null
    And the response field "$.canEdit" is true
    And the response field "$.canDelete" is true

    Examples:
      | path                      | type    | id                |
      | stories/{story:Login}     | STORY   | {story:Login}     |
      | tasks/{task:Write form}   | TASK    | {task:Write form} |
      | features/{feature:Search} | FEATURE | {feature:Search}  |
      | doc-pages/{page:Guide}    | DOC_PAGE | {page:Guide}     |

  Scenario: A non-member reads the comments of a public project but cannot post
    Given the project "KAN" is public
    And the comment "Looks good" exists on the story "Login" by "tm"
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments"
    Then the response status is 200
    And the response field "$" has 1 items
    And the response field "$[0].canEdit" is false
    And the response field "$[0].canDelete" is false
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments" with body
      """
      {"body": "Drive-by"}
      """
    Then the response status is 403

  Scenario Outline: The comment target must exist in the project
    Given the project "OTH" exists with owner "alice"
    And the story "Other story" exists in project "OTH" created by "alice"
    And the task "Other task" exists in the story "Other story" with state TODO and estimation 1
    And the feature "Other feature" exists in project "OTH"
    And the doc page "Other page" exists in project "OTH"
    And the client is logged in as "po"
    When the client calls <method> "/api/v1/projects/{project:KAN}/<path>/comments" with body
      """
      {"body": "Lost"}
      """
    Then the response status is 404
    And the response field "$.code" is "<code>"

    Examples:
      | method | path                             | code              |
      | GET    | stories/999999                   | STORY_NOT_FOUND   |
      | POST   | stories/{story:Other story}      | STORY_NOT_FOUND   |
      | GET    | tasks/{task:Other task}          | TASK_NOT_FOUND    |
      | POST   | tasks/999999                     | TASK_NOT_FOUND    |
      | GET    | features/{feature:Other feature} | FEATURE_NOT_FOUND |
      | POST   | features/999999                  | FEATURE_NOT_FOUND |
      | GET    | doc-pages/{page:Other page}      | DOC_PAGE_NOT_FOUND |
      | POST   | doc-pages/999999                 | DOC_PAGE_NOT_FOUND |

  Scenario: A blank comment is rejected
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments" with body
      """
      {"body": "   "}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"

  Scenario: A comment is limited to 5000 characters
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments" with a comment of 5001 characters
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"
    When the client calls POST "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments" with a comment of 5000 characters
    Then the response status is 201

  Scenario Outline: The author edits a comment
    Given the comment "Draft" exists on the story "Login" by "<user>"
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/comments/{comment:Draft}" with body
      """
      {"body": " Final "}
      """
    Then the response status is 200
    And the response field "$.body" is "Final"
    And the response field "$.editedAt" is not null
    And the comment "Draft" does not exist

    Examples:
      | user |
      | po   |
      | sm   |
      | tm   |
      | sh   |
      | root |

  Scenario: An unchanged body does not mark the comment edited
    Given the comment "Draft" exists on the story "Login" by "tm"
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/comments/{comment:Draft}" with body
      """
      {"body": "Draft  "}
      """
    Then the response status is 200
    And the response field "$.editedAt" is null
    And the comment "Draft" is not marked edited

  Scenario: An edit is validated
    Given the comment "Draft" exists on the story "Login" by "tm"
    And the client is logged in as "tm"
    When the client calls PUT "/api/v1/projects/{project:KAN}/comments/{comment:Draft}" with body
      """
      {"body": ""}
      """
    Then the response status is 400
    When the client calls PUT "/api/v1/projects/{project:KAN}/comments/{comment:Draft}" with a comment of 5001 characters
    Then the response status is 400

  Scenario Outline: Nobody edits the comment of someone else
    Given the comment "Mine" exists on the story "Login" by "tm"
    And the client is logged in as "<user>"
    When the client calls PUT "/api/v1/projects/{project:KAN}/comments/{comment:Mine}" with body
      """
      {"body": "Rewritten"}
      """
    Then the response status is <status>

    Examples:
      | user  | status |
      | po    | 403    |
      | sm    | 403    |
      | tm2   | 403    |
      | sh    | 403    |
      | alice | 403    |
      | root  | 403    |
      | out   | 404    |

  Scenario Outline: Deleting a comment
    Given the comment "Mine" exists on the story "Login" by "tm"
    And the client is logged in as "<user>"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/comments/{comment:Mine}"
    Then the response status is <status>

    Examples:
      | user  | status |
      | tm    | 204    |
      | po    | 204    |
      | sm    | 204    |
      | alice | 204    |
      | root  | 204    |
      | tm2   | 403    |
      | sh    | 403    |
      | out   | 404    |

  Scenario: A deleted comment is gone
    Given the comment "Mine" exists on the task "Write form" by "sh"
    And the client is logged in as "sh"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/comments/{comment:Mine}"
    Then the response status is 204
    And the comment "Mine" does not exist

  Scenario: A former member keeps authorship but loses edit and delete
    Given the project "KAN" is public
    And the comment "Mine" exists on the story "Login" by "tm"
    And "tm" is no longer a member of project "KAN"
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments"
    Then the response status is 200
    And the response field "$[0].author.username" is "tm"
    And the response field "$[0].canEdit" is false
    And the response field "$[0].canDelete" is false
    When the client calls PUT "/api/v1/projects/{project:KAN}/comments/{comment:Mine}" with body
      """
      {"body": "Rewritten"}
      """
    Then the response status is 403
    When the client calls DELETE "/api/v1/projects/{project:KAN}/comments/{comment:Mine}"
    Then the response status is 403

  Scenario: A former member of a private project no longer sees its comments
    Given the comment "Mine" exists on the story "Login" by "tm"
    And "tm" is no longer a member of project "KAN"
    And the client is logged in as "tm"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/comments/{comment:Mine}"
    Then the response status is 404

  Scenario Outline: Comment writes are refused in an archived project
    Given the comment "Mine" exists on the story "Login" by "<user>"
    And the project "KAN" is archived
    And the client is logged in as "<user>"
    When the client calls <method> "/api/v1/projects/{project:KAN}/<path>" with body
      """
      {"body": "Late"}
      """
    Then the response status is 403

    Examples:
      | user | method | path                           |
      | tm   | POST   | stories/{story:Login}/comments |
      | tm   | PUT    | comments/{comment:Mine}        |
      | tm   | DELETE | comments/{comment:Mine}        |
      | po   | DELETE | comments/{comment:Mine}        |
      | sh   | POST   | features/{feature:Search}/comments |
      | sh   | POST   | doc-pages/{page:Guide}/comments    |

  Scenario: An archived project still shows its comments, read only
    Given the comment "Mine" exists on the story "Login" by "tm"
    And the project "KAN" is archived
    And the client is logged in as "tm"
    When the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments"
    Then the response status is 200
    And the response field "$[0].canEdit" is false
    And the response field "$[0].canDelete" is false

  Scenario Outline: An unknown comment or a comment of another project is not found
    Given the project "OTH" exists with owner "po"
    And the story "Other story" exists in project "OTH" created by "po"
    And the comment "Foreign" exists on the story "Other story" by "po"
    And the client is logged in as "po"
    When the client calls <method> "/api/v1/projects/{project:KAN}/comments/<id>" with body
      """
      {"body": "Changed"}
      """
    Then the response status is 404
    And the response field "$.code" is "COMMENT_NOT_FOUND"

    Examples:
      | method | id                 |
      | PUT    | 999999             |
      | DELETE | 999999             |
      | PUT    | {comment:Foreign}  |
      | DELETE | {comment:Foreign}  |

  Scenario: Deleting a story deletes its comments and the comments of its tasks
    Given the comment "On story" exists on the story "Login" by "tm"
    And the comment "On task" exists on the task "Write form" by "tm"
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/stories/{story:Login}"
    Then the response status is 204
    And the comment "On story" does not exist
    And the comment "On task" does not exist

  Scenario: Deleting a task deletes its comments
    Given the comment "On task" exists on the task "Write form" by "tm"
    And the comment "On story" exists on the story "Login" by "tm"
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/tasks/{task:Write form}"
    Then the response status is 204
    And the comment "On task" does not exist
    And the client calls GET "/api/v1/projects/{project:KAN}/stories/{story:Login}/comments"
    And the response field "$" has 1 items

  Scenario: Deleting a feature deletes its comments
    Given the comment "On feature" exists on the feature "Search" by "po"
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/features/{feature:Search}"
    Then the response status is 204
    And the comment "On feature" does not exist

  Scenario: Deleting a page deletes its comments and those of its sub-pages
    Given the doc page "Install" exists under "Guide" in project "KAN"
    And the comment "On page" exists on the page "Guide" by "sh"
    And the comment "On sub-page" exists on the page "Install" by "tm"
    And the client is logged in as "po"
    When the client calls DELETE "/api/v1/projects/{project:KAN}/docs/pages/{page:Guide}"
    Then the response status is 204
    And the comment "On page" does not exist
    And the comment "On sub-page" does not exist

  Scenario: A public project reader reads the comments of a page but cannot post
    Given the project "KAN" is public
    And the comment "Looks good" exists on the page "Guide" by "tm"
    And the client is logged in as "out"
    When the client calls GET "/api/v1/projects/{project:KAN}/doc-pages/{page:Guide}/comments"
    Then the response status is 200
    And the response field "$" has 1 items
    When the client calls POST "/api/v1/projects/{project:KAN}/doc-pages/{page:Guide}/comments" with body
      """
      {"body": "Drive-by"}
      """
    Then the response status is 403

  Scenario: A comment on a page is not written to the history
    Given the client is logged in as "sh"
    When the client calls POST "/api/v1/projects/{project:KAN}/doc-pages/{page:Guide}/comments" with body
      """
      {"body": "Typo in the second step"}
      """
    Then the response status is 201
    And the project "KAN" has no history entry for the page "Guide"

  Scenario: The readers of a project see the comments of a page on the event stream
    Given "tm" opens an event stream
    And the client is logged in as "sh"
    When the client calls POST "/api/v1/projects/{project:KAN}/doc-pages/{page:Guide}/comments" with body
      """
      {"body": "Typo in the second step"}
      """
    Then the response status is 201
    And the event stream of "tm" receives "comment.created" with
      | $.item.targetType | DOC_PAGE     |
      | $.item.targetId   | {page:Guide} |
      | $.item.body       | Typo in the second step |
      | $.item.canEdit    | false        |

  @mcp
  Scenario: The comment tools are listed with stable names
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | list_comments  |
      | add_comment    |
      | update_comment |
      | delete_comment |
    And the MCP tool "delete_comment" is marked destructive

  @mcp
  Scenario: A team member comments a task through MCP
    Given the client has an MCP token for the user "tm"
    When the client calls the MCP tool "add_comment" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "TASK", "targetId": {task:Write form}, "body": " Started "}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.body" is "Started"
    And the MCP tool result field "$.targetType" is "TASK"
    When the client calls the MCP tool "update_comment" with arguments
      """
      {"projectId": {project:KAN}, "commentId": {comment:Started}, "body": "Half done"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.body" is "Half done"
    When the client calls the MCP tool "list_comments" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "TASK", "targetId": {task:Write form}}
      """
    Then the MCP tool result has 1 items
    And the MCP tool result item 0 field "$.body" is "Half done"
    When the client calls the MCP tool "delete_comment" with arguments
      """
      {"projectId": {project:KAN}, "commentId": {comment:Half done}}
      """
    Then the MCP tool call succeeds
    And the comment "Half done" does not exist

  @mcp
  Scenario: A stakeholder comments a documentation page through MCP
    Given the client has an MCP token for the user "sh"
    When the client calls the MCP tool "add_comment" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "DOC_PAGE", "targetId": {page:Guide}, "body": "Needs a diagram"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.targetType" is "DOC_PAGE"
    When the client calls the MCP tool "list_comments" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "DOC_PAGE", "targetId": {page:Guide}}
      """
    Then the MCP tool result has 1 items
    And the MCP tool result item 0 field "$.body" is "Needs a diagram"
    When the client calls the MCP tool "list_comments" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "DOC_PAGE", "targetId": 999999}
      """
    Then the MCP tool call fails with "DOC_PAGE_NOT_FOUND"
    When the client calls the MCP tool "list_history" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "DOC_PAGE", "targetId": {page:Guide}}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"

  @mcp
  Scenario: A non-member does not see the comments of a page through MCP
    Given the comment "Mine" exists on the page "Guide" by "tm"
    And the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_comments" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "DOC_PAGE", "targetId": {page:Guide}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"

  @mcp
  Scenario: The MCP tools apply the comment rules
    Given the comment "Mine" exists on the story "Login" by "tm"
    And the client has an MCP token for the user "tm2"
    When the client calls the MCP tool "update_comment" with arguments
      """
      {"projectId": {project:KAN}, "commentId": {comment:Mine}, "body": "Rewritten"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "delete_comment" with arguments
      """
      {"projectId": {project:KAN}, "commentId": {comment:Mine}}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "add_comment" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "STORY", "targetId": {story:Login}, "body": "  "}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"
    When the client calls the MCP tool "list_comments" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "FEATURE", "targetId": 999999}
      """
    Then the MCP tool call fails with "FEATURE_NOT_FOUND"

  @mcp
  Scenario: A non-member does not see the comments through MCP
    Given the comment "Mine" exists on the story "Login" by "tm"
    And the client has an MCP token for the user "out"
    When the client calls the MCP tool "list_comments" with arguments
      """
      {"projectId": {project:KAN}, "targetType": "STORY", "targetId": {story:Login}}
      """
    Then the MCP tool call fails with exactly "PROJECT_NOT_FOUND"

  @mcp
  Scenario: An unauthenticated comment tool call is rejected
    When the client calls the MCP tool "list_comments" with arguments
      """
      {"projectId": 1, "targetType": "STORY", "targetId": 1}
      """
    Then the response status is 401
    And the response header "WWW-Authenticate" contains "resource_metadata"
