// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.Project;

public record PortfolioProjectDto(Long id, String pkey, String name) {

    public static PortfolioProjectDto of(Project project) {
        return new PortfolioProjectDto(project.getId(), project.getPkey(), project.getName());
    }
}
