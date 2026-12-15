// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectType;

/** The open tasks of the current user in one project, for "My tasks". */
public record MyProjectTasksDto(Long projectId, String projectKey, String projectName, ProjectType projectType,
                                boolean archived, List<TaskDto> tasks) {

    public static MyProjectTasksDto of(Project project, List<TaskDto> tasks) {
        return new MyProjectTasksDto(project.getId(), project.getPkey(), project.getName(), project.getType(),
                project.isArchived(), tasks);
    }
}
