// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.tbounsiar.kanop.api.model.ScmConnection;

public interface ScmConnectionRepository extends JpaRepository<ScmConnection, Long> {

    List<ScmConnection> findByProjectIdOrderByNameAscIdAsc(Long projectId);

    Optional<ScmConnection> findByIdAndProjectId(Long id, Long projectId);

    boolean existsByProjectIdAndNameIgnoreCase(Long projectId, String name);

    @EntityGraph(attributePaths = "project")
    Optional<ScmConnection> findWithProjectById(Long id);

    @EntityGraph(attributePaths = "project")
    List<ScmConnection> findByProjectArchivedFalse();
}
