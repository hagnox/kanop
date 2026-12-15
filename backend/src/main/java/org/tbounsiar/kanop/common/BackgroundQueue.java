// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common;

import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * One daemon thread running jobs in order, off the request thread, with a bounded queue: a full queue
 * drops the job instead of piling up. {@link #awaitIdle} lets shutdown and tests wait for the queue.
 */
public final class BackgroundQueue {

    private final AtomicInteger pending = new AtomicInteger();
    private final ThreadPoolExecutor executor;

    public BackgroundQueue(String name, int capacity) {
        this.executor = new ThreadPoolExecutor(1, 1, 0, TimeUnit.MILLISECONDS, new LinkedBlockingQueue<>(capacity),
                Thread.ofPlatform().name(name + "-", 0).daemon().factory());
    }

    // false when the queue is full and the job was dropped.
    public boolean submit(Runnable job) {
        pending.incrementAndGet();
        try {
            executor.execute(() -> {
                try {
                    job.run();
                } finally {
                    pending.decrementAndGet();
                }
            });
            return true;
        } catch (RejectedExecutionException exception) {
            pending.decrementAndGet();
            return false;
        }
    }

    public boolean awaitIdle(Duration timeout) {
        Instant deadline = Instant.now().plus(timeout);
        while (pending.get() > 0 && Instant.now().isBefore(deadline)) {
            try {
                Thread.sleep(10);
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
                break;
            }
        }
        return pending.get() == 0;
    }

    public void shutdown(Duration grace) {
        awaitIdle(grace);
        executor.shutdownNow();
    }
}
