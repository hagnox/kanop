// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.math.BigDecimal;
import java.util.List;

// velocity: average velocity of the last three closed sprints of the team's projects, null before the first.
public record TeamDto(Long id, String name, String description, UserSummaryDto owner, BigDecimal velocity,
                      List<TeamProjectDto> projects, List<TeamMemberDto> members) {
}
