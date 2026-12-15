// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Duration;
import java.util.function.Supplier;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.RetryLaterException;
import org.tbounsiar.kanop.common.Permits;
import org.tbounsiar.kanop.config.KanopProperties;

// Bounds the image decodes running at once on the node, uploads and SSO pictures together
// (kanop.images.max-concurrent-decodes). A decode waits briefly for a permit, then is refused with a retry
// delay instead of queueing without limit.
@Slf4j
@Component
public class DecodePermits {

    static final Duration RETRY_AFTER = Duration.ofSeconds(5);

    private final Permits permits;

    DecodePermits(KanopProperties properties) {
        this.permits = new Permits(properties.images().maxConcurrentDecodes(), properties.images().decodeWait());
    }

    // Runs the decode holding one permit; RetryLaterException when none frees up within the wait.
    public <T> T run(Supplier<T> decode) {
        return permits.run(decode, () -> {
            log.warn("Image decode refused: every decoder stayed busy for {}", permits.waitTime());
            return new RetryLaterException("Too many images are being processed, try again in a moment",
                    RETRY_AFTER);
        });
    }
}
