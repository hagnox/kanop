// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.tbounsiar.kanop.api.model.NotesTemplate;

public interface NotesTemplateRepository extends JpaRepository<NotesTemplate, Long> {

    List<NotesTemplate> findByProjectIdOrderByPositionAscIdAsc(Long projectId);

    Optional<NotesTemplate> findByIdAndProjectId(Long id, Long projectId);
}
