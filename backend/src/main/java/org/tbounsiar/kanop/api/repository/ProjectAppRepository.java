// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.tbounsiar.kanop.api.model.ProjectApp;

public interface ProjectAppRepository extends JpaRepository<ProjectApp, Long> {

    @EntityGraph(attributePaths = "updatedBy")
    List<ProjectApp> findByProjectId(Long projectId);

    Optional<ProjectApp> findByProjectIdAndAppId(Long projectId, String appId);

    boolean existsByProjectIdAndAppIdAndEnabledTrue(Long projectId, String appId);
}
