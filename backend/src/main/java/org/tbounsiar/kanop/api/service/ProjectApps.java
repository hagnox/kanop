// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.EnabledAppDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ProjectApp;
import org.tbounsiar.kanop.api.repository.ProjectAppRepository;

/**
 * The one answer to "does app X act in project P": the project enabled it. No security annotation: an internal
 * check for every caller (services, forge deliveries, scheduled work).
 */
@Component
@RequiredArgsConstructor
public class ProjectApps {

    private final AppCatalogue catalogue;
    private final ProjectAppRepository repository;

    @Transactional(readOnly = true)
    public boolean isActive(Long projectId, String appId) {
        catalogue.require(appId);
        return switchedOn(projectId, appId);
    }

    /** Refuses a write that only makes sense while the app acts: 409 APP_DISABLED. */
    @Transactional(readOnly = true)
    public void requireActive(Long projectId, String appId) {
        if (!isActive(projectId, appId)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.APP_DISABLED,
                    "The app " + appId + " is disabled in this project: a Product Owner or Scrum Master enables it"
                            + " in Project settings > Apps");
        }
    }

    /** The catalogue apps enabled in the project, in catalogue order, for the project's own view. */
    @Transactional(readOnly = true)
    public List<EnabledAppDto> enabled(Long projectId) {
        Set<String> on = repository.findByProjectId(projectId).stream().filter(ProjectApp::isEnabled)
                .map(ProjectApp::getAppId).collect(Collectors.toSet());
        return catalogue.all().stream().filter(app -> on.contains(app.id()))
                .map(app -> new EnabledAppDto(app.id(), true)).toList();
    }

    private boolean switchedOn(Long projectId, String appId) {
        return repository.existsByProjectIdAndAppIdAndEnabledTrue(projectId, appId);
    }
}
