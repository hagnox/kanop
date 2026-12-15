Feature: Photo taken from the SSO picture

  Background:
    Given the picture host "pictures.example.test" resolves to "93.184.215.14"
    And the URL "https://pictures.example.test/carol.png" serves "a PNG of 600x400"
    And the URL "https://pictures.example.test/carol-new.jpg" serves "a JPEG of 400x200"

  Scenario: A user signing in through OIDC without a photo gets the picture of the identity provider
    When an OIDC login completes for subject "sub-carol" with username "carol" and picture "https://pictures.example.test/carol.png"
    Then the login resolves to the user "carol"
    And the photo of "carol" comes from "SSO"
    And the stored photo of "carol" is 256x171 pixels
    And the picture hosts received 1 request

  Scenario: The login does not wait for the picture, even when the resolver hangs
    Given the resolver hangs on "pictures.example.test"
    When an OIDC login completes for subject "sub-carol" with username "carol" and picture "https://pictures.example.test/carol.png"
    Then the login resolves to the user "carol"
    And the login took less than 2 seconds
    And the user "carol" has no photo yet
    When the resolver answers
    Then the photo of "carol" comes from "SSO"

  Scenario: A resolver that never answers is abandoned at the deadline
    Given the resolver hangs on "pictures.example.test"
    When the picture "https://pictures.example.test/carol.png" is fetched
    Then the fetch is refused with the reason "TIMEOUT"
    And the picture hosts received 0 requests

  Scenario: A server error is tried again at the next login
    Given the URL "https://pictures.example.test/later.png" answers 503
    When an OIDC login completes for subject "sub-carol" with username "carol" and picture "https://pictures.example.test/later.png"
    Then the user "carol" has no photo
    Given the URL "https://pictures.example.test/later.png" serves "a PNG of 100x80"
    When an OIDC login completes for subject "sub-carol" with username "carol" and picture "https://pictures.example.test/later.png"
    Then the photo of "carol" comes from "SSO"
    And the picture hosts received 2 requests

  Scenario: A picture arriving while every image decoder is busy is tried again at the next login
    Given every image decoder is busy
    When an OIDC login completes for subject "sub-carol" with username "carol" and picture "https://pictures.example.test/carol.png"
    Then the login resolves to the user "carol"
    And the user "carol" has no photo
    Given the image decoders are free
    When an OIDC login completes for subject "sub-carol" with username "carol" and picture "https://pictures.example.test/carol.png"
    Then the photo of "carol" comes from "SSO"
    And the picture hosts received 2 requests

  Scenario: A missing picture is not tried again while the claim stays the same
    Given the URL "https://pictures.example.test/gone.png" answers 404
    When an OIDC login completes for subject "sub-carol" with username "carol" and picture "https://pictures.example.test/gone.png"
    Then the user "carol" has no photo
    Given the URL "https://pictures.example.test/gone.png" serves "a PNG of 100x80"
    When an OIDC login completes for subject "sub-carol" with username "carol" and picture "https://pictures.example.test/gone.png"
    Then the user "carol" has no photo
    And the picture hosts received 1 request

  Scenario: The picture is not fetched again while the claim stays the same
    When an OIDC login completes for subject "sub-carol" with username "carol" and picture "https://pictures.example.test/carol.png"
    And an OIDC login completes for subject "sub-carol" with username "carol" and picture "https://pictures.example.test/carol.png"
    Then the picture hosts received 1 request

  Scenario: A new picture claim replaces the SSO photo
    When an OIDC login completes for subject "sub-carol" with username "carol" and picture "https://pictures.example.test/carol.png"
    And an OIDC login completes for subject "sub-carol" with username "carol" and picture "https://pictures.example.test/carol-new.jpg"
    Then the photo of "carol" comes from "SSO"
    And the stored photo of "carol" has the type "image/jpeg"
    And the picture hosts received 2 requests

  Scenario: An uploaded photo always wins over the SSO picture
    Given the user "alice" exists
    And the user "alice" has the SSO identity "sub-alice" from the provider "oidc-test"
    And the user "alice" has an uploaded photo
    When an OIDC login completes for subject "sub-alice" with username "alice" and picture "https://pictures.example.test/carol.png"
    Then the login resolves to the user "alice"
    And the photo of "alice" comes from "UPLOAD"
    And the picture hosts received 0 requests

  Scenario: A removed photo does not come back while the claim stays the same
    When an OIDC login completes for subject "sub-carol" with username "carol" and picture "https://pictures.example.test/carol.png"
    Then the photo of "carol" comes from "SSO"
    When the client is logged in as "carol"
    And the client calls DELETE "/api/v1/me/photo"
    And an OIDC login completes for subject "sub-carol" with username "carol" and picture "https://pictures.example.test/carol.png"
    Then the user "carol" has no photo
    And the picture hosts received 1 request

  Scenario: A user without picture claim keeps the initials
    When an OIDC login completes for subject "sub-dave" with username "dave" and email "dave@example.org"
    Then the login resolves to the user "dave"
    And the user "dave" has no photo
    And the picture hosts received 0 requests

  Scenario: A SAML login takes the picture from the configured attribute
    When a SAML login completes for name id "carol-saml" with username "carol" and picture "https://pictures.example.test/carol.png"
    Then the login resolves to the user "carol"
    And the photo of "carol" comes from "SSO"

  Scenario: A picture that is not an accepted image is not stored and the login still succeeds
    Given the URL "https://pictures.example.test/evil.svg" serves "an SVG image"
    When an OIDC login completes for subject "sub-carol" with username "carol" and picture "https://pictures.example.test/evil.svg"
    Then the login resolves to the user "carol"
    And the user "carol" has no photo

  Scenario Outline: A picture on a private or internal address is never fetched
    When an OIDC login completes for subject "sub-carol" with username "carol" and picture "<url>"
    Then the login resolves to the user "carol"
    And the user "carol" has no photo
    And the picture hosts received 0 requests

    Examples:
      | url                                         |
      | https://127.0.0.1/a.png                     |
      | https://169.254.169.254/latest/meta-data    |
      | http://pictures.example.test/carol.png      |

  Scenario Outline: The address guard refuses what is not public https
    Given the picture host "internal.example.test" resolves to "10.0.0.7"
    And the picture host "mixed.example.test" resolves to "93.184.215.14,192.168.1.10"
    And the picture host "siit.example.test" resolves to "::ffff:0:5db8:d70e"
    When the picture "<url>" is fetched
    Then the fetch is refused with the reason "<reason>"
    And the picture hosts received 0 requests

    Examples:
      | url                                                  | reason      |
      | https://127.0.0.1/a.png                              | NOT_PUBLIC  |
      | https://10.1.2.3/a.png                               | NOT_PUBLIC  |
      | https://172.16.5.4/a.png                             | NOT_PUBLIC  |
      | https://192.168.0.1/a.png                            | NOT_PUBLIC  |
      | https://169.254.169.254/latest/meta-data             | NOT_PUBLIC  |
      | https://100.64.0.1/a.png                             | NOT_PUBLIC  |
      | https://0.0.0.0/a.png                                | NOT_PUBLIC  |
      | https://[::1]/a.png                                  | NOT_PUBLIC  |
      | https://[fd00::1]/a.png                              | NOT_PUBLIC  |
      | https://[fe80::1]/a.png                              | NOT_PUBLIC  |
      | https://[::ffff:10.0.0.1]/a.png                      | NOT_PUBLIC  |
      | https://[64:ff9b::a00:1]/a.png                       | NOT_PUBLIC  |
      | https://[64:ff9b::5db8:d70e]/a.png                   | NOT_PUBLIC  |
      | https://[64:ff9b:1::5db8:d70e]/a.png                 | NOT_PUBLIC  |
      | https://[2001:db8::1]/a.png                          | NOT_PUBLIC  |
      | https://[100::1]/a.png                               | NOT_PUBLIC  |
      | https://[::ffff:0:5db8:d70e]/a.png                   | NOT_PUBLIC  |
      | https://192.88.99.1/a.png                            | NOT_PUBLIC  |
      | https://[2002:c058:6301::1]/a.png                    | NOT_PUBLIC  |
      | https://[4000::5db8:d70e]/a.png                      | NOT_PUBLIC  |
      | https://[3fff::1]/a.png                              | NOT_PUBLIC  |
      | https://siit.example.test/a.png                      | NOT_PUBLIC  |
      | https://192.0.2.10/a.png                             | NOT_PUBLIC  |
      | https://198.51.100.7/a.png                           | NOT_PUBLIC  |
      | https://203.0.113.9/a.png                            | NOT_PUBLIC  |
      | https://pictures.example.test:8443/carol.png         | INVALID_URL |
      | https://pictures.example.test:80/carol.png           | INVALID_URL |
      | https://internal.example.test/a.png                  | NOT_PUBLIC  |
      | https://mixed.example.test/a.png                     | NOT_PUBLIC  |
      | https://unknown.example.test/a.png                   | UNRESOLVED  |
      | http://pictures.example.test/carol.png               | INVALID_URL |
      | ftp://pictures.example.test/carol.png                | INVALID_URL |
      | https://user:secret@pictures.example.test/carol.png  | INVALID_URL |
      | /relative/carol.png                                  | INVALID_URL |

  Scenario: A redirect to a private address is refused after the first request
    Given the URL "https://pictures.example.test/moved.png" redirects to "https://127.0.0.1/a.png"
    When the picture "https://pictures.example.test/moved.png" is fetched
    Then the fetch is refused with the reason "NOT_PUBLIC"
    And the picture hosts received 1 request

  Scenario: A redirect to plain http is refused
    Given the URL "https://pictures.example.test/moved.png" redirects to "http://pictures.example.test/carol.png"
    When the picture "https://pictures.example.test/moved.png" is fetched
    Then the fetch is refused with the reason "INVALID_URL"

  Scenario: A public redirect is followed
    Given the URL "https://pictures.example.test/moved.png" redirects to "/carol.png"
    When an OIDC login completes for subject "sub-carol" with username "carol" and picture "https://pictures.example.test/moved.png"
    Then the photo of "carol" comes from "SSO"
    And the picture hosts received 2 requests

  Scenario: Redirects are followed three times at most
    Given the URL "https://pictures.example.test/r1" redirects to "/r2"
    And the URL "https://pictures.example.test/r2" redirects to "/r3"
    And the URL "https://pictures.example.test/r3" redirects to "/r4"
    And the URL "https://pictures.example.test/r4" redirects to "/carol.png"
    When the picture "https://pictures.example.test/r1" is fetched
    Then the fetch is refused with the reason "TOO_MANY_REDIRECTS"
    And the picture hosts received 4 requests

  Scenario: An error answer is not stored
    When the picture "https://pictures.example.test/missing.png" is fetched
    Then the fetch is refused with the reason "STATUS"
    Given the URL "https://pictures.example.test/down.png" answers 502
    When the picture "https://pictures.example.test/down.png" is fetched
    Then the fetch is refused with the reason "SERVER_ERROR"

  Scenario: The default https port may be written out
    When the picture "https://pictures.example.test:443/carol.png" is fetched
    Then the picture hosts received 1 request

  Scenario: A picture server dripping the TLS handshake cannot hold the picture worker
    Given the picture host "drip.example.test" resolves to "93.184.215.15"
    And the URL "https://drip.example.test/carol.png" drips the TLS handshake
    When an OIDC login completes for subject "sub-carol" with username "carol" and picture "https://drip.example.test/carol.png"
    And an OIDC login completes for subject "sub-dave" with username "dave" and picture "https://pictures.example.test/carol.png"
    Then the pictures are settled within 8 seconds
    And the photo of "dave" comes from "SSO"
    And the user "carol" has no photo
