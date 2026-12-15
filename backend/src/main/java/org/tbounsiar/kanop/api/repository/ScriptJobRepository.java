// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import org.springframework.data.domain.Limit;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.ScriptJob;
import org.tbounsiar.kanop.api.model.ScriptJobStatus;

public interface ScriptJobRepository extends JpaRepository<ScriptJob, Long> {

    // excludedProjects: projects whose jobs must wait (never empty: JPQL has no empty "not in").
    @Query("select j.id as id, j.projectId as projectId from ScriptJob j where j.status in :statuses "
            + "and j.nextAttemptAt <= :now and (j.projectId is null or j.projectId not in :excludedProjects) "
            + "order by j.nextAttemptAt, j.id")
    List<DueJob> findDue(@Param("statuses") Collection<ScriptJobStatus> statuses, @Param("now") Instant now,
                         @Param("excludedProjects") Collection<Long> excludedProjects, Limit limit);

    @Query("select j.projectId as projectId, count(j) as running from ScriptJob j "
            + "where j.status = org.tbounsiar.kanop.api.model.ScriptJobStatus.RUNNING and j.projectId is not null "
            + "group by j.projectId")
    List<ProjectLoad> countRunningPerProject();

    @Modifying
    @Query("update ScriptJob j set j.status = org.tbounsiar.kanop.api.model.ScriptJobStatus.RUNNING, "
            + "j.attempts = j.attempts + 1, j.lockedAt = :now, j.version = j.version + 1 "
            + "where j.id = :id and j.status in :statuses and j.nextAttemptAt <= :now")
    int claim(@Param("id") Long id, @Param("statuses") Collection<ScriptJobStatus> statuses, @Param("now") Instant now);

    @Modifying
    @Query("update ScriptJob j set j.status = org.tbounsiar.kanop.api.model.ScriptJobStatus.FAILED, "
            + "j.nextAttemptAt = :now, j.lockedAt = null, j.version = j.version + 1 "
            + "where j.status = org.tbounsiar.kanop.api.model.ScriptJobStatus.RUNNING and j.lockedAt < :staleBefore")
    int releaseStale(@Param("staleBefore") Instant staleBefore, @Param("now") Instant now);

    @Modifying
    // Finished jobs only: DONE, or DEAD (given up). Pending and retrying jobs are kept whatever their age.
    @Query("delete from ScriptJob j where j.status in (org.tbounsiar.kanop.api.model.ScriptJobStatus.DONE, "
            + "org.tbounsiar.kanop.api.model.ScriptJobStatus.DEAD) and j.updatedAt < :before")
    int deleteFinishedBefore(@Param("before") Instant before);

    List<ScriptJob> findByHookNameOrderById(String hookName);

    @Modifying
    @Query("update ScriptJob j set j.status = org.tbounsiar.kanop.api.model.ScriptJobStatus.PENDING, "
            + "j.attempts = 0, j.nextAttemptAt = :now, j.lockedAt = null, j.version = j.version + 1 "
            + "where j.id = :id and j.status in :statuses")
    int requeue(@Param("id") Long id, @Param("statuses") Collection<ScriptJobStatus> statuses,
                @Param("now") Instant now);

    @Query("select j from ScriptJob j where :status is null or j.status = :status order by j.id desc")
    Page<ScriptJob> search(@Param("status") ScriptJobStatus status, Pageable pageable);

    interface DueJob {
        Long getId();

        Long getProjectId();
    }

    interface ProjectLoad {
        Long getProjectId();

        long getRunning();
    }
}
