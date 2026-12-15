// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

/** The instance switches of programmatic access, with the property that forces each one off. */
public enum ProgrammaticAccessSwitch {
    PERSONAL_TOKENS("personal access tokens", "kanop.programmatic-access.force-personal-tokens-off"),
    MCP("MCP server", "kanop.programmatic-access.force-mcp-off");

    private final String label;
    private final String property;

    ProgrammaticAccessSwitch(String label, String property) {
        this.label = label;
        this.property = property;
    }

    public String label() {
        return label;
    }

    public String property() {
        return property;
    }
}
