Feature: User photo API

  Background:
    Given the user "alice" exists
    And the user "bob" exists
    And the project "KAN" exists with owner "alice"
    And "bob" is TEAM_MEMBER of project "KAN"

  Scenario: A user uploads a PNG photo, scaled down to fit 256 pixels
    Given the client is logged in as "alice"
    When the client uploads "a PNG of 600x400" as photo
    Then the response status is 200
    And the response field "$.username" is "alice"
    And the response field "$.photoUrl" is the photo URL of "alice"
    And the photo of "alice" comes from "UPLOAD"
    And the stored photo of "alice" has the type "image/png"
    And the stored photo of "alice" is 256x171 pixels

  Scenario: A small photo keeps its size
    Given the client is logged in as "alice"
    When the client uploads "a PNG of 100x80" as photo
    Then the response status is 200
    And the stored photo of "alice" is 100x80 pixels

  Scenario: Metadata of a PNG is not kept
    Given the client is logged in as "alice"
    When the client uploads "a PNG with a text comment" as photo
    Then the response status is 200
    And the stored photo of "alice" holds no metadata

  Scenario: A compressed text bomb in a PNG is dropped unread
    Given the client is logged in as "alice"
    When the client uploads "a PNG with a compressed text bomb" as photo
    Then the response status is 200
    And the upload took less than 3 seconds
    And the stored photo of "alice" is 10x10 pixels
    And the stored photo of "alice" holds no metadata

  Scenario Outline: Each EXIF orientation is applied to the pixels
    Given the client is logged in as "alice"
    When the client uploads "a four-colour JPEG of 200x100 with EXIF orientation <orientation>" as photo
    Then the response status is 200
    And the stored photo of "alice" is <size> pixels
    And the stored photo of "alice" has the corners "<corners>"
    And the stored photo of "alice" holds no metadata

    Examples:
      | orientation | size    | corners |
      | 1           | 200x100 | RGWB    |
      | 2           | 200x100 | GRBW    |
      | 3           | 200x100 | WBRG    |
      | 4           | 200x100 | BWGR    |
      | 5           | 100x200 | RBWG    |
      | 6           | 100x200 | BRGW    |
      | 7           | 100x200 | WGRB    |
      | 8           | 100x200 | GWBR    |

  Scenario: A JPEG is re-encoded, its EXIF orientation applied and the EXIF block dropped
    Given the client is logged in as "alice"
    When the client uploads "a JPEG of 400x200 rotated by EXIF" as photo
    Then the response status is 200
    And the stored photo of "alice" has the type "image/jpeg"
    And the stored photo of "alice" is 128x256 pixels
    And the stored photo of "alice" holds no metadata

  Scenario: A progressive JPEG within the limits is re-encoded
    Given the client is logged in as "alice"
    When the client uploads "a progressive JPEG of 600x400" as photo
    Then the response status is 200
    And the stored photo of "alice" has the type "image/jpeg"
    And the stored photo of "alice" is 256x171 pixels

  Scenario: A large progressive JPEG is refused from its header, before any decoding
    Given the client is logged in as "alice"
    And every image decoder is busy
    When the client uploads "a progressive JPEG of 2100x2100" as photo
    Then the response status is 400
    And the response field "$.code" is "INVALID_PHOTO"
    And the response field "$.message" is "A progressive JPEG must not exceed 4 megapixels"
    And the user "alice" has no photo

  Scenario: A baseline JPEG of the same size is decoded
    Given the client is logged in as "alice"
    When the client uploads "a JPEG of 2100x2100" as photo
    Then the response status is 200
    And the stored photo of "alice" is 256x256 pixels

  Scenario: The colour profile, comments and application data of a JPEG are not kept
    Given the client is logged in as "alice"
    When the client uploads "a JPEG with a colour profile and comments" as photo
    Then the response status is 200
    And the stored photo of "alice" has the type "image/jpeg"
    And the stored photo of "alice" is 256x128 pixels
    And the stored photo of "alice" holds no metadata

  Scenario: While every image decoder is busy, an upload is refused with a retry delay
    Given the client is logged in as "alice"
    And every image decoder is busy
    When the client uploads "a PNG of 100x80" as photo
    Then the response status is 503
    And the response field "$.code" is "TEMPORARILY_UNAVAILABLE"
    And the response header "Retry-After" is "5"
    And the user "alice" has no photo
    Given the image decoders are free
    When the client uploads "a PNG of 100x80" as photo
    Then the response status is 200

  Scenario: A WebP photo is refused with a clear error
    Given the client is logged in as "alice"
    When the client uploads "a WebP with metadata" as photo
    Then the response status is 415
    And the response field "$.code" is "UNSUPPORTED_PHOTO_TYPE"
    And the response field "$.message" is "Use a PNG or JPEG image"
    And the user "alice" has no photo

  Scenario Outline: An upload that is not a PNG or a JPEG is refused, whatever it claims to be
    Given the client is logged in as "alice"
    When the client uploads "<file>" as photo
    Then the response status is 415
    And the response field "$.code" is "UNSUPPORTED_PHOTO_TYPE"
    And the user "alice" has no photo

    Examples:
      | file          |
      | an SVG image  |
      | a GIF image   |
      | an HTML page  |
      | a simple WebP |

  Scenario Outline: A damaged, empty or too large image is refused
    Given the client is logged in as "alice"
    When the client uploads "<file>" as photo
    Then the response status is <status>
    And the response field "$.code" is "<code>"
    And the user "alice" has no photo

    Examples:
      | file              | status | code            |
      | a damaged PNG     | 400    | INVALID_PHOTO   |
      | an empty file     | 400    | INVALID_PHOTO   |
      | a PNG of 5000x10  | 400    | INVALID_PHOTO   |
      | a JPEG of 5000x10 | 400    | INVALID_PHOTO   |
      | an oversized PNG  | 413    | PHOTO_TOO_LARGE |

  Scenario: An upload without the file part is refused
    Given the client is logged in as "alice"
    When the client sends a photo upload without file
    Then the response status is 400
    And the response field "$.code" is "INVALID_REQUEST"

  Scenario: A new upload replaces the photo
    Given the user "alice" has a photo from the SSO
    And the client is logged in as "alice"
    When the client uploads "a JPEG of 400x200" as photo
    Then the response status is 200
    And the photo of "alice" comes from "UPLOAD"
    And the stored photo of "alice" has the type "image/jpeg"

  Scenario: The photo URL is part of the user summaries and of the current user
    Given the user "alice" has an uploaded photo
    And the client is logged in as "bob"
    When the client calls GET "/api/v1/users?query=alice"
    Then the response status is 200
    And the response field "$[0].photoUrl" is the photo URL of "alice"
    When the client calls GET "/api/v1/users?query=bob"
    Then the response field "$[0].photoUrl" is null
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/me"
    Then the response field "$.photoUrl" is the photo URL of "alice"

  Scenario: Another user reads the photo with safe headers
    Given the user "alice" has an uploaded photo
    And the client is logged in as "bob"
    When the client calls GET "/api/v1/users/{user:alice}/photo"
    Then the response status is 200
    And the response header "Content-Type" is "image/png"
    And the response header "X-Content-Type-Options" is "nosniff"
    And the response header "Content-Disposition" is "inline"
    And the response header "Cache-Control" is "no-cache, private"
    And the response header "Content-Security-Policy" is "default-src 'none'; sandbox"
    And the response body is the stored photo of "alice"

  Scenario: Only the current versioned photo URL may be kept by the browser
    Given the user "alice" has an uploaded photo
    And the client is logged in as "bob"
    When the client calls GET the current photo URL of "alice"
    Then the response status is 200
    And the response header "Cache-Control" is "max-age=31536000, private, immutable"
    When the client calls GET "/api/v1/users/{user:alice}/photo?v=0000000000000000"
    Then the response status is 200
    And the response header "Cache-Control" is "no-cache, private"

  Scenario: A photo the browser already has is not sent again
    Given the user "alice" has an uploaded photo
    And the client is logged in as "bob"
    And the client sends the photo ETag of "alice" as If-None-Match
    When the client calls GET "/api/v1/users/{user:alice}/photo"
    Then the response status is 304

  Scenario: A missing photo and an unknown user give the same answer
    Given the client is logged in as "bob"
    When the client calls GET "/api/v1/users/{user:alice}/photo"
    Then the response status is 404
    And the response field "$.code" is "PHOTO_NOT_FOUND"
    When the client calls GET "/api/v1/users/999999/photo"
    Then the response status is 404
    And the response field "$.code" is "PHOTO_NOT_FOUND"

  Scenario: The photo of a user who shares no team or project answers like a missing photo
    Given the user "alice" has an uploaded photo
    And the user "carol" exists
    And the client is logged in as "carol"
    When the client calls GET "/api/v1/users/{user:alice}/photo"
    Then the response status is 404
    And the response field "$.code" is "PHOTO_NOT_FOUND"
    When the client calls GET the current photo URL of "alice"
    Then the response status is 404
    And the response field "$.code" is "PHOTO_NOT_FOUND"

  Scenario: Reading a public project does not give the photos of its members
    Given the user "alice" has an uploaded photo
    And the project "KAN" is public
    And the user "carol" exists
    And the client is logged in as "carol"
    When the client calls GET "/api/v1/users/{user:alice}/photo"
    Then the response status is 404

  Scenario: The members of a team without projects see each other's photo
    Given the user "carol" exists
    And the user "carol" has an uploaded photo
    And the team "Ops" exists with owner "carol"
    And "bob" is TEAM_MEMBER of team "Ops"
    And the client is logged in as "bob"
    When the client calls GET "/api/v1/users/{user:carol}/photo"
    Then the response status is 200

  Scenario: A user reads their own photo and an administrator reads any photo
    Given the user "carol" exists
    And the user "carol" has an uploaded photo
    And the administrator "root" exists
    And the client is logged in as "carol"
    When the client calls GET "/api/v1/users/{user:carol}/photo"
    Then the response status is 200
    Given the client is logged in as "root"
    When the client calls GET "/api/v1/users/{user:carol}/photo"
    Then the response status is 200

  Scenario: A bearer token can read a photo
    Given the user "alice" has an uploaded photo
    And the client has a bearer token for the user "bob"
    When the client calls GET "/api/v1/users/{user:alice}/photo"
    Then the response status is 200

  Scenario: A user removes the photo and goes back to the initials
    Given the user "alice" has an uploaded photo
    And the client is logged in as "alice"
    When the client calls DELETE "/api/v1/me/photo"
    Then the response status is 204
    And the user "alice" has no photo
    When the client calls GET "/api/v1/me"
    Then the response field "$.photoUrl" is null
    When the client calls DELETE "/api/v1/me/photo"
    Then the response status is 204

  Scenario: Removing the photo of a user removes only that photo
    Given the user "alice" has an uploaded photo
    And the user "bob" has an uploaded photo
    And the client is logged in as "bob"
    When the client calls DELETE "/api/v1/me/photo"
    Then the response status is 204
    And the user "bob" has no photo
    And the photo of "alice" comes from "UPLOAD"

  Scenario Outline: An anonymous client cannot use the photo endpoints
    Given the user "alice" has an uploaded photo
    When the client calls <method> "<path>"
    Then the response status is 401

    Examples:
      | method | path                              |
      | GET    | /api/v1/users/{user:alice}/photo  |
      | DELETE | /api/v1/me/photo                  |
      | PUT    | /api/v1/me/photo                  |

  Scenario: An anonymous upload is refused
    When the client uploads "a PNG of 100x80" as photo
    Then the response status is 401
