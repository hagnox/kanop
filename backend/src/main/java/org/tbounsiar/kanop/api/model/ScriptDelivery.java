// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "script_delivery")
@Getter
@Setter
public class ScriptDelivery extends BaseEntity {

    @Column(name = "endpoint_name", nullable = false, length = 64)
    private String endpointName;

    @Column(name = "signature_digest", nullable = false, length = 64)
    private String signatureDigest;

    @Column(name = "received_at", nullable = false)
    private Instant receivedAt;
}
