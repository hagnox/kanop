// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.time.Instant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.ScriptDelivery;

public interface ScriptDeliveryRepository extends JpaRepository<ScriptDelivery, Long> {

    boolean existsByEndpointNameAndSignatureDigest(String endpointName, String signatureDigest);

    @Modifying
    @Query("delete from ScriptDelivery d where d.receivedAt < :before")
    int deleteReceivedBefore(@Param("before") Instant before);
}
