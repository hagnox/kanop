// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.Set;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.ProjectType;

/** inPortfolio: the project belongs to a portfolio, which stays unnamed (portfolios are hidden from non-members). */
public record ProjectSummaryDto(Long id, String pkey, String name, boolean privateProject, boolean archived,
                                ProjectType type, Set<ProjectRole> myRoles, TeamSummaryDto team,
                                boolean inPortfolio) {

    public static ProjectSummaryDto of(Project project, Set<ProjectRole> myRoles) {
        return new ProjectSummaryDto(project.getId(), project.getPkey(), project.getName(),
                project.isPrivateProject(), project.isArchived(), project.getType(), myRoles,
                TeamSummaryDto.of(project.getTeam()), project.getPortfolio() != null);
    }
}
