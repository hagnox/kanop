// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.Project;

public record TeamProjectDto(Long id, String pkey, String name, boolean archived) {

    public static TeamProjectDto of(Project project) {
        return new TeamProjectDto(project.getId(), project.getPkey(), project.getName(), project.isArchived());
    }
}
