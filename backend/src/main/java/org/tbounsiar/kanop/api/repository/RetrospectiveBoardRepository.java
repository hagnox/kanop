// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.RetrospectiveBoard;

public interface RetrospectiveBoardRepository extends JpaRepository<RetrospectiveBoard, Long> {

    @Query("select b from RetrospectiveBoard b join fetch b.sprint where b.project.id = :projectId"
            + " order by b.createdAt, b.id")
    List<RetrospectiveBoard> findByProject(@Param("projectId") Long projectId);

    Optional<RetrospectiveBoard> findByIdAndProjectId(Long id, Long projectId);

    boolean existsBySprintId(Long sprintId);

    // Serializes the writes of one board: the vote limit is counted under this lock.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select b from RetrospectiveBoard b where b.id = :id and b.project.id = :projectId")
    Optional<RetrospectiveBoard> findForUpdate(@Param("id") Long id, @Param("projectId") Long projectId);
}
