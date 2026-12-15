// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common;

import java.time.Clock;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * In-memory token buckets by key: a key may take {@code requests} tokens per {@code period}, refilled
 * continuously. A bucket keeps the limit it was created with. Per instance only: with several Kanop instances the
 * effective limit is multiplied by their number. Beyond {@code maxKeys} keys, the full buckets are dropped.
 */
public final class TokenBuckets {

    private final Clock clock;
    private final int maxKeys;
    private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();

    public TokenBuckets(Clock clock, int maxKeys) {
        this.clock = clock;
        this.maxKeys = maxKeys;
    }

    // 0 when allowed, otherwise the seconds to wait before the next token.
    public long acquire(String key, int requests, Duration period) {
        long now = clock.millis();
        if (buckets.size() >= maxKeys) {
            buckets.values().removeIf(bucket -> bucket.isFull(now));
        }
        Bucket bucket = buckets.computeIfAbsent(key, any -> new Bucket(requests, period, now));
        return bucket.take(now);
    }

    // Like acquire, without taking a token.
    public long peek(String key) {
        Bucket bucket = buckets.get(key);
        return bucket == null ? 0 : bucket.waitFor(clock.millis());
    }

    public void clear() {
        buckets.clear();
    }

    private static final class Bucket {

        private final double capacity;
        private final double perMillis;
        private double tokens;
        private long updatedAt;

        private Bucket(int requests, Duration period, long now) {
            this.capacity = requests;
            this.perMillis = requests / (double) Math.max(1, period.toMillis());
            this.tokens = capacity;
            this.updatedAt = now;
        }

        private synchronized long take(long now) {
            refill(now);
            if (tokens >= 1) {
                tokens -= 1;
                return 0;
            }
            return Math.max(1, (long) Math.ceil((1 - tokens) / perMillis / 1000));
        }

        private synchronized long waitFor(long now) {
            refill(now);
            return tokens >= 1 ? 0 : Math.max(1, (long) Math.ceil((1 - tokens) / perMillis / 1000));
        }

        private synchronized boolean isFull(long now) {
            refill(now);
            return tokens >= capacity;
        }

        private void refill(long now) {
            tokens = Math.min(capacity, tokens + (now - updatedAt) * perMillis);
            updatedAt = now;
        }
    }
}
