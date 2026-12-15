// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.internal;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.common.Hashes;
import org.tbounsiar.kanop.config.KanopProperties;

/**
 * Failed password checks, counted in memory, and the waits they impose on the next checks. The account itself is
 * never locked: tokens and single sign-on do not consult this. A check of an identifier (the username or e-mail
 * typed, never resolved to an account, so that an unknown one behaves exactly like an existing one) from a source
 * network is counted three times:
 * <ul>
 * <li>per identifier and source, always consulted;</li>
 * <li>per source and per identifier, consulted only when the identifier has not signed in from that source within
 * knownSourceTtl: the failures of other people behind a shared address, or of an attacker spread over many
 * addresses, then never keep a user out of the address they use.</li>
 * </ul>
 * A check is reserved before the password is compared and counted when it fails, so parallel guesses never go past
 * a limit: a reservation beyond the room left waits for the pending ones to end. Per instance, and bounded to
 * MAX_KEYS entries per counter, the least recently used dropped first.
 */
@Component
public class LoginThrottle {

    private static final int MAX_KEYS = 100_000;
    private static final long MAX_QUEUE_NANOS = TimeUnit.SECONDS.toNanos(5);
    private static final int MAX_DOUBLINGS = 20;
    private static final String UNKNOWN_SOURCE = "unknown";

    private final Clock clock;
    private final KanopProperties.Lockout settings;
    private final Map<String, Failures> pairs = lru();
    private final Map<String, Failures> sources = lru();
    private final Map<String, Failures> identifiers = lru();
    private final Map<String, Long> knownSources = lru();

    public LoginThrottle(Clock clock, KanopProperties properties) {
        this.clock = clock;
        this.settings = properties.auth().lockout();
    }

    /** Reserves the check of a password for identifier from source, or throws LoginThrottledException. */
    public synchronized Attempt reserve(String identifier, String source) {
        String id = key(identifier);
        String network = source == null ? UNKNOWN_SOURCE : source;
        String pairKey = pairKey(id, network);
        long deadline = System.nanoTime() + MAX_QUEUE_NANOS;
        while (true) {
            long now = clock.millis();
            List<Failures> counters = new ArrayList<>(3);
            counters.add(counter(pairs, pairKey, settings.maxAttempts(), now));
            if (!isKnown(pairKey, now)) {
                counters.add(counter(sources, network, settings.sourceMaxAttempts(), now));
                counters.add(counter(identifiers, id, settings.accountMaxAttempts(), now));
            }
            long blocked = counters.stream().mapToLong(counter -> counter.blockedFor(now)).max().orElse(0);
            if (blocked > 0) {
                throw throttled(blocked);
            }
            if (counters.stream().allMatch(Failures::hasRoom)) {
                counters.forEach(counter -> counter.pending++);
                return new Attempt(this, pairKey, counters);
            }
            long remaining = deadline - System.nanoTime();
            if (remaining <= 0) {
                throw throttled(settings.initialDelay().toMillis());
            }
            try {
                TimeUnit.NANOSECONDS.timedWait(this, remaining);
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
                throw throttled(settings.initialDelay().toMillis());
            }
        }
    }

    /** A new password: the failures of its username and e-mail no longer count, from any source. */
    public synchronized void forget(String... accountIdentifiers) {
        for (String identifier : accountIdentifiers) {
            String id = key(identifier);
            identifiers.remove(id);
            pairs.keySet().removeIf(pairKey -> pairKey.startsWith(id + "@"));
        }
    }

    /** The failures counted for identifier from source. */
    public synchronized int failures(String identifier, String source) {
        Failures pair = pairs.get(pairKey(key(identifier), source == null ? UNKNOWN_SOURCE : source));
        return pair == null ? 0 : pair.count;
    }

    public synchronized void clear() {
        pairs.clear();
        sources.clear();
        identifiers.clear();
        knownSources.clear();
    }

    private synchronized void end(Attempt attempt, Outcome outcome) {
        long now = clock.millis();
        for (Failures counter : attempt.counters) {
            counter.pending--;
            if (outcome == Outcome.FAILED) {
                counter.fail(now, settings);
            }
        }
        if (outcome == Outcome.PASSED) {
            Failures pair = attempt.counters.getFirst();
            pair.count = 0;
            pair.blockedUntil = 0;
            knownSources.put(attempt.pairKey, now);
        }
        notifyAll();
    }

    private boolean isKnown(String pairKey, long now) {
        Long signedInAt = knownSources.get(pairKey);
        return signedInAt != null && now - signedInAt < settings.knownSourceTtl().toMillis();
    }

    private Failures counter(Map<String, Failures> counters, String key, int limit, long now) {
        Failures counter = counters.computeIfAbsent(key, any -> new Failures(limit));
        counter.forgetIfQuiet(now, settings.resetAfter().toMillis());
        return counter;
    }

    // Hashed: the identifier field sometimes receives a password typed in the wrong field.
    private static String key(String identifier) {
        return Hashes.sha256Hex(LoginAccounts.normalize(identifier).getBytes(StandardCharsets.UTF_8));
    }

    private static String pairKey(String id, String source) {
        return id + "@" + source;
    }

    private static LoginThrottledException throttled(long millis) {
        return new LoginThrottledException(Duration.ofSeconds(Math.max(1, (millis + 999) / 1000)));
    }

    private static <V> Map<String, V> lru() {
        return new LinkedHashMap<>(16, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, V> eldest) {
                return size() > MAX_KEYS;
            }
        };
    }

    private enum Outcome {
        PASSED, FAILED, NONE
    }

    /**
     * One reserved check. passed() when the password matched, failed() when it did not; closing it without either
     * gives the reservation back uncounted, as when the check could not be made.
     */
    public static final class Attempt implements AutoCloseable {

        private final LoginThrottle throttle;
        private final String pairKey;
        private final List<Failures> counters;
        private boolean ended;

        private Attempt(LoginThrottle throttle, String pairKey, List<Failures> counters) {
            this.throttle = throttle;
            this.pairKey = pairKey;
            this.counters = counters;
        }

        public void passed() {
            end(Outcome.PASSED);
        }

        public void failed() {
            end(Outcome.FAILED);
        }

        @Override
        public void close() {
            end(Outcome.NONE);
        }

        private void end(Outcome outcome) {
            if (!ended) {
                ended = true;
                throttle.end(this, outcome);
            }
        }
    }

    // At the limit the source waits initialDelay, doubled at every further failure up to duration; between two
    // waits one check at a time is allowed. pending counts the reserved checks not ended yet.
    private static final class Failures {

        private final int limit;
        private int count;
        private int pending;
        private long blockedUntil;
        private long lastFailureAt;

        private Failures(int limit) {
            this.limit = limit;
        }

        private void forgetIfQuiet(long now, long resetAfter) {
            if (count > 0 && pending == 0 && now >= blockedUntil && now - lastFailureAt >= resetAfter) {
                count = 0;
                blockedUntil = 0;
            }
        }

        private long blockedFor(long now) {
            return Math.max(0, blockedUntil - now);
        }

        private boolean hasRoom() {
            int allowed = count < limit ? limit - count : 1;
            return pending < allowed;
        }

        private void fail(long now, KanopProperties.Lockout settings) {
            count++;
            lastFailureAt = now;
            if (count >= limit) {
                long delay = settings.initialDelay().toMillis() << Math.min(count - limit, MAX_DOUBLINGS);
                blockedUntil = now + Math.min(delay, settings.duration().toMillis());
            }
        }
    }
}
