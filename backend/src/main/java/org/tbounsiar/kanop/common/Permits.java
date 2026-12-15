// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common;

import java.time.Duration;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

// A fixed number of slots for costly work on this node. A caller waits briefly for a slot, then gives
// up instead of queueing without limit.
public final class Permits {

    private final Semaphore semaphore;
    private final Duration wait;

    public Permits(int count, Duration wait) {
        this.semaphore = new Semaphore(count, true);
        this.wait = wait;
    }

    // Runs work holding one slot; throws busy's exception when none frees up within the wait.
    public <T> T run(Supplier<T> work, Supplier<? extends RuntimeException> busy) {
        if (!acquire()) {
            throw busy.get();
        }
        try {
            return work.get();
        } finally {
            semaphore.release();
        }
    }

    public Duration waitTime() {
        return wait;
    }

    private boolean acquire() {
        try {
            return semaphore.tryAcquire(wait.toNanos(), TimeUnit.NANOSECONDS);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            return false;
        }
    }
}
