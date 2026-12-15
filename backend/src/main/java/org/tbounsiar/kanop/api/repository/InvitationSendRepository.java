// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.time.Instant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.InvitationSend;

public interface InvitationSendRepository extends JpaRepository<InvitationSend, Long> {

    long countByUserIdAndSentAtAfter(Long userId, Instant since);

    @Modifying(flushAutomatically = true)
    @Query("delete from InvitationSend s where s.userId = :userId and s.sentAt <= :before")
    int deleteOlder(@Param("userId") Long userId, @Param("before") Instant before);
}
