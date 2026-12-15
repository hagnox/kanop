// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.SprintFlow;

public interface SprintFlowRepository extends JpaRepository<SprintFlow, Long> {

    Optional<SprintFlow> findBySprintIdAndKind(Long sprintId, SprintFlow.Kind kind);

    @Query("select f from SprintFlow f where f.sprint.release.project.id = :projectId order by f.takenAt, f.id")
    List<SprintFlow> findByProject(@Param("projectId") Long projectId);
}
