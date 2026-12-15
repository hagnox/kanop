// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ProjectType;
import org.tbounsiar.kanop.api.repository.ProjectRepository;

/**
 * Rejects an operation that belongs to the other project type. Called at the entry of the Scrum-only
 * and Kanban-only service methods, after the method security check, so REST and MCP share it.
 */
@Component
@RequiredArgsConstructor
public class ProjectTypeGuard {

    private final ProjectRepository projectRepository;

    public void requireScrum(Long projectId) {
        require(projectId, ProjectType.SCRUM);
    }

    public void requireKanban(Long projectId) {
        require(projectId, ProjectType.KANBAN);
    }

    public boolean isKanban(Long projectId) {
        return typeOf(projectId) == ProjectType.KANBAN;
    }

    private ProjectType typeOf(Long projectId) {
        return projectRepository.findTypeById(projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND));
    }

    private void require(Long projectId, ProjectType expected) {
        if (typeOf(projectId) != expected) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.PROJECT_TYPE_MISMATCH,
                    "This operation requires a " + expected + " project");
        }
    }
}
