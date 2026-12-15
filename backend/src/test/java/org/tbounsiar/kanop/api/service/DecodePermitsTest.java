// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.exception.RetryLaterException;
import org.tbounsiar.kanop.config.KanopProperties;

class DecodePermitsTest {

    private final DecodePermits permits = new DecodePermits(new KanopProperties(null, null, null, false, "/", null, null,
            null, null, null, new KanopProperties.Images(1, Duration.ofMillis(50))));

    @Test
    void refusesWithARetryDelayWhileEveryPermitIsTaken() throws Exception {
        CountDownLatch held = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        CompletableFuture<Boolean> holder = CompletableFuture.supplyAsync(() -> permits.run(() -> {
            held.countDown();
            return await(release);
        }));
        assertThat(held.await(5, TimeUnit.SECONDS)).isTrue();

        assertThatThrownBy(() -> permits.run(() -> "decoded"))
                .isInstanceOfSatisfying(RetryLaterException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
                    assertThat(exception.getCode()).isEqualTo(Code.TEMPORARILY_UNAVAILABLE);
                    assertThat(exception.getRetryAfter()).isEqualTo(Duration.ofSeconds(5));
                });

        release.countDown();
        assertThat(holder.get(5, TimeUnit.SECONDS)).isTrue();
        assertThat(permits.run(() -> "decoded")).isEqualTo("decoded");
    }

    @Test
    void releasesThePermitWhenTheDecodeFails() {
        assertThatThrownBy(() -> permits.run(() -> {
            throw new IllegalStateException("broken");
        })).isInstanceOf(IllegalStateException.class);

        assertThat(permits.run(() -> "decoded")).isEqualTo("decoded");
    }

    private static boolean await(CountDownLatch latch) {
        try {
            return latch.await(5, TimeUnit.SECONDS);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            return false;
        }
    }
}
