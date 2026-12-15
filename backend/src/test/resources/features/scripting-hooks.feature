Feature: Scripting hooks

  Background:
    Given the user "alice" exists
    And the user "hookbot" exists
    And the user "hookviewer" exists
    And the administrator "rootbot" exists
    And the scripting configuration is reloaded

  Scenario: Invalid config files are rejected one by one, the others are loaded
    Then the scripting file "kanop-scripting.json" is OK
    And the scripting file "hooks/reject-forbidden-name.json" is OK
    And the scripting file "hooks/typescript-hook.json" is OK
    And the scripting file "hooks/invalid-unknown-event.json" is rejected with a message containing "unknown event story.exploded"
    And the scripting file "hooks/invalid-json.json" is rejected with a message containing "invalid JSON"
    And the scripting file "hooks/invalid-run-as.json" is rejected with a message containing "runAs user nobody does not exist"
    And the scripting file "hooks/invalid-syntax.json" is rejected with a message containing "script error"
    And the scripting file "hooks/invalid-escape.json" is rejected with a message containing "inside the scripts folder"
    And the scripting file "hooks/invalid-sync-event.json" is rejected with a message containing "sync hooks are only allowed"
    And the scripting file "hooks/invalid-admin-run-as.json" is rejected with a message containing "runAs user rootbot is an administrator"
    And the hook "invalid-run-as" is not active
    And the hook "reject-forbidden-name" is active

  Scenario: A secret bound to a host outside the allowed hosts is rejected at load
    When the scripting file "kanop-scripting.json" is replaced by the variant "global-secret-unlisted-host.json"
    Then the scripting file "kanop-scripting.json" is rejected with a message containing "secret CRM_TOKEN is bound to billing.example.test, which is not an allowed host"

  Scenario: A runAs user disabled after loading makes the hook invalid on the next reload
    Given the user "hookbot" is disabled
    And the scripting configuration is reloaded
    Then the scripting file "hooks/reject-forbidden-name.json" is rejected with a message containing "runAs user hookbot does not exist or is disabled"

  Scenario: A sync hook refuses a story and nothing is saved
    Given the project "SCR" exists with owner "alice"
    And "hookbot" is STAKEHOLDER of project "SCR"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:SCR}/stories" with body
      """
      {"name": "A forbidden story", "type": "USER_STORY"}
      """
    Then the response status is 422
    And the response field "$.code" is "SCRIPT_REJECTED"
    And the response field "$.message" is "Story names must not contain forbidden"
    And the story "A forbidden story" does not exist
    And the hook "reject-forbidden-name" has 1 run with the status REJECTED

  Scenario: A sync hook lets an acceptable story through
    Given the project "SCR" exists with owner "alice"
    And "hookbot" is STAKEHOLDER of project "SCR"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:SCR}/stories" with body
      """
      {"name": "Checkout", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the hook "reject-forbidden-name" has 1 run with the status SUCCESS

  Scenario: A sync hook that fails refuses the change (fail closed)
    Given the project "SCR" exists with owner "alice"
    And "hookbot" is STAKEHOLDER of project "SCR"
    And the story "Payment" exists in project "SCR" created by "alice"
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:SCR}/stories/{story:Payment}" with body
      """
      {"name": "Payment crash", "type": "USER_STORY"}
      """
    Then the response status is 422
    And the response field "$.code" is "SCRIPT_REJECTED"
    And the response field "$.message" is "Refused by the validation hook crash-on-update"
    And the story "Payment crash" does not exist
    And the hook "crash-on-update" has 1 run with the status FAILED
    And the current thread holds no script identity
    When the client drops its credentials
    And the client calls GET "/api/v1/projects/{project:SCR}"
    Then the response status is 401

  Scenario: A sync hook cannot write
    Given the project "SCRRO" exists with owner "alice"
    And "hookbot" is PRODUCT_OWNER of project "SCRRO"
    And the story "Search" exists in project "SCRRO" created by "alice"
    And the client is logged in as "alice"
    When the client calls PUT "/api/v1/projects/{project:SCRRO}/stories/{story:Search}" with body
      """
      {"name": "Search v2", "type": "USER_STORY"}
      """
    Then the response status is 422
    And the story "Search" has no comment

  Scenario: An async hook runs after the commit as its runAs user
    Given the project "SCR" exists with owner "alice"
    And "hookbot" is TEAM_MEMBER of project "SCR"
    And the story "Profile" exists in project "SCR" created by "alice"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:SCR}/stories/{story:Profile}/accept"
    Then the response status is 200
    And the job of the hook "comment-on-accept" ends with the status DONE
    And the story "Profile" gets a comment containing "Profile moved from SUGGESTED to ACCEPTED by alice"
    And the hook "comment-on-accept" has 1 run with the status SUCCESS

  Scenario: A failing async hook is retried, then given up
    Given the project "SCRFAIL" exists with owner "alice"
    And "hookbot" is STAKEHOLDER of project "SCRFAIL"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:SCRFAIL}/stories" with body
      """
      {"name": "Export", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the job of the hook "always-fails" ends with the status DEAD
    And the job of the hook "always-fails" was attempted 3 times
    And the job of the hook "always-fails" failed with an error containing "remote system unavailable"
    And the hook "always-fails" has 3 runs with the status FAILED

  Scenario: A script cannot do what its runAs user cannot do
    Given the project "SCRPERM" exists with owner "alice"
    And "hookviewer" is STAKEHOLDER of project "SCRPERM"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:SCRPERM}/stories" with body
      """
      {"name": "Audit", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the job of the hook "rename-as-viewer" ends with the status DEAD
    And the job of the hook "rename-as-viewer" failed with an error containing "FORBIDDEN"
    And the story "Renamed by a script" does not exist

  Scenario Outline: The sandbox stops <case>
    Given the project "<project>" exists with owner "alice"
    And "hookbot" is PRODUCT_OWNER of project "<project>"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:<project>}/stories" with body
      """
      {"name": "Probe", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the job of the hook "<hook>" ends with the status DEAD
    And the job of the hook "<hook>" failed with an error containing "<error>"
    And the remote system received 0 requests

    Examples:
      | case                            | project  | hook          | error                                                    |
      | Java class access               | BOXJAVA  | java-access   | java.lang.Runtime                                        |
      | a relative import outside root  | BOXFILE  | file-escape   | SANDBOX_DENIED: File access outside the scripts folder   |
      | an absolute import outside root | BOXABS   | file-absolute | SANDBOX_DENIED: File access outside the scripts folder   |
      | an endless loop by statement    | BOXLOOP  | infinite-loop | STATEMENT_LIMIT                                          |
      | an endless loop by time         | BOXSLOW  | slow-loop     | TIMEOUT                                                  |
      | a huge string                   | BOXSTR   | huge-string   | Invalid string length                                    |
      | a big typed array               | BOXTYPED | typed-array   | RangeError: Invalid typed array length                   |
      | a big array buffer              | BOXBUF   | array-buffer  | RangeError: Array buffer allocation failed               |
      | a call to an unlisted host      | BOXHTTP  | http-denied   | HTTP_HOST_NOT_ALLOWED: evil.example.test                 |
      | a call to an IP address         | BOXIP    | http-ip       | HTTP_HOST_NOT_ALLOWED: IP addresses are refused          |
      | a URL with credentials          | BOXUSER  | http-userinfo | INVALID_ARGUMENT: url must be absolute, with a host name |

  Scenario Outline: The HTTP bridge refuses <case>
    Given the project "<project>" exists with owner "alice"
    And "hookbot" is PRODUCT_OWNER of project "<project>"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:<project>}/stories" with body
      """
      {"name": "Probe", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the job of the hook "<hook>" ends with the status DEAD
    And the job of the hook "<hook>" failed with an error containing "<error>"

    Examples:
      | case                     | project | hook      | error                   |
      | an oversized response    | BOXBIG  | http-big  | HTTP_RESPONSE_TOO_LARGE |
      | a server dripping a body | BOXDRIP | http-slow | HTTP_TIMEOUT            |

  Scenario Outline: The HTTP bridge sends nothing <case>
    Given the host "<host>" resolves to "<address>"
    And the project "<project>" exists with owner "alice"
    And "hookbot" is PRODUCT_OWNER of project "<project>"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:<project>}/stories" with body
      """
      {"name": "Probe", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the job of the hook "<hook>" ends with the status DEAD
    And the job of the hook "<hook>" failed with an error containing "<error>"
    And the remote system received 0 requests

    Examples:
      | case                                                 | project  | hook                   | host               | address            | error                                               |
      | to an allowed name resolving to a private address    | BOXPRIV  | http-private-name      | crm.example.test   | 10.0.0.5           | HTTP_ADDRESS_NOT_ALLOWED: crm.example.test          |
      | to an allowed name resolving to a SIIT address       | BOXSIIT  | http-private-name      | crm.example.test   | ::ffff:0:5db8:d70e | HTTP_ADDRESS_NOT_ALLOWED: crm.example.test          |
      | to an allowed name resolving to the 6to4 relay       | BOX6TO4  | http-private-name      | crm.example.test   | 192.88.99.1        | HTTP_ADDRESS_NOT_ALLOWED: crm.example.test          |
      | to an internal host resolving to a link-local address | BOXMETA | http-internal-metadata | local.example.test | 169.254.169.254    | HTTP_ADDRESS_NOT_ALLOWED: local.example.test        |
      | with a secret bound to another host                  | BOXSHOST | secret-wrong-host      | idm.example.test   | 93.184.215.14      | SECRET_NOT_ALLOWED: CRM_TOKEN to idm.example.test   |

  Scenario: A script sees no environment, process or host classes
    Given the project "BOXENV" exists with owner "alice"
    And "hookbot" is PRODUCT_OWNER of project "BOXENV"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:BOXENV}/stories" with body
      """
      {"name": "Env", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the job of the hook "env-probe" ends with the status DONE
    And the story "Env" gets a comment containing "process=undefined require=undefined polyglot=undefined system=denied secret=undefined"

  Scenario: A redirect is handed to the script, never followed
    Given the project "BOXREDIR" exists with owner "alice"
    And "hookbot" is PRODUCT_OWNER of project "BOXREDIR"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:BOXREDIR}/stories" with body
      """
      {"name": "Redirect", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the job of the hook "http-redirect" ends with the status DONE
    And the story "Redirect" gets a comment containing "status=302 location=https://evil.example.test/stolen"
    And the remote system received no request for "evil.example.test"

  Scenario: Response cookies are not handed to the script
    Given the project "BOXCOOK" exists with owner "alice"
    And "hookbot" is PRODUCT_OWNER of project "BOXCOOK"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:BOXCOOK}/stories" with body
      """
      {"name": "Cookie", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the job of the hook "http-cookie" ends with the status DONE
    And the story "Cookie" gets a comment containing "x-ok"
    And no comment of the story "Cookie" contains "set-cookie"

  Scenario: A secret echoed by a remote system is masked in the script error
    Given the project "BOXSERR" exists with owner "alice"
    And "hookbot" is PRODUCT_OWNER of project "BOXSERR"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:BOXSERR}/stories" with body
      """
      {"name": "Leak", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the job of the hook "secret-in-error" ends with the status DEAD
    And the job of the hook "secret-in-error" failed with an error containing "Bearer [secret]"
    And the job of the hook "secret-in-error" error does not contain "test-only-crm-token"

  Scenario: A secret is injected into the request and never readable by the script
    Given the project "BOXSEC" exists with owner "alice"
    And "hookbot" is PRODUCT_OWNER of project "BOXSEC"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:BOXSEC}/stories" with body
      """
      {"name": "Ticket", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the job of the hook "crm-sync" ends with the status DONE
    And the remote system received 1 request
    And the remote system received the header "Authorization" with the value "Bearer test-only-crm-token"
    And the story "Ticket" gets a comment containing "status=201"
    And the story "Ticket" gets a comment containing "[secret]"
    And the story "Ticket" gets a comment containing "process=undefined"
    And no comment of the story "Ticket" contains "test-only-crm-token"

  Scenario: A TypeScript hook is transpiled and runs
    Given the project "TSHOOK" exists with owner "alice"
    And "hookbot" is PRODUCT_OWNER of project "TSHOOK"
    And the client is logged in as "alice"
    When the client calls POST "/api/v1/projects/{project:TSHOOK}/stories" with body
      """
      {"name": "Typed", "type": "USER_STORY"}
      """
    Then the response status is 201
    And the job of the hook "typescript-hook" ends with the status DONE
    And the story "Typed" gets a comment containing "typed:Typed#1"
