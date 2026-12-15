// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.ScmRepository;

public interface ScmRepositoryRepository extends JpaRepository<ScmRepository, Long> {

    @Query("select r from ScmRepository r join fetch r.connection c where c.project.id = :projectId "
            + "order by c.name, r.fullPath, r.id")
    List<ScmRepository> findByProjectId(@Param("projectId") Long projectId);

    @Query("select r from ScmRepository r join fetch r.connection c where r.id = :id and c.project.id = :projectId")
    Optional<ScmRepository> findByIdAndProjectId(@Param("id") Long id, @Param("projectId") Long projectId);

    Optional<ScmRepository> findByConnectionIdAndFullPathIgnoreCase(Long connectionId, String fullPath);
}
