// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.Team;

public record TeamSummaryDto(Long id, String name) {

    public static TeamSummaryDto of(Team team) {
        return new TeamSummaryDto(team.getId(), team.getName());
    }
}
