// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.tbounsiar.kanop.api.model.ProjectScmSettings;

public interface ProjectScmSettingsRepository extends JpaRepository<ProjectScmSettings, Long> {

    Optional<ProjectScmSettings> findByProjectId(Long projectId);
}
