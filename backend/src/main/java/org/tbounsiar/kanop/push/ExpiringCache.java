// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.push;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.function.Predicate;

/**
 * Values loaded on demand and kept for a time to live, read and loaded from several threads. A value whose key
 * was invalidated while it was loading is returned to its caller but not kept: the load may have read the
 * database before the change that caused the invalidation.
 */
final class ExpiringCache<K, V> {

    private record Entry<V>(V value, Instant loadedAt) {
    }

    private final Duration ttl;
    private final Map<K, Entry<V>> entries = new ConcurrentHashMap<>();
    // Replaced by every invalidation of its key: a load keeps its value only while its token is still there.
    private final Map<K, Object> tokens = new ConcurrentHashMap<>();

    ExpiringCache(Duration ttl) {
        this.ttl = ttl;
    }

    V get(K key, Function<K, V> load) {
        Entry<V> entry = entries.get(key);
        Instant now = Instant.now();
        if (entry != null && entry.loadedAt().plus(ttl).isAfter(now)) {
            return entry.value();
        }
        Object token = tokens.computeIfAbsent(key, any -> new Object());
        V value = load.apply(key);
        entries.compute(key, (any, current) -> tokens.get(key) == token ? new Entry<>(value, now) : current);
        return value;
    }

    void remove(K key) {
        tokens.remove(key);
        entries.remove(key);
    }

    // Also drops the loads in flight of keys without a value yet: they may have read the state before the change.
    void removeIf(Predicate<V> test) {
        entries.forEach((key, entry) -> {
            if (test.test(entry.value())) {
                remove(key);
            }
        });
        tokens.keySet().removeIf(key -> !entries.containsKey(key));
    }

    void clear() {
        tokens.clear();
        entries.clear();
    }
}
