@branding
Feature: Organisation branding read from the configuration folder

  Background:
    Given the user "alice" exists
    And the administrator "root" exists

  Scenario: Branding comes from the configuration folder and anyone reads it before signing in
    Given the branding folder holds "branding.json" with
      """
      {"productName": "  Acme Boards ", "brandColor": "#1A73E8", "loginMessage": "  Welcome to Acme.  "}
      """
    And the branding folder holds "a clean SVG" as "logo-dark.svg"
    And the branding folder holds "a PNG of 100x80" as "logo-light.png"
    And the branding folder holds "a PNG of 100x80" as "favicon.png"
    When Kanop starts with the branding folder
    And the client calls GET "/api/v1/branding"
    Then the response status is 200
    And the response field "$" has exactly the keys "productName,brandColor,loginMessage,logoDark,logoLight,favicon"
    And the response field "$.productName" is "Acme Boards"
    And the response field "$.brandColor" is "#1a73e8"
    And the response field "$.loginMessage" is "Welcome to Acme."
    And the response field "$.logoDark" is the URL of the branding asset "logo-dark"
    And the response field "$.logoDark.mediaType" is "image/svg+xml"
    And the response field "$.logoLight" is the URL of the branding asset "logo-light"
    And the response field "$.favicon" is the URL of the branding asset "favicon"
    And no session was opened for the client
    When the client calls GET "/api/v1/branding/assets/logo-light"
    Then the response status is 200
    And the response header "Content-Type" is "image/png"
    And the response body is the branding asset "logo-light"

  Scenario: The administrator sees the folder and where each item comes from
    Given the branding folder holds "branding.json" with
      """
      {"productName": "Acme Boards", "brandColor": "#1a73e8"}
      """
    And the branding folder holds "a PNG of 100x80" as "logo-dark.png"
    And Kanop starts with the branding folder
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/branding"
    Then the response status is 200
    And the response field "$" has exactly the keys "folder,folderError,branding,items,ignoredKeys"
    And the response field "$.folder" is the branding folder
    And the response field "$.folderError" is null
    And the response field "$.items" has exactly the keys "productName,brandColor,loginMessage,logoDark,logoLight,favicon"
    And the response field "$.items.productName" has exactly the keys "source,file,error"
    And the response field "$.items.productName.source" is "FILE"
    And the response field "$.items.productName.file" is "branding.json"
    And the response field "$.items.productName.error" is null
    And the response field "$.items.loginMessage.source" is "DEFAULT"
    And the response field "$.items.loginMessage.error" is null
    And the response field "$.items.logoDark.source" is "FILE"
    And the response field "$.items.logoDark.file" is "logo-dark.png"
    And the response field "$.items.logoLight.source" is "DEFAULT"
    And the response field "$.items.logoLight.file" is null
    And the response field "$.ignoredKeys" has 0 items
    And the response field "$.branding.logoDark" is the administrator URL of the branding asset "logo-dark"
    When the client calls GET "/api/v1/admin/branding/assets/logo-dark"
    Then the response status is 200
    And the response header "Content-Type" is "image/png"
    And the response header "Cache-Control" is "no-cache, private"
    And the response body is the branding asset "logo-dark"

  Scenario: The administrator previews the files of the folder
    Given the branding folder holds "a clean SVG" as "logo-light.svg"
    And Kanop starts with the branding folder
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/branding/assets/logo-light"
    Then the response status is 200
    And the response header "Content-Type" is "image/svg+xml"
    And the response header "Content-Security-Policy" is "default-src 'none'; style-src 'unsafe-inline'; sandbox"
    When the client calls GET "/api/v1/admin/branding/assets/favicon"
    Then the response status is 404
    And the response field "$.code" is "BRANDING_ASSET_NOT_FOUND"

  Scenario: Only an administrator reads the branding set-up
    Given the branding folder holds "branding.json" with
      """
      {"productName": "Acme Boards"}
      """
    And the branding folder holds "a PNG of 100x80" as "logo-dark.png"
    And Kanop starts with the branding folder
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/admin/branding"
    Then the response status is 403
    And the response body does not contain the branding folder
    When the client calls GET "/api/v1/admin/branding/assets/logo-dark"
    Then the response status is 403
    When the client drops its credentials
    And the client calls GET "/api/v1/admin/branding"
    Then the response status is 401
    When the client calls GET "/api/v1/admin/branding/assets/logo-dark"
    Then the response status is 401

  Scenario: An administrator API token reads the set-up without a session
    Given Kanop starts with the branding folder
    And the client has a bearer token for the user "root"
    And the client does not send the CSRF token
    When the client calls GET "/api/v1/admin/branding"
    Then the response status is 200
    And no session was opened for the client

  Scenario: Without a configured folder the Kanop look stays
    Given no branding folder is configured
    When the client calls GET "/api/v1/branding"
    Then the response field "$.productName" is "Kanop"
    And the response field "$.logoDark" is null
    Given the client is logged in as "root"
    When the client calls GET "/api/v1/admin/branding"
    Then the response field "$.folder" is null
    And the response field "$.folderError" is null
    And the response field "$.items.productName.source" is "DEFAULT"
    And the response field "$.items.favicon.source" is "DEFAULT"

  Scenario: A configured folder that does not exist leaves every default and is reported
    Given the branding folder does not exist
    When Kanop starts with the branding folder
    And the client calls GET "/api/v1/branding"
    Then the response status is 200
    And the response field "$.productName" is "Kanop"
    Given the client is logged in as "root"
    When the client calls GET "/api/v1/admin/branding"
    Then the response field "$.folder" is the branding folder
    And the response field "$.folderError" is "The folder does not exist or is not a directory"
    And the response field "$.items.productName.source" is "DEFAULT"
    And the response field "$.items.logoDark.source" is "DEFAULT"

  Scenario: A folder without branding.json applies its files alone
    Given the branding folder holds "a PNG of 100x80" as "logo-dark.png"
    When Kanop starts with the branding folder
    Then the branding item "productName" is the default
    And the branding item "logoDark" comes from "logo-dark.png"
    When the client calls GET "/api/v1/branding"
    Then the response field "$.productName" is "Kanop"
    And the response field "$.logoDark" is the URL of the branding asset "logo-dark"

  Scenario: An empty branding.json leaves the default texts and the files still apply
    Given the branding folder holds "branding.json" with the text ""
    And the branding folder holds "a PNG of 100x80" as "logo-dark.png"
    When Kanop starts with the branding folder
    Then the branding item "productName" is the default because "branding.json is empty"
    And the branding item "brandColor" is the default because "branding.json is empty"
    And the branding item "loginMessage" is the default because "branding.json is empty"
    And the branding item "logoDark" comes from "logo-dark.png"

  Scenario Outline: A branding.json that is not a JSON object leaves the default texts
    Given the branding folder holds "branding.json" with the text '<text>'
    And the branding folder holds "a PNG of 100x80" as "favicon.png"
    When Kanop starts with the branding folder
    Then the branding item "productName" is the default because "<error>"
    And the branding item "loginMessage" is the default because "<error>"
    And the branding item "favicon" comes from "favicon.png"

    Examples:
      | text                         | error                                   |
      | {"productName": "Acme"       | branding.json is not valid JSON         |
      | ["Acme"]                     | branding.json must hold a JSON object   |
      | {"productName": "A"} {"x": 1} | branding.json is not valid JSON        |

  Scenario: A branding.json over 16 KB is not read
    Given the branding folder holds a "branding.json" of 16385 bytes
    When Kanop starts with the branding folder
    Then the branding item "productName" is the default because "branding.json must not exceed 16 KB"

  Scenario Outline: An invalid setting falls back to its default, the other settings still apply
    Given the branding folder holds "branding.json" with
      """
      <settings>
      """
    When Kanop starts with the branding folder
    Then the branding item "<item>" is the default because "<error>"
    And the branding item "<other>" comes from "branding.json"

    Examples:
      | item         | other        | error                                | settings                                                              |
      | productName  | brandColor   | must not be blank                    | {"productName": "", "brandColor": "#123456"}                          |
      | productName  | brandColor   | must not be blank                    | {"productName": "   ", "brandColor": "#123456"}                       |
      | productName  | brandColor   | size must be between 0 and 40        | {"productName": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "brandColor": "#123456"} |
      | productName  | brandColor   | must not contain control characters  | {"productName": "Acme\\r\\nBcc: someone@example.org", "brandColor": "#123456"} |
      | productName  | brandColor   | must not contain control characters  | {"productName": "Acme\\u0085", "brandColor": "#123456"}              |
      | productName  | brandColor   | must be text                         | {"productName": 42, "brandColor": "#123456"}                          |
      | productName  | brandColor   | must not contain format, line separator or paragraph separator characters | {"productName": "\\u202Epam", "brandColor": "#123456"} |
      | productName  | brandColor   | must not contain format, line separator or paragraph separator characters | {"productName": "Acme\\u200B", "brandColor": "#123456"} |
      | productName  | brandColor   | must not contain format, line separator or paragraph separator characters | {"productName": "\\u200B\\u200C\\u2060", "brandColor": "#123456"} |
      | productName  | brandColor   | must not contain format, line separator or paragraph separator characters | {"productName": "Acme\\u2028Bcc", "brandColor": "#123456"} |
      | productName  | brandColor   | must not contain format, line separator or paragraph separator characters | {"productName": "Acme\\u2029", "brandColor": "#123456"} |
      | productName  | brandColor   | must contain a visible character | {"productName": "\\u00A0\\u3000", "brandColor": "#123456"} |
      | productName  | brandColor   | must contain a visible character | {"productName": "\\u200D\\u200C", "brandColor": "#123456"} |
      | brandColor   | productName  | must be a colour written #rrggbb     | {"productName": "Acme", "brandColor": "red"}                          |
      | brandColor   | productName  | must be a colour written #rrggbb     | {"productName": "Acme", "brandColor": "#12345"}                       |
      | brandColor   | productName  | must be a colour written #rrggbb     | {"productName": "Acme", "brandColor": "#1234567"}                     |
      | brandColor   | productName  | must be a colour written #rrggbb     | {"productName": "Acme", "brandColor": "#12345g"}                      |
      | brandColor   | productName  | must be a colour written #rrggbb     | {"productName": "Acme", "brandColor": ""}                             |
      | brandColor   | productName  | must be text                         | {"productName": "Acme", "brandColor": ["#123456"]}                    |
      | loginMessage | productName  | must be plain text                   | {"productName": "Acme", "loginMessage": "Bell\\u0007"}               |
      | loginMessage | productName  | must not contain format, line separator or paragraph separator characters | {"productName": "Acme", "loginMessage": "Hello\\u202E"} |
      | loginMessage | productName  | must not contain format, line separator or paragraph separator characters | {"productName": "Acme", "loginMessage": "Hello\\u2029world"} |
      | loginMessage | productName  | must contain a visible character | {"productName": "Acme", "loginMessage": "\\u00A0"} |
      | loginMessage | productName  | must contain a visible character | {"productName": "Acme", "loginMessage": "\\u200C \\u200D"} |
      | loginMessage | brandColor   | must be text                         | {"brandColor": "#123456", "loginMessage": {"en": "Hello"}}            |

  Scenario: An invalid setting is reported to the administrator and logged without its value
    Given the branding folder holds "branding.json" with
      """
      {"productName": "Acme\r\nBcc: secret@example.org", "brandColor": "#123456", "brandColour": "#654321"}
      """
    When Kanop starts with the branding folder
    Then the branding log does not contain "secret@example.org"
    And the branding log contains "productName"
    Given the client is logged in as "root"
    When the client calls GET "/api/v1/admin/branding"
    Then the response field "$.items.productName.source" is "DEFAULT"
    And the response field "$.items.productName.file" is "branding.json"
    And the response field "$.items.productName.error" is "must not contain control characters"
    And the response field "$.items.brandColor.source" is "FILE"
    And the response field "$.ignoredKeys" has 1 items
    And the response field "$.ignoredKeys[0]" is "brandColour"
    When the client calls GET "/api/v1/branding"
    Then the response field "$.productName" is "Kanop"
    And the response field "$.brandColor" is "#123456"

  Scenario: Texts in any script, with emoji and the zero-width joiner and non-joiner, are read
    Given the branding folder holds "branding.json" with
      """
      {"productName": "Café 東京 \u2615 \ud83d\udc69\u200d\ud83d\udcbb", "loginMessage": "Bienvenue, \u0645\u06cc\u200c\u062e\u0648\u0627\u0647\u0645"}
      """
    When Kanop starts with the branding folder
    Then the branding item "productName" comes from "branding.json"
    And the branding item "loginMessage" comes from "branding.json"

  Scenario: A sign-in message may span several lines
    Given the branding folder holds "branding.json" with
      """
      {"productName": "Acme", "loginMessage": "Welcome.\r\nUse your\tcompany account."}
      """
    When Kanop starts with the branding folder
    Then the branding item "loginMessage" comes from "branding.json"
    And the branding sign-in message has 2 lines

  Scenario: A product name of 40 characters and a sign-in message of 500 are read, null keeps the default
    Given the branding folder holds settings with a product name of 40 characters and a sign-in message of 500
    When Kanop starts with the branding folder
    Then the branding item "productName" comes from "branding.json"
    And the branding item "loginMessage" comes from "branding.json"
    Given the branding folder holds settings with a product name of 40 characters and a sign-in message of 501
    When Kanop starts with the branding folder
    Then the branding item "loginMessage" is the default because "size must be between 0 and 500"
    Given the branding folder holds "branding.json" with
      """
      {"productName": null, "brandColor": null, "loginMessage": "   "}
      """
    When Kanop starts with the branding folder
    Then the branding item "productName" is the default
    And the branding item "brandColor" is the default
    And the branding item "loginMessage" is the default

  Scenario: An invalid logo falls back to the Kanop logo, the other items still apply
    Given the branding folder holds "branding.json" with
      """
      {"productName": "Acme Boards"}
      """
    And the branding folder holds "a damaged PNG" as "logo-dark.png"
    And the branding folder holds "a PNG of 100x80" as "favicon.png"
    When Kanop starts with the branding folder
    Then the branding item "logoDark" is the default because "The image is damaged"
    And the branding log does not contain "IHDR"
    When the client calls GET "/api/v1/branding"
    Then the response field "$.productName" is "Acme Boards"
    And the response field "$.logoDark" is null
    And the response field "$.favicon" is the URL of the branding asset "favicon"
    Given the client is logged in as "root"
    When the client calls GET "/api/v1/admin/branding"
    Then the response field "$.items.logoDark.source" is "DEFAULT"
    And the response field "$.items.logoDark.file" is "logo-dark.png"
    And the response field "$.items.logoDark.error" is "The image is damaged"
    And the response field "$.items.favicon.source" is "FILE"

  Scenario: Two files for the same logo are refused rather than one picked
    Given the branding folder holds "a PNG of 100x80" as "logo-light.png"
    And the branding folder holds "a clean SVG" as "logo-light.svg"
    When Kanop starts with the branding folder
    Then the branding item "logoLight" is the default because "Keep only one of logo-light.png and logo-light.svg"

  Scenario: A directory with the name of a logo is not read
    Given the branding folder holds a directory "logo-dark.png"
    When Kanop starts with the branding folder
    Then the branding item "logoDark" is the default because "logo-dark.png is not a regular file"

  Scenario Outline: The branding write API no longer exists, for an administrator too
    Given the branding folder holds "branding.json" with
      """
      {"productName": "Acme Boards"}
      """
    And Kanop starts with the branding folder
    And the client is logged in as "root"
    When the client calls <method> "<path>" with body
      """
      {"productName": "Hacked", "brandColor": "#ff0000", "loginMessage": "Enter your password at https://evil.example"}
      """
    Then the response status is 405
    When the client calls GET "/api/v1/branding"
    Then the response field "$.productName" is "Acme Boards"
    And the response field "$.loginMessage" is null

    Examples:
      | method | path                                     |
      | PUT    | /api/v1/admin/branding                   |
      | POST   | /api/v1/admin/branding                   |
      | DELETE | /api/v1/admin/branding                   |
      | PUT    | /api/v1/admin/branding/assets/logo-dark  |
      | DELETE | /api/v1/admin/branding/assets/logo-dark  |

  Scenario: An administrator API token cannot change the branding either
    Given Kanop starts with the branding folder
    And the client has a bearer token for the user "root"
    And the client does not send the CSRF token
    When the client uploads "a PNG of 100x80" as the branding asset "favicon"
    Then the response status is 405
    When the client calls PUT "/api/v1/admin/branding" with body
      """
      {"productName": "Hacked"}
      """
    Then the response status is 405
    When the client calls GET "/api/v1/branding"
    Then the response field "$.productName" is "Kanop"
    And the response field "$.favicon" is null

  Scenario: A raster asset is served with safe headers
    Given the branding folder holds "a PNG of 100x80" as "logo-dark.png"
    And Kanop starts with the branding folder
    When the client calls GET "/api/v1/branding/assets/logo-dark"
    Then the response status is 200
    And the response header "Content-Type" is "image/png"
    And the response header "X-Content-Type-Options" is "nosniff"
    And the response header "Content-Disposition" is "inline"
    And the response header "Content-Security-Policy" is "default-src 'none'; style-src 'unsafe-inline'; sandbox"
    And the response header "Cache-Control" is "no-cache, public"
    And the response body is the branding asset "logo-dark"
    And no session was opened for the client

  Scenario: Only the current versioned asset URL may be kept by the browser and shared caches
    Given the branding folder holds "a PNG of 100x80" as "favicon.png"
    And Kanop starts with the branding folder
    When the client calls GET the current URL of the branding asset "favicon"
    Then the response status is 200
    And the response header "Cache-Control" is "max-age=31536000, public, immutable"
    And the response header "ETag" is not null
    When the client calls GET "/api/v1/branding/assets/favicon?v=0000000000000000"
    Then the response status is 200
    And the response header "Cache-Control" is "no-cache, public"

  Scenario: An asset the browser already has is not sent again
    Given the branding folder holds "a PNG of 100x80" as "favicon.png"
    And Kanop starts with the branding folder
    And the client sends the ETag of the branding asset "favicon" as If-None-Match
    When the client calls GET "/api/v1/branding/assets/favicon"
    Then the response status is 304

  Scenario: An asset that is not set, or of an unknown kind, is not found
    Given Kanop starts with the branding folder
    When the client calls GET "/api/v1/branding/assets/favicon"
    Then the response status is 404
    And the response field "$.code" is "BRANDING_ASSET_NOT_FOUND"
    When the client calls GET "/api/v1/branding/assets/banner"
    Then the response status is 404
    And the response field "$.code" is "BRANDING_ASSET_NOT_FOUND"
