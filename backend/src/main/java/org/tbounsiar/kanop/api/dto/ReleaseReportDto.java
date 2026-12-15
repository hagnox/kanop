// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;
import org.tbounsiar.kanop.api.model.TimeboxState;

public record ReleaseReportDto(Long releaseId, TimeboxState state, List<ReleaseReportSprintDto> sprints) {
}
