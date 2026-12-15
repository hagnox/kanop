Feature: draw.io editor address

  An administrator turns the draw.io editor on with kanop.docs.drawio.url (KANOP_DOCS_DRAWIO_URL): the public
  service or a self-hosted container. Kanop allows its origin in the frames of the content security policy and
  tells the browser where it is. A value Kanop cannot frame safely stops the start. Unset, draw.io is off and no
  page loads anything from it.

  Scenario: Without the setting, draw.io is off and frames stay on Kanop's own origin
    When the client calls GET "/"
    Then the response header "Content-Security-Policy" is "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
    When the client calls GET "/api/v1/auth/config"
    Then the response status is 200
    And the response field "$.drawioUrl" is null

  Scenario: The public configuration gives the browser the origin of the editor
    Given the draw.io editor of the running application is at "https://embed.diagrams.net/"
    When the client calls GET "/api/v1/auth/config"
    Then the response status is 200
    And the response field "$.drawioUrl" is "https://embed.diagrams.net"

  Scenario Outline: The origin of the editor is allowed in frames only
    Given the environment variables
      | KANOP_PUBLIC_URL       | https://kanop.example.org<base path> |
      | KANOP_BASE_PATH        | <base path>                          |
      | KANOP_DOCS_DRAWIO_URL  | <setting>                            |
    When Kanop starts with this configuration
    Then the draw.io origin of Kanop is "<origin>"
    And the content security policy of Kanop is "<policy>"

    Examples:
      | base path | setting                        | origin                         | policy                                                                                                                                                                                                                                                                                                                                                                     |
      | /         | https://embed.diagrams.net     | https://embed.diagrams.net     | default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; frame-src 'self' https://embed.diagrams.net                                                                                                                                         |
      | /         | HTTPS://Drawio.Example.org:443/ | https://drawio.example.org     | default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; frame-src 'self' https://drawio.example.org                                                                                                                                         |
      | /         | http://localhost:8085          | http://localhost:8085          | default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; frame-src 'self' http://localhost:8085                                                                                                                                              |
      | /kanop    | https://kanop.example.org:8443 | https://kanop.example.org:8443 | default-src https://kanop.example.org/kanop/; script-src https://kanop.example.org/kanop/; style-src https://kanop.example.org/kanop/ 'unsafe-inline'; img-src https://kanop.example.org/kanop/ data: blob:; object-src 'none'; base-uri https://kanop.example.org/kanop/; form-action https://kanop.example.org/kanop/; frame-ancestors 'none'; frame-src https://kanop.example.org/kanop/ https://kanop.example.org:8443 |

  Scenario Outline: A draw.io address Kanop cannot frame safely stops the start and says why
    Given the environment variables
      | KANOP_PUBLIC_URL      | https://kanop.example.org/kanop |
      | KANOP_BASE_PATH       | /kanop                          |
      | KANOP_DOCS_DRAWIO_URL | <setting>                       |
    When Kanop starts with this configuration
    Then Kanop refuses to start, naming "KANOP_DOCS_DRAWIO_URL"
    And Kanop refuses to start, naming "<reason>"

    Examples:
      | setting                            | reason                                      |
      | http://drawio.example.org          | http:// is accepted only on localhost        |
      | https://embed.diagrams.net/drawio  | must be an origin without path               |
      | https://embed.diagrams.net/?lang=fr | must be an origin without query or fragment |
      | https://kanop.example.org          | must not be Kanop's own origin               |
      | https://kanop.example.org:443/     | must not be Kanop's own origin               |
      | http://127.0.0.1:8085              | an IPv4 address                              |
      | ftp://drawio.example.org           | must be an https:// URL                      |
      | embed.diagrams.net                 | must be an https:// URL                      |
