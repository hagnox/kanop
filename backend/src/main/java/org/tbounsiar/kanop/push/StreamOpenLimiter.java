// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.push;

import java.time.Clock;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.common.TokenBuckets;
import org.tbounsiar.kanop.config.KanopProperties;

/**
 * At most {@code kanop.push.max-opens-per-user} stream opens per user and {@code kanop.push.opens-period},
 * refilled continuously. The per-user stream cap closes the oldest stream instead of refusing the new one, and
 * an open with a last event id replays up to the outbox bounds: without this limit a user reopening in a loop
 * would keep the node replaying.
 */
@Component
public class StreamOpenLimiter {

    private static final int MAX_USERS = 10_000;

    private final TokenBuckets buckets;
    private final KanopProperties.Push properties;

    StreamOpenLimiter(Clock clock, KanopProperties properties) {
        this.buckets = new TokenBuckets(clock, MAX_USERS);
        this.properties = properties.push();
    }

    void acquire(Long userId) {
        if (buckets.acquire(String.valueOf(userId), properties.maxOpensPerUser(), properties.opensPeriod()) > 0) {
            throw new ApiRuntimeException(HttpStatus.TOO_MANY_REQUESTS, Code.RATE_LIMITED,
                    "Too many event streams opened");
        }
    }

    public void clear() {
        buckets.clear();
    }
}
