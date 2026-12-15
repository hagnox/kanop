// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/** What a user may know of the instance switches: whether each is on, nothing about locks or counts. */
public record ProgrammaticAccessStateDto(boolean personalTokensEnabled, boolean mcpEnabled) {
}
