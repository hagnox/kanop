@assistant
Feature: Assistant provider settings API

  An administrator connects the built-in assistant to a model provider. The API key is write-only and encrypted;
  the assistant is enabled only after the administrator consented to send project content to the provider
  (its scheme, host and port).
  The provider in these scenarios is a local stub server ({forge}).

  Background:
    Given the user "alice" exists
    And the administrator "root" exists
    And the project "KAN" exists with owner "alice"
    And the project "OPS" exists with owner "alice"

  Scenario: Nothing is configured at first
    Given the client is logged in as "root"
    When the client calls GET "/api/v1/admin/assistant-settings"
    Then the response status is 200
    And the response field "$.provider" is null
    And the response field "$.apiKeyStored" is false
    And the response field "$.enabled" is false
    And the response field "$.consent" is null
    And the response field "$.allowedProjectIds" has 0 items
    And the response field "$.usageCap" is null
    And the response field "$.usageUnit" is "REQUESTS"
    And the response field "$.usagePeriod" is "MONTH"
    When the client calls POST "/api/v1/admin/assistant-settings/test"
    Then the response status is 409
    And the response field "$.code" is "ASSISTANT_NOT_CONFIGURED"

  Scenario: The API key is stored encrypted and never returned, by REST, MCP or the logs
    Given the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "ANTHROPIC", "baseUrl": "{forge}/", "model": "claude-test", "apiKey": "sk-ant-test-only-0001",
       "enabled": false, "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    Then the response status is 200
    And the response field "$.apiKeyStored" is true
    And the response body does not contain "sk-ant-test-only-0001"
    And the response field "$.apiKey" is absent
    And the stored assistant API key is encrypted and differs from "sk-ant-test-only-0001"
    When the client calls GET "/api/v1/admin/assistant-settings"
    Then the response body does not contain "sk-ant-test-only-0001"
    And the response field "$.apiKeyStored" is true
    When the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "ANTHROPIC", "baseUrl": "{forge}/", "model": "claude-test-2",
       "enabled": false, "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    Then the response field "$.apiKeyStored" is true
    Given the client has an MCP token for the user "root"
    When the client calls the MCP tool "get_assistant_settings" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.apiKeyStored" is "true"
    And the MCP tool result field "$.model" is "claude-test-2"
    And the MCP tool result field "$.baseUrl" is "{forge}"
    And the MCP tool result body does not contain "sk-ant-test-only-0001"
    When the client calls the MCP method "tools/list"
    Then the MCP tool list contains
      | get_assistant_settings    |
      | update_assistant_settings |
      | test_assistant_connection |
    And the MCP tool "update_assistant_settings" is marked destructive
    And the MCP tool "test_assistant_connection" has no parameter
    And no MCP tool has a parameter whose name contains "apikey"
    And no log event contains "sk-ant-test-only-0001"

  Scenario: A new provider or host deletes the stored key, and the key can be deleted
    Given the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "OPENAI_COMPATIBLE", "baseUrl": "{forge}/v1", "model": "gpt-test", "apiKey": "sk-test-only-0001",
       "enabled": false, "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    Then the response field "$.apiKeyStored" is true
    When the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "OLLAMA", "baseUrl": "{forge}", "model": "llama-test",
       "enabled": false, "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    Then the response field "$.apiKeyStored" is false
    When the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "OLLAMA", "baseUrl": "{forge}", "model": "llama-test", "apiKey": "ollama-test-only-0001",
       "enabled": false, "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    Then the response field "$.apiKeyStored" is true
    When the client calls DELETE "/api/v1/admin/assistant-settings/api-key"
    Then the response status is 200
    And the response field "$.apiKeyStored" is false

  Scenario: Enabling without consent is refused; the consent is stored with the origin and the date
    Given the clock is at "2027-03-10T09:30:00Z"
    And the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "OLLAMA", "baseUrl": "http://127.0.0.1:11434/", "model": "llama-test",
       "enabled": true, "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    Then the response status is 409
    And the response field "$.code" is "ASSISTANT_CONSENT_REQUIRED"
    When the client calls GET "/api/v1/admin/assistant-settings"
    Then the response field "$.enabled" is false
    And the response field "$.provider" is null
    When the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "OLLAMA", "baseUrl": "http://127.0.0.1:11434/", "model": "llama-test",
       "enabled": true, "consent": true, "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    Then the response status is 200
    And the response field "$.enabled" is true
    And the response field "$.consent.origin" is "http://127.0.0.1:11434"
    And the response field "$.consent.givenAt" is "2027-03-10T09:30:00Z"
    And the response field "$.consent.givenBy" is "root"
    When the client calls GET "/api/v1/admin/audit-events?action=ASSISTANT_CONSENT_GIVEN"
    Then the response field "$.total" is the number 1
    And the response field "$.items[0].actorName" is "root"
    And the response field "$.items[0].targetType" is "ASSISTANT"
    And the response field "$.items[0].detail" is "host: 127.0.0.1"
    When the client calls GET "/api/v1/admin/audit-events?action=ASSISTANT_SETTINGS_UPDATED"
    Then the response field "$.total" is the number 1
    And the response field "$.items[0].detail" is "provider: null -> OLLAMA, host: null -> 127.0.0.1, model: null -> llama-test, enabled: false -> true"

  Scenario Outline: Another scheme, host or port withdraws the consent, another path keeps it
    Given the client is logged in as "root"
    And the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "OLLAMA", "baseUrl": "http://127.0.0.1:11434", "model": "llama-test",
       "enabled": true, "consent": true, "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    When the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "OLLAMA", "baseUrl": "<baseUrl>", "model": "llama-test",
       "enabled": true, "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    Then the response status is <status>
    When the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "OLLAMA", "baseUrl": "<baseUrl>", "model": "llama-test",
       "enabled": false, "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    Then the response status is 200
    And the response field "$.consent.origin" is <consent>

    Examples:
      | baseUrl                      | status | consent                  |
      | http://127.0.0.1:11435       | 409    | absent                   |
      | https://127.0.0.1:11434      | 409    | absent                   |
      | http://localhost:11434       | 409    | absent                   |
      | http://127.0.0.1:11434/proxy | 200    | "http://127.0.0.1:11434" |

  Scenario: An Anthropic provider cannot be enabled without an API key
    Given the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "ANTHROPIC", "baseUrl": "{forge}", "model": "claude-test",
       "enabled": true, "consent": true, "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    Then the response status is 409
    And the response field "$.code" is "ASSISTANT_NOT_CONFIGURED"

  Scenario: Allowed projects, usage cap and the usage counter, by calendar month in the server zone
    Given the clock is at "2027-03-10T09:30:00Z"
    And the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "OLLAMA", "baseUrl": "{forge}", "model": "llama-test", "enabled": false,
       "allowedProjectIds": [{project:KAN}], "usageCap": 1000, "usageUnit": "TOKENS", "usagePeriod": "MONTH"}
      """
    Then the response status is 200
    And the response field "$.allowedProjectIds" has 1 items
    And the response field "$.allowedProjectIds[0]" is the id "{project:KAN}"
    And the response field "$.usageCap" is the number 1000
    And the response field "$.usage.used" is the number 0
    Given the assistant has used 250 units
    When the client calls GET "/api/v1/admin/assistant-settings"
    Then the response field "$.usage.used" is the number 250
    And the usage period of the response runs from "2027-03-01" to "2027-04-01" in the server zone
    Given the clock is at "2027-04-02T08:00:00Z"
    When the client calls GET "/api/v1/admin/assistant-settings"
    Then the response field "$.usage.used" is the number 0
    And the usage period of the response runs from "2027-04-01" to "2027-05-01" in the server zone
    When the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "OLLAMA", "baseUrl": "{forge}", "model": "llama-test", "enabled": false,
       "allowedProjectIds": [999999], "usageUnit": "TOKENS", "usagePeriod": "MONTH"}
      """
    Then the response status is 404
    And the response field "$.code" is "PROJECT_NOT_FOUND"

  Scenario Outline: Settings are validated
    Given the client is logged in as "root"
    When the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "OLLAMA", "baseUrl": "<baseUrl>", "model": "llama-test", "enabled": false,
       "allowedProjectIds": [], "usageCap": <cap>, "usageUnit": "REQUESTS", "usagePeriod": "DAY"}
      """
    Then the response status is <status>
    And the response field "$.code" is "<code>"

    Examples:
      | baseUrl                         | cap  | status | code                           |
      | ftp://models.example.test       | null | 400    | ASSISTANT_BASE_URL_NOT_ALLOWED |
      | https://user@models.example.test | null | 400    | ASSISTANT_BASE_URL_NOT_ALLOWED |
      | https://models.example.test?a=1 | null | 400    | ASSISTANT_BASE_URL_NOT_ALLOWED |
      | https://models.example.test     | 0    | 400    | VALIDATION_ERROR               |

  Scenario: The connection test succeeds, then reports the provider's refusal without its answer
    Given the client is logged in as "root"
    And the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "ANTHROPIC", "baseUrl": "{forge}", "model": "claude-test", "apiKey": "sk-ant-test-only-0001",
       "enabled": false, "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    And the model provider answers 200 to GET "/v1/models/claude-test" with
      """
      {"id": "claude-test", "type": "model"}
      """
    When the client calls POST "/api/v1/admin/assistant-settings/test"
    Then the response status is 200
    And the response field "$.ok" is true
    And the response field "$.outcome" is "OK"
    And the response field "$.providerStatus" is the number 200
    And the response field "$.providerCode" is null
    And the model provider received the header "x-api-key" with value "sk-ant-test-only-0001"
    And the model provider received the header "anthropic-version" with value "2023-06-01"
    Given the model provider answers 401 to GET "/v1/models/claude-test" with
      """
      {"type": "error", "error": {"type": "authentication_error", "message": "invalid x-api-key sk-ant-test-only-0001"}}
      """
    When the client calls POST "/api/v1/admin/assistant-settings/test"
    Then the response status is 200
    And the response field "$.ok" is false
    And the response field "$.outcome" is "AUTH_REFUSED"
    And the response field "$.providerStatus" is the number 401
    And the response field "$.providerCode" is null
    And the response body does not contain "invalid x-api-key"
    And no log event contains "sk-ant-test-only-0001"

  Scenario Outline: The answer of the provider is classified
    Given the client is logged in as "root"
    And the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "ANTHROPIC", "baseUrl": "{forge}", "model": "claude-test", "apiKey": "sk-ant-test-only-0001",
       "enabled": false, "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    And the model provider answers <status> to GET "/v1/models/claude-test" with
      """
      {"error": {"type": "some_error", "message": "internal page content"}}
      """
    When the client calls POST "/api/v1/admin/assistant-settings/test"
    Then the response field "$.ok" is false
    And the response field "$.outcome" is "<outcome>"
    And the response field "$.providerStatus" is the number <status>
    And the response body does not contain "internal page content"
    And the model provider received 1 request

    Examples:
      | status | outcome      |
      | 302    | REDIRECTED   |
      | 403    | AUTH_REFUSED |
      | 404    | NOT_FOUND    |
      | 429    | CLIENT_ERROR |
      | 503    | SERVER_ERROR |

  Scenario: The connection test of an OpenAI-compatible provider checks that it offers the model
    Given the client is logged in as "root"
    And the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "OPENAI_COMPATIBLE", "baseUrl": "{forge}/v1", "model": "gpt-test", "apiKey": "sk-test-only-0001",
       "enabled": false, "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    And the model provider answers 200 to GET "/v1/models" with
      """
      {"object": "list", "data": [{"id": "gpt-other"}, {"id": "gpt-test"}]}
      """
    When the client calls POST "/api/v1/admin/assistant-settings/test"
    Then the response field "$.ok" is true
    And the model provider received the header "Authorization" with value "Bearer sk-test-only-0001"
    Given the model provider answers 200 to GET "/v1/models" with
      """
      {"object": "list", "data": [{"id": "gpt-other"}]}
      """
    When the client calls POST "/api/v1/admin/assistant-settings/test"
    Then the response field "$.ok" is false
    And the response field "$.outcome" is "MODEL_NOT_OFFERED"

  Scenario: The connection test of an Ollama provider, also through MCP
    Given the client is logged in as "root"
    And the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "OLLAMA", "baseUrl": "{forge}", "model": "llama-test",
       "enabled": false, "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    And the model provider answers 404 to POST "/api/show" with
      """
      {"error": "model 'llama-test' not found"}
      """
    Given the client has an MCP token for the user "root"
    When the client calls the MCP tool "test_assistant_connection" with arguments
      """
      {}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.ok" is "false"
    And the MCP tool result field "$.outcome" is "NOT_FOUND"
    And the MCP tool result field "$.providerStatus" is "404"

  Scenario: The connection test reports an unreachable provider
    Given the client is logged in as "root"
    And the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "OLLAMA", "baseUrl": "http://127.0.0.1:1", "model": "llama-test",
       "enabled": false, "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    When the client calls POST "/api/v1/admin/assistant-settings/test"
    Then the response status is 200
    And the response field "$.ok" is false
    And the response field "$.outcome" is "UNREACHABLE"
    And the response field "$.providerStatus" is null

  Scenario: Plain http to a public address is refused, so the key never crosses the internet in clear
    Given the client is logged in as "root"
    And the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "OPENAI_COMPATIBLE", "baseUrl": "http://93.184.215.14/v1", "model": "gpt-test", "apiKey": "sk-test-only-0001",
       "enabled": false, "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    When the client calls POST "/api/v1/admin/assistant-settings/test"
    Then the response status is 400
    And the response field "$.code" is "ASSISTANT_BASE_URL_NOT_ALLOWED"

  Scenario: An administrator changes the settings through MCP, without any key or consent
    Given the client has an MCP token for the user "root"
    When the client calls the MCP tool "update_assistant_settings" with arguments
      """
      {"provider": "OLLAMA", "baseUrl": "{forge}", "model": "llama-test", "enabled": true, "consent": true}
      """
    Then the MCP tool call fails with "ASSISTANT_CONSENT_REQUIRED"
    Given the client no longer sends a bearer token
    And the client is logged in as "root"
    When the client calls GET "/api/v1/admin/assistant-settings"
    Then the response field "$.consent" is null
    When the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "OLLAMA", "baseUrl": "{forge}", "model": "llama-test", "enabled": false, "consent": true,
       "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    Then the response status is 200
    Given the client has an MCP token for the user "root"
    When the client calls the MCP tool "update_assistant_settings" with arguments
      """
      {"enabled": true, "allowedProjectIds": [{project:OPS}], "usageCap": 50, "usagePeriod": "DAY"}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.enabled" is "true"
    And the MCP tool result field "$.usageCap" is "50"
    When the client calls the MCP tool "update_assistant_settings" with arguments
      """
      {"model": "llama-test-2", "usageCap": 0}
      """
    Then the MCP tool call succeeds
    And the MCP tool result field "$.model" is "llama-test-2"
    And the MCP tool result field "$.usageCap" is "null"
    And the MCP tool result field "$.enabled" is "true"
    And the MCP tool result field "$.allowedProjectIds[0]" is "{project:OPS}"
    When the client calls the MCP method "tools/list"
    Then no MCP tool has a parameter whose name contains "consent"

  Scenario: Two first saves at the same time keep a single row
    When two administrators save the first assistant settings at the same time
    Then there is one assistant settings row

  Scenario: Only administrators read and change the settings, in REST and MCP
    Given the client is logged in as "alice"
    When the client calls GET "/api/v1/admin/assistant-settings"
    Then the response status is 403
    When the client calls PUT "/api/v1/admin/assistant-settings" with body
      """
      {"provider": "OLLAMA", "baseUrl": "{forge}", "model": "llama-test",
       "enabled": false, "allowedProjectIds": [], "usageUnit": "REQUESTS", "usagePeriod": "MONTH"}
      """
    Then the response status is 403
    When the client calls DELETE "/api/v1/admin/assistant-settings/api-key"
    Then the response status is 403
    When the client calls POST "/api/v1/admin/assistant-settings/test"
    Then the response status is 403
    Given the client has an MCP token for the user "alice"
    When the client calls the MCP tool "get_assistant_settings" with arguments
      """
      {}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "update_assistant_settings" with arguments
      """
      {"provider": "OLLAMA", "baseUrl": "{forge}", "model": "llama-test"}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    When the client calls the MCP tool "test_assistant_connection" with arguments
      """
      {}
      """
    Then the MCP tool call fails with "FORBIDDEN"
    And the model provider received 0 requests

  Scenario: An anonymous client is refused
    When the client calls GET "/api/v1/admin/assistant-settings"
    Then the response status is 401
