// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.Set;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.TeamRole;

// roles: merged view (project roles PO/SH, team role SM/TM, PO + SM for the team owner).
// source: name of the mapping managing the membership, null when it is edited by hand.
// teamRole: the user's row in the project's team, null when the user is not in the team.
public record MemberDto(UserSummaryDto user, Set<ProjectRole> roles, String source, TeamRole teamRole,
                        boolean owner) {
}
