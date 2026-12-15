// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.TeamRole;

// source: name of the mapping managing the membership, null when it is edited by hand.
public record TeamMemberDto(UserSummaryDto user, TeamRole role, String source) {
}
