// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/**
 * The programmatic access switches. lockedBy names the configuration property that forces a switch off (null when
 * none does). The counts are the active personal access tokens each switch stops: activePersonalTokens holds
 * kanop.api or kanop.mcp (kanop.scim alone is never stopped), activeMcpTokens holds kanop.mcp.
 */
public record ProgrammaticAccessDto(boolean personalTokensEnabled, String personalTokensLockedBy,
                                    boolean mcpEnabled, String mcpLockedBy,
                                    long activePersonalTokens, long activeMcpTokens) {
}
