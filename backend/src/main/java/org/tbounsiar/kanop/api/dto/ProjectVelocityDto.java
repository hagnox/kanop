// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;

/** Capacity and velocity of every closed sprint of the project, all releases in order. */
public record ProjectVelocityDto(List<ProjectVelocitySprintDto> sprints) {
}
