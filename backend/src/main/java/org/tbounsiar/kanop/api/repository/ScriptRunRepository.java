// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.ScriptKind;
import org.tbounsiar.kanop.api.model.ScriptRun;
import org.tbounsiar.kanop.api.model.ScriptRunStatus;

public interface ScriptRunRepository extends JpaRepository<ScriptRun, Long> {

    List<ScriptRun> findByKindAndNameOrderById(ScriptKind kind, String name);

    @Query("select r from ScriptRun r where (:kind is null or r.kind = :kind) and (:name is null or r.name = :name) "
            + "and (:status is null or r.status = :status) order by r.startedAt desc, r.id desc")
    Page<ScriptRun> search(@Param("kind") ScriptKind kind, @Param("name") String name,
                           @Param("status") ScriptRunStatus status, Pageable pageable);

    @Modifying
    @Query("delete from ScriptRun r where r.startedAt < :before")
    int deleteStartedBefore(@Param("before") Instant before);
}
