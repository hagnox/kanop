// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.ProjectAppDto;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectApp;
import org.tbounsiar.kanop.api.repository.ProjectAppRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.config.security.ProjectSecurity;

/**
 * Project settings > Apps: every reader of the project sees the catalogue and what is on (members also see the
 * last switch); the Product Owner and the Scrum Master switch apps on and off. Switching off deletes nothing: the app stops acting and its data
 * and settings wait for the next activation.
 */
@Service
@RequiredArgsConstructor
public class ProjectAppService {

    private final AppCatalogue catalogue;
    private final ProjectAppRepository repository;
    private final UserRepository userRepository;
    private final PlanningSupport planning;
    private final ProjectSecurity security;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<ProjectAppDto> list(Long projectId) {
        Map<String, ProjectApp> rows = repository.findByProjectId(projectId).stream()
                .collect(Collectors.toMap(ProjectApp::getAppId, Function.identity()));
        boolean member = security.isMember(projectId);
        return catalogue.all().stream().map(app -> forReader(toDto(app, rows.get(app.id())), member)).toList();
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public ProjectAppDto get(Long projectId, String appId) {
        AppDefinition app = catalogue.require(appId);
        return forReader(toDto(app, repository.findByProjectIdAndAppId(projectId, appId).orElse(null)),
                security.isMember(projectId));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public ProjectAppDto enable(Long projectId, String appId) {
        Project project = planning.lockProject(projectId);
        AppDefinition app = catalogue.require(appId);
        ProjectApp row = repository.findByProjectIdAndAppId(projectId, appId).orElseGet(() -> {
            ProjectApp created = new ProjectApp();
            created.setProject(project);
            created.setAppId(appId);
            return created;
        });
        if (!row.isEnabled()) {
            switchTo(row, true);
            app.onEnable(projectId);
        }
        return toDto(app, row);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public ProjectAppDto disable(Long projectId, String appId) {
        planning.lockProject(projectId);
        AppDefinition app = catalogue.require(appId);
        ProjectApp row = repository.findByProjectIdAndAppId(projectId, appId).orElse(null);
        if (row != null && row.isEnabled()) {
            switchTo(row, false);
            app.onDisable(projectId);
        }
        return toDto(app, row);
    }

    private static ProjectAppDto forReader(ProjectAppDto app, boolean member) {
        return member ? app : app.forOutsider();
    }

    private void switchTo(ProjectApp row, boolean enabled) {
        row.setEnabled(enabled);
        row.setUpdatedBy(userRepository.getReferenceById(CurrentUser.id()));
        repository.saveAndFlush(row);
    }

    private ProjectAppDto toDto(AppDefinition app, ProjectApp row) {
        boolean enabled = row != null && row.isEnabled();
        return new ProjectAppDto(app.id(), app.name(), app.description(), app.docsPath(), enabled, enabled,
                row == null ? null : row.getUpdatedAt(),
                row == null || row.getUpdatedBy() == null ? null : UserSummaryDto.of(row.getUpdatedBy()));
    }
}
