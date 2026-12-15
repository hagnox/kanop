// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.ScmDelivery;
import org.tbounsiar.kanop.api.model.ScmDeliveryStatus;

public interface ScmDeliveryRepository extends JpaRepository<ScmDelivery, Long> {

    boolean existsByConnectionIdAndDeliveryId(Long connectionId, String deliveryId);

    @Query("select d.id from ScmDelivery d where d.status = org.tbounsiar.kanop.api.model.ScmDeliveryStatus.PENDING "
            + "order by d.id")
    List<Long> findPending(Limit limit);

    @Modifying
    @Query("update ScmDelivery d set d.status = org.tbounsiar.kanop.api.model.ScmDeliveryStatus.RUNNING, "
            + "d.attempts = d.attempts + 1, d.lockedAt = :now, d.version = d.version + 1 "
            + "where d.id = :id and d.status = org.tbounsiar.kanop.api.model.ScmDeliveryStatus.PENDING")
    int claim(@Param("id") Long id, @Param("now") Instant now);

    @Modifying
    @Query("update ScmDelivery d set d.status = org.tbounsiar.kanop.api.model.ScmDeliveryStatus.PENDING, "
            + "d.lockedAt = null, d.version = d.version + 1 "
            + "where d.status = org.tbounsiar.kanop.api.model.ScmDeliveryStatus.RUNNING and d.lockedAt < :staleBefore")
    int releaseStale(@Param("staleBefore") Instant staleBefore);

    @Modifying
    @Query("update ScmDelivery d set d.payload = null, d.lastError = null, d.version = d.version + 1 "
            + "where d.receivedAt < :before and d.status in :statuses "
            + "and (d.payload is not null or d.lastError is not null)")
    int clearPayloadsReceivedBefore(@Param("before") Instant before,
                                    @Param("statuses") List<ScmDeliveryStatus> statuses);

    @Modifying
    @Query("delete from ScmDelivery d where d.receivedAt < :before and d.status in :statuses")
    int deleteReceivedBefore(@Param("before") Instant before,
                             @Param("statuses") List<ScmDeliveryStatus> statuses);
}
