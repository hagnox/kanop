// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.tbounsiar.kanop.api.model.StoryTemplate;

public interface StoryTemplateRepository extends JpaRepository<StoryTemplate, Long> {

    List<StoryTemplate> findByProjectIdOrderByPositionAscIdAsc(Long projectId);

    Optional<StoryTemplate> findByIdAndProjectId(Long id, Long projectId);
}
