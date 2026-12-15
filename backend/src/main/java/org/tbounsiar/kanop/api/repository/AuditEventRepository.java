// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.AuditEvent;

public interface AuditEventRepository extends JpaRepository<AuditEvent, Long>, JpaSpecificationExecutor<AuditEvent> {

    @Query("select e.id from AuditEvent e where e.occurredAt < :before order by e.id")
    List<Long> findIdsOlderThan(@Param("before") Instant before, Pageable page);

    @Modifying
    @Query("delete from AuditEvent e where e.id in :ids")
    int deleteByIds(@Param("ids") List<Long> ids);
}
