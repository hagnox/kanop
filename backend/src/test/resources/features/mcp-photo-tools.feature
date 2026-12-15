@mcp
Feature: MCP profile photo tools

  Background:
    Given the user "alice" exists
    And the user "bob" exists
    And the project "KAN" exists with owner "alice"
    And "bob" is TEAM_MEMBER of project "KAN"

  Scenario: The photo tools act on the current user only, only the removal is destructive
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP method "tools/list"
    Then the response status is 200
    And the MCP tool list contains
      | set_my_photo    |
      | delete_my_photo |
    And the MCP tool "set_my_photo" has the parameters "content"
    And the MCP tool "delete_my_photo" has no parameter
    And the MCP tool "delete_my_photo" is marked destructive
    And the MCP tool "set_my_photo" is not marked destructive

  Scenario: A user sets a photo through the same checks as the upload, then removes it
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "set_my_photo" with the photo "a PNG with a text comment"
    Then the MCP tool call succeeds
    And the MCP tool result field "$.username" is "alice"
    And the MCP tool result field "$.photoUrl" is the photo URL of "alice"
    And the photo of "alice" comes from "UPLOAD"
    And the stored photo of "alice" is 256x256 pixels
    And the stored photo of "alice" holds no metadata
    When the client calls the MCP tool "set_my_photo" with the photo "a JPEG of 400x200 rotated by EXIF"
    Then the MCP tool call succeeds
    And the stored photo of "alice" has the type "image/jpeg"
    And the stored photo of "alice" is 128x256 pixels
    And the MCP tool result field "$.photoUrl" is the photo URL of "alice"
    When the client calls the MCP tool "delete_my_photo" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the user "alice" has no photo
    When the client calls the MCP tool "get_current_user" with arguments
      """
      {}
      """
    Then the MCP tool result field "$.photoUrl" is "null"
    When the client calls the MCP tool "delete_my_photo" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds

  Scenario Outline: A photo refused by the upload is refused with the same code
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "set_my_photo" with the photo "<file>"
    Then the MCP tool call fails with "<code>"
    And the user "alice" has no photo

    Examples:
      | file             | code                   |
      | an SVG image     | UNSUPPORTED_PHOTO_TYPE |
      | a GIF image      | UNSUPPORTED_PHOTO_TYPE |
      | a simple WebP    | UNSUPPORTED_PHOTO_TYPE |
      | an HTML page     | UNSUPPORTED_PHOTO_TYPE |
      | a damaged PNG    | INVALID_PHOTO          |
      | an empty file    | INVALID_PHOTO          |
      | a PNG of 5000x10 | INVALID_PHOTO          |
      | an oversized PNG | PHOTO_TOO_LARGE        |

  Scenario: Content that is not base64 is refused
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "set_my_photo" with arguments
      """
      {"content": "not base64 !"}
      """
    Then the MCP tool call fails with "VALIDATION_ERROR"
    And the user "alice" has no photo

  Scenario: Setting and removing a photo leaves the other users' photos alone
    Given the user "alice" has an uploaded photo
    And the client has an MCP token for the user "bob"
    When the client calls the MCP tool "set_my_photo" with the photo "a PNG of 100x80"
    Then the MCP tool call succeeds
    And the MCP tool result field "$.username" is "bob"
    When the client calls the MCP tool "delete_my_photo" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the user "bob" has no photo
    And the photo of "alice" comes from "UPLOAD"
    And the stored photo of "alice" is 64x64 pixels

  Scenario Outline: An unauthenticated photo call is rejected
    When the client calls the MCP tool "<tool>" with arguments
      """
      <arguments>
      """
    Then the response status is 401

    Examples:
      | tool            | arguments          |
      | set_my_photo    | {"content": "AAAA"} |
      | delete_my_photo | {}                 |
