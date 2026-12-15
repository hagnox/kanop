Feature: Scripting custom endpoints

  Background:
    Given the user "alice" exists
    And the user "hookbot" exists
    And the user "tm" exists
    And the user "out" exists
    And the scripting configuration is reloaded
    And the project "EXT" exists with owner "alice"
    And "hookbot" is TEAM_MEMBER of project "EXT"
    And "tm" is TEAM_MEMBER of project "EXT"
    And the story "Login" exists in project "EXT" created by "alice"

  Scenario: Invalid endpoint files are rejected, valid ones are loaded
    Then the scripting file "endpoints/project-summary.json" is OK
    And the scripting file "endpoints/crm-webhook.json" is OK
    And the scripting file "endpoints/invalid-no-auth.json" is rejected with a message containing "missing auth"
    And the scripting file "endpoints/invalid-caller-hmac.json" is rejected with a message containing "runAs caller needs auth.type kanop"
    And the scripting file "endpoints/invalid-roles-without-project.json" is rejected with a message containing "needs a {projectKey} path variable"
    And the scripting file "endpoints/invalid-missing-secret.json" is rejected with a message containing "KANOP_ENDPOINT_SECRET_NOT_DEFINED_ANYWHERE is not set"
    And the scripting file "endpoints/invalid-shared-secret.json" is rejected with a message containing "secret WEBHOOK_SECRET is already used by another hmac endpoint"

  Scenario: An hmac endpoint without a timestamp header is rejected
    Then the scripting file "endpoints/signed-import.json" is OK
    And the scripting file "endpoints/invalid-hmac-no-timestamp.json" is rejected with a message containing "missing auth.timestampHeader"

  Scenario Outline: A kanop endpoint checks the caller's roles in the project of the path
    Given the client is logged in as "<user>"
    When the client calls GET "/api/v1/ext/projects/EXT/summary"
    Then the response status is <status>

    Examples:
      | user  | status |
      | alice | 200    |
      | tm    | 403    |
      | out   | 404    |

  Scenario: A kanop endpoint runs as the caller and filters response headers
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/ext/projects/EXT/summary"
    Then the response status is 200
    And the response field "$.name" is "Project EXT"
    And the response field "$.caller" is "alice"
    And the response header "Cache-Control" is "no-store"
    And the response has no header "Set-Cookie"
    And the endpoint "project-summary" has a run with the status SUCCESS called by the user "alice"

  Scenario: A kanop endpoint refuses anonymous callers
    When the client calls GET "/api/v1/ext/projects/EXT/summary"
    Then the response status is 401

  Scenario: A kanop endpoint accepts a bearer token
    Given the client has a bearer token for the user "alice"
    When the client calls GET "/api/v1/ext/projects/EXT/summary"
    Then the response status is 200

  Scenario: An unknown project key and an invisible one give the same answer
    Given a private project "HIDDEN" owned by "out"
    And the client is logged in as "alice"
    When the client calls GET "/api/v1/ext/projects/HIDDEN/summary"
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"
    When the client calls GET "/api/v1/ext/projects/NOPE/summary"
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"

  Scenario: A script runs as the caller or as its runAs user
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/ext/projects/EXT/stories/{story:Login}/comments" with body
      """
      {"text": "Written by the caller"}
      """
    Then the response status is 201
    And the response field "$.author" is "tm"
    And the response header "Location" is not null
    And the comment "Written by the caller" was written by "tm"
    When the client calls POST "/api/v1/ext/projects/EXT/bot/stories/{story:Login}/comments" with body
      """
      {"text": "Written by the bot"}
      """
    Then the response status is 201
    And the comment "Written by the bot" was written by "hookbot"
    And the endpoint "comment-as-bot" has a run with the status SUCCESS called by the user "tm"

  Scenario: An administrator cannot call an endpoint that runs as the caller
    Given the administrator "root" exists
    And the client is logged in as "root"
    When the client calls POST "/api/v1/ext/projects/EXT/stories/{story:Login}/comments" with body
      """
      {"text": "Written with administrator rights"}
      """
    Then the response status is 403
    And the response field "$.code" is "FORBIDDEN"
    And the comment "Written with administrator rights" does not exist
    And the endpoint "comment-as-caller" has no run
    When the client calls POST "/api/v1/ext/projects/EXT/bot/stories/{story:Login}/comments" with body
      """
      {"text": "Written by the bot for an administrator"}
      """
    Then the response status is 201
    And the comment "Written by the bot for an administrator" was written by "hookbot"

  Scenario: A GET run cannot write
    Given the client is logged in as "tm"
    When the client calls GET "/api/v1/ext/projects/EXT/stories/{story:Login}/note?text=Written-by-a-GET"
    Then the response status is 500
    And the response field "$.code" is "SCRIPT_ERROR"
    And the comment "Written-by-a-GET" does not exist
    When the client calls POST "/api/v1/ext/projects/EXT/stories/{story:Login}/note?text=Written-by-a-POST"
    Then the response status is 200
    And the comment "Written-by-a-POST" was written by "tm"

  Scenario: A session call without the CSRF token is refused
    Given the client is logged in as "tm"
    And the client does not send the CSRF token
    When the client calls POST "/api/v1/ext/projects/EXT/stories/{story:Login}/comments" with body
      """
      {"text": "No CSRF"}
      """
    Then the response status is 403
    And the comment "No CSRF" does not exist

  Scenario: The JSON schema is checked before the script
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/ext/projects/EXT/stories/{story:Login}/comments" with body
      """
      {"text": "", "extra": true}
      """
    Then the response status is 400
    And the response field "$.code" is "VALIDATION_ERROR"
    And the response field "$.fields['body.text']" is "must have at least 1 characters"
    And the response field "$.fields['body.extra']" is "is not allowed"
    And the endpoint "comment-as-caller" has no run

  Scenario: A body that is not JSON is refused
    Given the client is logged in as "tm"
    When the client calls POST "/api/v1/ext/projects/EXT/stories/{story:Login}/comments" with body
      """
      not json
      """
    Then the response status is 400
    And the response field "$.code" is "INVALID_REQUEST"

  Scenario: A signed webhook is accepted without session or CSRF
    Given the client does not send the CSRF token
    When the client posts to "/api/v1/ext/hooks/crm" the body "{\"event\": \"deal.won\"}" signed with "test-only-webhook-secret"
    Then the response status is 202
    And the response field "$.received" is "deal.won"
    And the response field "$.caller" is null
    And the endpoint "crm-webhook" has a run with the status SUCCESS called by "signature"

  Scenario Outline: A webhook with <case> is refused
    Given the client does not send the CSRF token
    When the client posts to "/api/v1/ext/hooks/crm" the body "{\"event\": \"deal.won\"}" signed with "<secret>" <age> seconds ago
    Then the response status is 401
    And the response field "$.code" is "UNAUTHENTICATED"
    And the endpoint "crm-webhook" has no run

    Examples:
      | case                | secret                   | age  |
      | a bad signature     | not-the-webhook-secret   | 0    |
      | a stale timestamp   | test-only-webhook-secret | 600  |
      | a future timestamp  | test-only-webhook-secret | -600 |

  Scenario: A webhook without signature is refused
    Given the client does not send the CSRF token
    When the client posts to "/api/v1/ext/hooks/crm" the body "{\"event\": \"deal.won\"}" without signature
    Then the response status is 401

  Scenario: A replayed webhook is refused
    Given the client does not send the CSRF token
    When the client posts to "/api/v1/ext/hooks/crm" the body "{\"event\": \"deal.won\"}" signed with "test-only-webhook-secret"
    Then the response status is 202
    When the client posts again the same signed request
    Then the response status is 401

  Scenario: A signature is valid only for its method, path and query string
    Given the client does not send the CSRF token
    When the client signs POST "/api/v1/ext/signed/EXT/import?mode=full" with the body "{}" using "test-only-signed-import-secret"
    And the client sends the signed request to POST "/api/v1/ext/signed/OTHER/import?mode=full"
    Then the response status is 401
    When the client sends the signed request to POST "/api/v1/ext/signed/EXT/import?mode=dry"
    Then the response status is 401
    When the client sends the signed request to POST "/api/v1/ext/signed/EXT/import"
    Then the response status is 401
    When the client sends the signed request to GET "/api/v1/ext/signed/EXT/import?mode=full"
    Then the response status is 401
    And the endpoint "signed-import" has no run
    When the client sends the signed request to POST "/api/v1/ext/signed/EXT/import?mode=full"
    Then the response status is 200
    And the response field "$.project" is "EXT"
    And the response field "$.query.mode" is "full"

  Scenario: A signed GET is accepted once
    Given the client does not send the CSRF token
    When the client signs GET "/api/v1/ext/signed/EXT/import?mode=full" with the body "" using "test-only-signed-import-secret"
    And the client sends the signed request to GET "/api/v1/ext/signed/EXT/import?mode=full"
    Then the response status is 200
    And the response field "$.method" is "GET"
    When the client sends the signed request to GET "/api/v1/ext/signed/EXT/import?mode=full"
    Then the response status is 401

  Scenario: A signed webhook still refuses a session user without a signature
    Given the client is logged in as "alice"
    When the client posts to "/api/v1/ext/hooks/crm" the body "{\"event\": \"deal.won\"}" without signature
    Then the response status is 401

  Scenario: An oversized body is refused before the signature check
    Given the client does not send the CSRF token
    When the client posts to "/api/v1/ext/hooks/crm" a signed body of 300 bytes
    Then the response status is 413
    And the response field "$.code" is "PAYLOAD_TOO_LARGE"

  Scenario: An undeclared method is refused
    Given the client does not send the CSRF token
    When the client calls GET "/api/v1/ext/hooks/crm"
    Then the response status is 405
    And the response header "Allow" is "POST"

  Scenario: A bearer secret endpoint checks the secret and the client address
    Given the client sends the header "Authorization" with value "Bearer test-only-internal-token"
    When the client calls GET "/api/v1/ext/internal/ping"
    Then the response status is 200
    And the response field "$.ok" is true
    And the endpoint "internal-ping" has a run with the status SUCCESS called by "secret"
    When the client calls GET "/api/v1/ext/internal/elsewhere"
    Then the response status is 401

  Scenario: A wrong bearer secret is refused
    Given the client sends the header "Authorization" with value "Bearer test-only-internal-tokem"
    When the client calls GET "/api/v1/ext/internal/ping"
    Then the response status is 401

  Scenario: Calls beyond the rate limit are refused
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/ext/limited"
    Then the response status is 200
    When the client calls GET "/api/v1/ext/limited"
    Then the response status is 200
    When the client calls GET "/api/v1/ext/limited"
    Then the response status is 429
    And the response field "$.code" is "RATE_LIMITED"
    And the response header "Retry-After" is not null

  Scenario: A script running too long gives 504
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/ext/slow"
    Then the response status is 504
    And the response field "$.code" is "SCRIPT_TIMEOUT"

  Scenario: A failing script gives a generic 500
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/ext/broken"
    Then the response status is 500
    And the response field "$.code" is "SCRIPT_ERROR"
    And the response field "$.message" is "The script failed"
    And the response body does not contain "hunter2"
    And the endpoint "broken-endpoint" has a run with the status FAILED called by the user "alice"

  Scenario: A script answering with a server error status gives a generic 500
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/ext/bad-status"
    Then the response status is 500

  Scenario: An unknown endpoint gives 404 to authenticated callers and 401 to anonymous ones
    When the client calls GET "/api/v1/ext/nothing/here"
    Then the response status is 401
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/ext/nothing/here"
    Then the response status is 404

  Scenario: A replay with the signature in another hex case is refused
    Given the client does not send the CSRF token
    When the client posts to "/api/v1/ext/hooks/crm" the body "{\"event\": \"deal.won\"}" signed with "test-only-webhook-secret"
    Then the response status is 202
    When the client posts again the same signed request with the signature in upper case
    Then the response status is 401

  Scenario: A replay with another base64 form of the signature is refused
    Given the client does not send the CSRF token
    When the client posts to "/api/v1/ext/hooks/crm-b64" the body "{\"event\": \"deal.won\"}" signed in base64 with "test-only-webhook-secret-b64"
    Then the response status is 202
    When the client posts again the same signed request without base64 padding
    Then the response status is 401

  # Off the exact path the call falls to the application chain, which refuses it (no session, no CSRF);
  # dot segments and matrix parameters are already refused by the Spring Security firewall.
  Scenario Outline: A signed endpoint is only reached by its exact path (<case>)
    Given the client does not send the CSRF token
    When the client posts to "<path>" the body "{\"event\": \"deal.won\"}" signed with "test-only-webhook-secret"
    Then the response status is <status>
    And the endpoint "crm-webhook" has no run

    Examples:
      | case           | path                       | status |
      | trailing slash | /api/v1/ext/hooks/crm/     | 403    |
      | dot segment    | /api/v1/ext/x/../hooks/crm | 400    |
      | matrix param   | /api/v1/ext/hooks/crm;x=1  | 400    |

  Scenario: Forwarded headers do not change the client address by default
    Given the client sends the header "Authorization" with value "Bearer test-only-internal-token"
    And the client sends the header "X-Forwarded-For" with value "10.1.2.3"
    And the client sends the header "Forwarded" with value "for=10.1.2.3"
    When the client calls GET "/api/v1/ext/internal/elsewhere"
    Then the response status is 401

  Scenario: Repeated failed authentications from one address are throttled
    Given the client sends the header "Authorization" with value "Bearer wrong-guess"
    When the client calls GET "/api/v1/ext/internal/ping" 20 times
    Then the response status is 401
    Given the client sends the header "Authorization" with value "Bearer test-only-internal-token"
    When the client calls GET "/api/v1/ext/internal/ping"
    Then the response status is 429
    And the response field "$.code" is "RATE_LIMITED"

  Scenario: Failed signatures on one endpoint do not block another
    Given the client does not send the CSRF token
    When the client posts to "/api/v1/ext/hooks/crm" the body "{\"event\": \"deal.won\"}" signed with "not-the-webhook-secret" 20 times
    Then the response status is 401
    When the client posts to "/api/v1/ext/hooks/crm-b64" the body "{\"event\": \"deal.won\"}" signed in base64 with "test-only-webhook-secret-b64"
    Then the response status is 202
    Given the client sends the header "Authorization" with value "Bearer test-only-internal-token"
    When the client calls GET "/api/v1/ext/internal/ping"
    Then the response status is 200
    When the client posts to "/api/v1/ext/hooks/crm" the body "{\"event\": \"deal.won\"}" signed with "test-only-webhook-secret"
    Then the response status is 429
    And the response field "$.code" is "RATE_LIMITED"

  Scenario: Failed signatures do not throttle session callers
    Given the client does not send the CSRF token
    When the client posts to "/api/v1/ext/hooks/crm" the body "{\"event\": \"deal.won\"}" signed with "not-the-webhook-secret" 20 times
    Then the response status is 401
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/ext/projects/EXT/summary"
    Then the response status is 200

  Scenario: Failed signatures do not throttle token callers
    Given the client does not send the CSRF token
    When the client posts to "/api/v1/ext/hooks/crm" the body "{\"event\": \"deal.won\"}" signed with "not-the-webhook-secret" 20 times
    Then the response status is 401
    Given the client has a bearer token for the user "alice"
    When the client calls GET "/api/v1/ext/projects/EXT/summary"
    Then the response status is 200

  # Behind a reverse proxy, with forwarded headers resolved from trusted proxies, each client has its own address.
  Scenario: Failed signatures of one client address do not throttle another
    Given the client does not send the CSRF token
    And the client calls from the address "203.0.113.5"
    When the client posts to "/api/v1/ext/hooks/crm" the body "{\"event\": \"deal.won\"}" signed with "not-the-webhook-secret" 20 times
    Then the response status is 401
    Given the client calls from the address "203.0.113.6"
    When the client posts to "/api/v1/ext/hooks/crm" the body "{\"event\": \"deal.won\"}" signed with "test-only-webhook-secret"
    Then the response status is 202
    Given the client calls from the address "203.0.113.5"
    When the client posts to "/api/v1/ext/hooks/crm" the body "{\"event\": \"deal.lost\"}" signed with "test-only-webhook-secret"
    Then the response status is 429

  # One subscriber usually holds a whole IPv6 /64: rotating addresses inside it must not reset the count.
  Scenario: Failed signatures from addresses of one IPv6 /64 are counted together
    Given the client does not send the CSRF token
    And the client calls from the address "2001:db8:5:6::1"
    When the client posts to "/api/v1/ext/hooks/crm" the body "{\"event\": \"deal.won\"}" signed with "not-the-webhook-secret" 10 times
    Then the response status is 401
    Given the client calls from the address "2001:db8:5:6:a:b:c:d"
    When the client posts to "/api/v1/ext/hooks/crm" the body "{\"event\": \"deal.won\"}" signed with "not-the-webhook-secret" 10 times
    Then the response status is 401
    Given the client calls from the address "2001:db8:5:7::1"
    When the client posts to "/api/v1/ext/hooks/crm" the body "{\"event\": \"v6.other-network\"}" signed with "test-only-webhook-secret"
    Then the response status is 202
    Given the client calls from the address "2001:db8:5:6::2"
    When the client posts to "/api/v1/ext/hooks/crm" the body "{\"event\": \"v6.same-network\"}" signed with "test-only-webhook-secret"
    Then the response status is 429
    And the response field "$.code" is "RATE_LIMITED"

  Scenario Outline: A Location header from a script is kept only for this origin (<location>)
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/ext/locations?to=<location>"
    Then the response status is 200
    And the response <check>

    Examples:
      | location                               | check                                                            |
      | /projects/1                            | header "Location" is "/projects/1"                               |
      | http://localhost:8080/projects/1       | header "Location" is "http://localhost:8080/projects/1"          |
      | https://evil.example.test/             | has no header "Location"                                         |
      | //evil.example.test/                   | has no header "Location"                                         |
      | http://localhost:8080.evil.example.test | has no header "Location"                                        |

  # Browsers drop tabs and other control characters from a URL, so "/<tab>/host" would become "//host".
  Scenario: Control characters are removed from a Location header before the origin check
    Given the client is logged in as "alice"
    When the client calls GET the raw URI "/api/v1/ext/locations?to=/%09/evil.example.test/"
    Then the response status is 200
    And the response has no header "Location"
    When the client calls GET the raw URI "/api/v1/ext/locations?to=/projects/%0B1%7F"
    Then the response header "Location" is "/projects/1"

  Scenario: A reload can change the auth type of an endpoint
    Given the scripting file "endpoints/crm-webhook.json" is replaced by the variant "crm-webhook-kanop.json"
    And the client does not send the CSRF token
    When the client posts to "/api/v1/ext/hooks/crm" the body "{\"event\": \"deal.won\"}" signed with "test-only-webhook-secret"
    Then the response status is 403
    Given the client is logged in as "alice"
    And the client sends the CSRF token
    When the client posts the body "{}" to "/api/v1/ext/hooks/crm"
    Then the response status is 202
    And the response field "$.caller" is "alice"
