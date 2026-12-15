// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.endpoint;

import java.time.Clock;
import java.time.Duration;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.common.TokenBuckets;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;
import org.tbounsiar.kanop.scripting.config.EndpointDefinition.RateLimit;

// In-memory token buckets per endpoint and caller. Per instance only: with several Kanop instances
// the effective limit is multiplied by their number.
@Component
@ConditionalOnScripting
public class EndpointRateLimiter {

    private static final int MAX_BUCKETS = 10_000;

    private final TokenBuckets buckets;

    public EndpointRateLimiter(Clock clock) {
        this.buckets = new TokenBuckets(clock, MAX_BUCKETS);
    }

    // 0 when allowed, otherwise the seconds to wait before the next token.
    long acquire(String endpoint, String caller, RateLimit limit) {
        if (limit == null) {
            return 0;
        }
        return buckets.acquire(key(endpoint, caller), limit.requests(), Duration.ofSeconds(limit.perSeconds()));
    }

    // Like acquire, without taking a token.
    long peek(String endpoint, String caller) {
        return buckets.peek(key(endpoint, caller));
    }

    public void clear() {
        buckets.clear();
    }

    private static String key(String endpoint, String caller) {
        return endpoint + "\n" + caller;
    }
}
