// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.endpoint;

import java.time.Clock;
import java.time.Instant;
import java.util.HexFormat;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.model.ScriptDelivery;
import org.tbounsiar.kanop.api.repository.ScriptDeliveryRepository;
import org.tbounsiar.kanop.config.security.Signatures;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;

// The bodies accepted by github-format endpoints. A GitHub signature never expires and X-GitHub-Delivery is not
// signed, so the verified MAC is the key (a captured body resent under a new delivery id is still a replay), and it
// is kept in the database, not in memory, so that a restart or another instance does not forget it.
@Component
@ConditionalOnScripting
class EndpointDeliveries {

    private final ScriptDeliveryRepository deliveries;
    private final TransactionTemplate newTransaction;
    private final Clock clock;

    EndpointDeliveries(ScriptDeliveryRepository deliveries, PlatformTransactionManager transactions, Clock clock) {
        this.deliveries = deliveries;
        this.newTransaction = new TransactionTemplate(transactions);
        this.newTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.clock = clock;
    }

    // True the first time; committed before the script runs, so a delivery whose script fails is not run again.
    boolean firstUse(String endpoint, byte[] mac) {
        // Only a digest is stored: the table never holds a signature that could be sent again.
        String digest = HexFormat.of().formatHex(Signatures.sha256(mac));
        try {
            return Boolean.TRUE.equals(newTransaction.execute(status -> {
                if (deliveries.existsByEndpointNameAndSignatureDigest(endpoint, digest)) {
                    return false;
                }
                ScriptDelivery delivery = new ScriptDelivery();
                delivery.setEndpointName(endpoint);
                delivery.setSignatureDigest(digest);
                delivery.setReceivedAt(Instant.now(clock));
                deliveries.saveAndFlush(delivery);
                return true;
            }));
        } catch (DataIntegrityViolationException exception) {
            return false;
        }
    }
}
