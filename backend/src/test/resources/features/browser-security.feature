@browser-csrf
Feature: Browser security headers and CSRF token

  Every response carries a content security policy, a referrer policy and a permissions policy. The CSRF
  token is a host-only __Host- cookie that the application echoes in the X-XSRF-TOKEN header.

  Scenario Outline: Application pages, API answers and stateless chains carry the security policies
    When the client calls <method> "<path>"
    Then the response header "Content-Security-Policy" is "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
    And the response header "Referrer-Policy" is "same-origin"
    And the response header "Permissions-Policy" is "accelerometer=(), autoplay=(), camera=(), display-capture=(), encrypted-media=(), geolocation=(), gyroscope=(), hid=(), idle-detection=(), magnetometer=(), microphone=(), midi=(), payment=(), picture-in-picture=(), publickey-credentials-get=(), screen-wake-lock=(), serial=(), usb=(), xr-spatial-tracking=()"

    Examples:
      | method | path                         |
      | GET    | /                            |
      | GET    | /reset-password              |
      | GET    | /api/v1/auth/config          |
      | GET    | /api/v1/me                   |
      | GET    | /mcp                         |
      | POST   | /api/v1/scm/webhooks/999999  |

  # Consents outlive a scenario (in-memory store): a user who never approves one always gets the page.
  Scenario: The OAuth consent page is the application's own page, under the main policy
    Given the user "consent.viewer" exists
    When the client "kanop-mcp" asks the user "consent.viewer" to consent to the scope "openid kanop.mcp"
    Then the browser is sent to the consent page for the client "kanop-mcp" and the scope "openid kanop.mcp"
    And the response header "Content-Security-Policy" is "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
    And the response header "Referrer-Policy" is "same-origin"
    When the client calls GET "/consent?client_id=kanop-mcp&scope=openid%20kanop.mcp&state=s"
    Then the request is forwarded to "/index.html"
    And the response header "Content-Security-Policy" is "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"

  Scenario: The SAML POST binding page keeps the policy that allows its auto-submit script
    When the client calls GET "/saml2/authenticate/saml-post-test"
    Then the response status is 200
    And the response header "Content-Security-Policy" contains "script-src 'nonce-"
    And every inline script and event handler of the page is allowed by its content security policy
    And the response header "Referrer-Policy" is "same-origin"

  Scenario: The CSRF cookie is a host-only, Secure __Host- cookie readable by the application
    When the client calls GET "/api/v1/auth/config"
    Then the response sets the CSRF cookie "__Host-XSRF-TOKEN" for the path "/", Secure, without domain and readable by scripts
    And the response sets no cookie "XSRF-TOKEN"

  Scenario: The CSRF token echoed in the header beside its cookie is accepted, and the login rotates it
    Given the user "alice" exists
    And the client uses the CSRF token "a-token-known-to-the-attacker"
    And the client sends the CSRF token in the cookie "__Host-XSRF-TOKEN"
    And the client sends the CSRF token in the header "X-XSRF-TOKEN"
    When the client submits the form POST "/api/v1/auth/login" with
      | username | alice                 |
      | password | correct-horse-battery |
    Then the response status is 200
    And the response sets the CSRF cookie "__Host-XSRF-TOKEN" for the path "/", Secure, without domain and readable by scripts

  Scenario: A CSRF token planted in a cookie without the prefix is refused
    Given the user "alice" exists
    And the client uses the CSRF token "a-token-known-to-the-attacker"
    And the client sends the CSRF token in the cookie "XSRF-TOKEN"
    And the client sends the CSRF token in the header "X-XSRF-TOKEN"
    When the client submits the form POST "/api/v1/auth/login" with
      | username | alice                 |
      | password | correct-horse-battery |
    Then the response status is 403

  Scenario Outline: A CSRF token sent as a form parameter is refused
    Given the user "alice" exists
    And the client uses the CSRF token "a-token-known-to-the-attacker"
    And the client sends the CSRF token in the cookie "<cookie>"
    And the client sends the <form> CSRF token as the form parameter "_csrf"
    When the client submits the form POST "/api/v1/auth/login" with
      | username | alice                 |
      | password | correct-horse-battery |
    Then the response status is 403

    Examples:
      | cookie            | form   |
      | XSRF-TOKEN        | masked |
      | XSRF-TOKEN        | raw    |
      | __Host-XSRF-TOKEN | masked |
      | __Host-XSRF-TOKEN | raw    |

  Scenario: A body-less form post with the token as a parameter cannot sign a browser session out
    Given the user "alice" exists
    And the client uses the CSRF token "a-token-known-to-the-attacker"
    And the client sends the CSRF token in the cookie "__Host-XSRF-TOKEN"
    And the client sends the CSRF token in the header "X-XSRF-TOKEN"
    And the client submits the form POST "/api/v1/auth/login" with
      | username | alice                 |
      | password | correct-horse-battery |
    And the response status is 200
    And the client stops sending the CSRF token
    And the client sends the CSRF token in the cookie "__Host-XSRF-TOKEN"
    And the client sends the masked CSRF token as the form parameter "_csrf"
    When the client calls POST "/api/v1/auth/logout"
    Then the response status is 403
    And the client stops sending the CSRF token
    And the client calls GET "/api/v1/me"
    And the response status is 200
    And the response field "$.username" is "alice"
