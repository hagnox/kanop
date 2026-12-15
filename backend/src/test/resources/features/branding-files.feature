@branding
Feature: Logos and favicon of the branding folder, checked and cleaned at startup

  Background:

  Scenario: A dark logo is kept at its size and listed with a versioned URL
    Given the branding folder holds "a PNG of 600x400" as "logo-dark.png"
    When Kanop starts with the branding folder
    Then the branding item "logoDark" comes from "logo-dark.png"
    And the branding asset "logo-dark" has the type "image/png"
    And the branding asset "logo-dark" is 600x400 pixels
    When the client calls GET "/api/v1/branding"
    Then the response field "$.logoDark" is the URL of the branding asset "logo-dark"
    And the response field "$.logoLight" is null

  Scenario Outline: Each kind accepts the image types of the design
    Given the branding folder holds "<file>" as "<name>"
    When Kanop starts with the branding folder
    Then the branding item "<item>" comes from "<name>"
    And the branding asset "<kind>" has the type "<type>"

    Examples:
      | item      | kind       | name           | file             | type          |
      | logoDark  | logo-dark  | logo-dark.png  | a PNG of 100x80  | image/png     |
      | logoLight | logo-light | logo-light.png | a PNG of 2048x16 | image/png     |
      | logoDark  | logo-dark  | logo-dark.svg  | a clean SVG      | image/svg+xml |
      | logoLight | logo-light | logo-light.svg | a clean SVG      | image/svg+xml |
      | favicon   | favicon    | favicon.png    | a PNG of 100x80  | image/png     |

  Scenario Outline: A type the kind does not take is refused, whatever the file is named
    Given the branding folder holds "<file>" as "<name>"
    When Kanop starts with the branding folder
    Then the branding item "<item>" is the default because "<error>"
    And no branding asset "<kind>" is read

    Examples:
      | item      | kind       | name           | file                 | error                  |
      | logoDark  | logo-dark  | logo-dark.png  | a JPEG of 400x200    | Use a PNG or SVG image |
      | logoLight | logo-light | logo-light.png | a WebP with metadata | Use a PNG or SVG image |
      | logoDark  | logo-dark  | logo-dark.png  | a GIF image          | Use a PNG or SVG image |
      | logoDark  | logo-dark  | logo-dark.svg  | an HTML page         | Use a PNG or SVG image |
      | favicon   | favicon    | favicon.png    | a clean SVG          | Use a PNG image        |
      | favicon   | favicon    | favicon.png    | a WebP with metadata | Use a PNG image        |
      | favicon   | favicon    | favicon.png    | a JPEG of 400x200    | Use a PNG image        |

  Scenario Outline: A damaged, empty, too large or too big image is refused
    Given the branding folder holds "<file>" as "logo-dark.png"
    When Kanop starts with the branding folder
    Then the branding item "logoDark" is the default because "<error>"
    And no branding asset "logo-dark" is read

    Examples:
      | file                   | error                                         |
      | a damaged PNG          | The image is damaged                          |
      | an empty file          | The file is empty                             |
      | a PNG of 2049x16       | The image must not exceed 2048 x 2048 pixels  |
      | a PNG just over 512 KB | The file must not exceed 512 KB               |

  Scenario Outline: A PNG is scaled down to the size its use needs
    Given the branding folder holds "<file>" as "<name>"
    When Kanop starts with the branding folder
    Then the branding item "<item>" comes from "<name>"
    And the branding asset "<kind>" is <size> pixels

    Examples:
      | item      | kind       | name           | file               | size      |
      | logoDark  | logo-dark  | logo-dark.png  | a PNG of 2048x2048 | 1024x1024 |
      | logoLight | logo-light | logo-light.png | a PNG of 2048x16   | 1024x8    |
      | favicon   | favicon    | favicon.png    | a PNG of 2048x2048 | 256x256   |
      | favicon   | favicon    | favicon.png    | a PNG of 100x80    | 100x80    |

  Scenario Outline: An image that grows past 512 KB once cleaned is refused
    Given the branding folder holds "<file>" as "<name>"
    When Kanop starts with the branding folder
    Then the branding item "logoDark" is the default because "The cleaned image must not exceed 512 KB"
    And no branding asset "logo-dark" is read

    Examples:
      | name          | file                                             |
      | logo-dark.png | a noisy black and white PNG of 1500x1500         |
      | logo-dark.svg | an SVG whose text grows past 512 KB once rebuilt |

  Scenario: The metadata of a PNG is not kept
    Given the branding folder holds "a PNG with a text comment" as "logo-dark.png"
    When Kanop starts with the branding folder
    Then the branding asset "logo-dark" holds no metadata

  Scenario: A PNG named as an SVG and carrying markup in a text chunk is re-encoded without it
    Given the branding folder holds "a PNG holding a script" as "logo-dark.svg"
    When Kanop starts with the branding folder
    Then the branding asset "logo-dark" has the type "image/png"
    And the branding asset "logo-dark" does not contain "script"
    And the branding asset "logo-dark" does not contain "onload"

  Scenario: An SVG named as a PNG is read and served as an SVG
    Given the branding folder holds "a clean SVG" as "logo-light.png"
    When Kanop starts with the branding folder
    Then the branding asset "logo-light" has the type "image/svg+xml"
    When the client calls GET "/api/v1/branding/assets/logo-light"
    Then the response header "Content-Type" is "image/svg+xml"

  Scenario: A clean SVG keeps its drawing, local references and styles
    Given the branding folder holds "a clean SVG" as "logo-dark.svg"
    When Kanop starts with the branding folder
    Then the branding asset "logo-dark" is well-formed SVG
    And the branding asset "logo-dark" contains "<linearGradient id=\"brand\">"
    And the branding asset "logo-dark" contains "fill=\"url('#brand')\""
    And the branding asset "logo-dark" contains "href=\"#mark\""
    And the branding asset "logo-dark" contains ".word { fill: url(#brand); font-family: sans-serif; }"
    And the branding asset "logo-dark" contains "Acme &amp; Co"
    And the branding asset "logo-dark" contains "style=\"font-weight: bold\""
    And the branding asset "logo-dark" contains "viewBox=\"0 0 120 40\""

  Scenario Outline: A hostile SVG is rebuilt without what could run or load anything
    Given the branding folder holds "<file>" as "logo-dark.svg"
    When Kanop starts with the branding folder
    Then the branding asset "logo-dark" is well-formed SVG
    And the branding asset "logo-dark" does not contain '<absent>'
    And the branding asset "logo-dark" contains '<kept>'

    Examples:
      | file                                 | absent          | kept                       |
      | an SVG with scripts                  | script          | <rect                      |
      | an SVG with scripts                  | alert           | <rect                      |
      | an SVG with event handlers           | alert           | <rect                      |
      | an SVG with event handlers           | onload          | <rect                      |
      | an SVG with event handlers           | onclick         | <rect                      |
      | an SVG with event handlers           | ONFOCUS         | <rect                      |
      | an SVG with event handlers           | animate         | <rect                      |
      | an SVG with event handlers           | <set            | <rect                      |
      | an SVG with external links           | evil.example    | <use href="#local" x="2">  |
      | an SVG with external links           | sprite.svg      | id="local"                 |
      | an SVG with external links           | <image          | id="local"                 |
      | an SVG with external links           | <a              | id="local"                 |
      | an SVG with external links           | feImage         | <filter id="f">            |
      | an SVG with javascript links         | javascript      | <svg                       |
      | an SVG with a foreign object         | foreignObject   | <rect                      |
      | an SVG with a foreign object         | iframe          | <rect                      |
      | an SVG with a foreign object         | alert           | <rect                      |
      | an SVG with external styles          | evil.example    | style="fill: url(#ok)"     |
      | an SVG with external styles          | @import         | style="fill: url(#ok)"     |
      | an SVG with external styles          | \\72            | style="fill: url(#ok)"     |
      | an SVG with external styles          | image-set       | style="fill: url(#ok)"     |
      | an SVG with data URLs                | data:           | <rect                      |
      | an SVG with data URLs                | DATA:           | <rect                      |
      | an SVG with data URLs                | base64          | <rect                      |
      | an SVG with a style sheet instruction | xml-stylesheet | <rect                      |
      | an SVG with a style sheet instruction | a comment      | <rect                      |

  Scenario Outline: An SVG that cannot be parsed safely is refused
    Given the branding folder holds "<file>" as "logo-dark.svg"
    When Kanop starts with the branding folder
    Then the branding item "logoDark" is the default because "The SVG cannot be read or sanitised"
    And no branding asset "logo-dark" is read

    Examples:
      | file                                |
      | an SVG with a DOCTYPE entity        |
      | an SVG with an entity expansion bomb |
      | an SVG with an external DTD         |
      | an SVG that is not well-formed      |
      | an SVG followed by other data       |
      | an XHTML page holding an SVG        |
      | an SVG nested too deep              |

  Scenario Outline: An SVG too costly to draw is refused
    Given the branding folder holds "<file>" as "logo-light.svg"
    When Kanop starts with the branding folder
    Then the branding item "logoLight" is the default because "<error>"
    And no branding asset "logo-light" is read
    And the branding log contains "Branding logoLight from logo-light.svg refused, the Kanop default applies: <error>"

    Examples:
      | file                            | error                                                                    |
      | an SVG with a 12-level use chain | A use element must not point at another use or at an element holding one |
      | an SVG with a huge numOctaves   | The SVG attribute numOctaves must not exceed 10                          |
      | an XML 1.1 SVG                  | The SVG must be XML 1.0                                                  |

  Scenario: An SVG with modest filters and plain use copies is kept as drawn
    Given the branding folder holds "an SVG with modest filters and uses" as "logo-dark.svg"
    When Kanop starts with the branding folder
    Then the branding item "logoDark" comes from "logo-dark.svg"
    And the branding asset "logo-dark" is well-formed SVG
    And the branding asset "logo-dark" contains 'numOctaves="4"'
    And the branding asset "logo-dark" contains 'stdDeviation="2 3"'
    And the branding asset "logo-dark" contains 'order="3"'
    And the branding asset "logo-dark" contains '<use href="#dot" x="8">'

  Scenario: An SVG served from the folder cannot run anything
    Given the branding folder holds "an SVG with scripts" as "logo-dark.svg"
    When Kanop starts with the branding folder
    And the client calls GET "/api/v1/branding/assets/logo-dark"
    Then the response status is 200
    And the response header "Content-Type" is "image/svg+xml"
    And the response header "X-Content-Type-Options" is "nosniff"
    And the response header "Content-Security-Policy" is "default-src 'none'; style-src 'unsafe-inline'; sandbox"
    And the response body is the branding asset "logo-dark"
    And the response body does not contain "script"

  Scenario: Every image decoder busy at startup leaves the Kanop logo, reported as such
    Given every image decoder is busy
    And the branding folder holds "a PNG of 100x80" as "logo-dark.png"
    When Kanop starts with the branding folder
    Then the branding item "logoDark" is the default because "Too many images are being processed"
