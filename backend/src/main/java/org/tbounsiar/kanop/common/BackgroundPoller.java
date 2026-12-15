// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common;

import java.time.Duration;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import lombok.extern.slf4j.Slf4j;

/**
 * One daemon thread running a task at a fixed delay and on demand. Wake-ups arriving while one is
 * already queued are merged, so a burst of commits triggers a single extra run.
 */
@Slf4j
public final class BackgroundPoller {

    private final String name;
    private final Runnable task;
    private final ScheduledExecutorService executor;
    private final AtomicBoolean wakeUpQueued = new AtomicBoolean();

    public BackgroundPoller(String name, Runnable task) {
        this.name = name;
        this.task = task;
        this.executor = Executors.newSingleThreadScheduledExecutor(runnable -> {
            Thread thread = new Thread(runnable, name);
            thread.setDaemon(true);
            return thread;
        });
    }

    public void start(Duration interval) {
        long millis = interval.toMillis();
        executor.scheduleWithFixedDelay(this::safeRun, millis, millis, TimeUnit.MILLISECONDS);
    }

    public void wakeUp() {
        if (wakeUpQueued.compareAndSet(false, true)) {
            executor.execute(() -> {
                wakeUpQueued.set(false);
                safeRun();
            });
        }
    }

    public void stop() throws InterruptedException {
        executor.shutdownNow();
        executor.awaitTermination(5, TimeUnit.SECONDS);
    }

    private void safeRun() {
        // An exception escaping a scheduled task cancels the schedule for good: only a VM error may stop it.
        try {
            task.run();
        } catch (VirtualMachineError error) {
            throw error;
        } catch (Throwable throwable) {
            log.warn("{} poll failed: {}", name, throwable.getClass().getSimpleName());
        }
    }
}
