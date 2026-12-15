// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.support.TestClock;

class LoginThrottleTest {

    private static final String SOURCE = "203.0.113.7";

    private final TestClock clock = new TestClock();
    private LoginThrottle throttle;

    @BeforeEach
    void stopClock() {
        clock.stop();
    }

    private LoginThrottle throttle(int maxAttempts) {
        KanopProperties.Lockout lockout = new KanopProperties.Lockout(maxAttempts, 100, 100, Duration.ofMinutes(1),
                Duration.ofMinutes(5), Duration.ofHours(1), Duration.ofDays(30));
        KanopProperties.Auth auth = new KanopProperties.Auth(false, lockout, null, null, null, null, null, null);
        return new LoginThrottle(clock, new KanopProperties(auth, null, "http://localhost:8080", false, "/", null, null,
                null, null, null, null));
    }

    private void fail(String identifier) {
        try (LoginThrottle.Attempt attempt = throttle.reserve(identifier, SOURCE)) {
            attempt.failed();
        }
    }

    private long waitSeconds(String identifier) {
        try (LoginThrottle.Attempt attempt = throttle.reserve(identifier, SOURCE)) {
            return 0;
        } catch (LoginThrottledException exception) {
            return exception.getRetryAfter().toSeconds();
        }
    }

    @Test
    void theWaitDoublesAtEveryFurtherFailureUpToTheLongestDelay() {
        throttle = throttle(2);
        fail("alice");
        fail("alice");
        assertThat(waitSeconds("alice")).isEqualTo(60);
        for (long expected : new long[] {120, 240, 300, 300}) {
            clock.advance(Duration.ofSeconds(300));
            fail("alice");
            assertThat(waitSeconds("alice")).isEqualTo(expected);
        }
    }

    @Test
    void aCheckBeyondTheRoomLeftWaitsForThePendingOne() throws Exception {
        throttle = throttle(1);
        LoginThrottle.Attempt first = throttle.reserve("alice", SOURCE);
        CompletableFuture<LoginThrottle.Attempt> second = CompletableFuture.supplyAsync(
                () -> throttle.reserve("alice", SOURCE));
        assertThatThrownBy(() -> second.get(100, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);
        first.passed();
        second.get(5, TimeUnit.SECONDS).close();
    }

    @Test
    void aFailureOfThePendingCheckRefusesTheWaitingOne() {
        throttle = throttle(1);
        LoginThrottle.Attempt first = throttle.reserve("alice", SOURCE);
        CompletableFuture<LoginThrottle.Attempt> second = CompletableFuture.supplyAsync(
                () -> throttle.reserve("alice", SOURCE));
        first.failed();
        assertThatThrownBy(() -> second.get(5, TimeUnit.SECONDS)).hasCauseInstanceOf(LoginThrottledException.class);
    }

    @Test
    void aCheckEndedWithoutOutcomeIsNotCounted() {
        throttle = throttle(1);
        throttle.reserve("alice", SOURCE).close();
        assertThat(throttle.failures("alice", SOURCE)).isZero();
        assertThat(waitSeconds("alice")).isZero();
    }

    @Test
    void identifiersAreCountedAsTyped() {
        throttle = throttle(2);
        fail(" Alice ");
        fail("alice");
        assertThat(waitSeconds("ALICE")).isEqualTo(60);
        assertThat(waitSeconds("alice@example.org")).isZero();
    }

    @Test
    void forgettingAnAccountClearsItsUsernameAndEmailFromEverySource() {
        throttle = throttle(1);
        fail("alice");
        try (LoginThrottle.Attempt attempt = throttle.reserve("alice@example.org", "198.51.100.20")) {
            attempt.failed();
        }
        throttle.forget("alice", "alice@example.org");
        assertThat(waitSeconds("alice")).isZero();
        assertThat(throttle.failures("alice@example.org", "198.51.100.20")).isZero();
    }
}
