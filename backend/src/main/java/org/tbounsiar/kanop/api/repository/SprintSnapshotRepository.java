// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.SprintSnapshot;

public interface SprintSnapshotRepository extends JpaRepository<SprintSnapshot, Long> {

    Optional<SprintSnapshot> findBySprintIdAndSnapshotDate(Long sprintId, LocalDate snapshotDate);

    List<SprintSnapshot> findBySprintIdOrderBySnapshotDate(Long sprintId);

    @Query("""
            select s from SprintSnapshot s
            where s.sprint.id in :sprintIds and s.snapshotDate = (
                select max(o.snapshotDate) from SprintSnapshot o where o.sprint.id = s.sprint.id)
            """)
    List<SprintSnapshot> findLatestBySprintIds(@Param("sprintIds") Collection<Long> sprintIds);
}
