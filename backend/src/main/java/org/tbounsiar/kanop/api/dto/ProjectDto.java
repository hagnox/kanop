// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import org.tbounsiar.kanop.api.model.PlanningPokerType;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.ProjectType;

public record ProjectDto(Long id, String pkey, String name, String description, LocalDate startDate,
                         LocalDate endDate, boolean privateProject, boolean archived,
                         ProjectType type, PlanningPokerType planningPoker, UserSummaryDto owner, Set<ProjectRole> myRoles,
                         boolean owned, TeamSummaryDto team, List<EnabledAppDto> apps) {

    // apps: the apps enabled in the project.
    public static ProjectDto of(Project project, Set<ProjectRole> myRoles, boolean owned, List<EnabledAppDto> apps) {
        return unviewed(project, apps).withViewer(myRoles, owned);
    }

    /** Every enabled app and no viewer yet: the base of the per-reader views of the change events. */
    public static ProjectDto unviewed(Project project, List<EnabledAppDto> apps) {
        return new ProjectDto(project.getId(), project.getPkey(), project.getName(), project.getDescription(),
                project.getStartDate(), project.getEndDate(), project.isPrivateProject(), project.isArchived(),
                project.getType(), project.getPlanningPoker(), UserSummaryDto.of(project.getOwner()), Set.of(), false,
                TeamSummaryDto.of(project.getTeam()), List.copyOf(apps));
    }

    public ProjectDto withViewer(Set<ProjectRole> viewerRoles, boolean viewerOwns) {
        return new ProjectDto(id, pkey, name, description, startDate, endDate, privateProject, archived, type,
                planningPoker, owner, viewerRoles, viewerOwns, team, apps);
    }
}
