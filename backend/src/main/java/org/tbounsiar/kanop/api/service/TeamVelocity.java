// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.repository.SprintRepository;

/** Average velocity of the last closed sprints of every project of a team (user decision Q4). */
@Component
@RequiredArgsConstructor
class TeamVelocity {

    static final int SPRINTS = 3;

    private final SprintRepository sprintRepository;

    // null while no sprint of the team is closed.
    BigDecimal of(Long teamId) {
        List<BigDecimal> velocities = sprintRepository.findDoneVelocitiesOfTeam(teamId, PageRequest.of(0, SPRINTS));
        if (velocities.isEmpty()) {
            return null;
        }
        return velocities.stream().reduce(BigDecimal.ZERO, BigDecimal::add)
                .divide(BigDecimal.valueOf(velocities.size()), 2, RoundingMode.HALF_UP);
    }
}
