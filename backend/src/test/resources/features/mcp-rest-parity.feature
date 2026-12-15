@mcp @mcp-parity
Feature: Every REST endpoint is reachable through MCP or excluded on purpose

  Scenario: Each REST endpoint names its MCP tools or the recorded reason it has none
    Then every REST endpoint has an MCP tool or a recorded exclusion
