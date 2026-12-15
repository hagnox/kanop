// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.config;

import static org.junit.jupiter.api.Assertions.fail;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.BooleanSupplier;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.config.KanopProperties.Scripting;
import org.tbounsiar.kanop.config.KanopProperties.Scripting.Reload;

class ScriptRegistryWatchTest {

    private static final Duration WAIT = Duration.ofSeconds(15);

    @TempDir
    Path dir;

    @Test
    void keepsWatchingAfterAReloadFails() throws Exception {
        ConfigLoader loader = mock(ConfigLoader.class);
        RegistrySnapshot snapshot = RegistrySnapshot.empty(GlobalSettings.empty(null), List.of(), Instant.now());
        AtomicInteger loads = new AtomicInteger();
        when(loader.load(any())).thenAnswer(invocation -> {
            if (loads.incrementAndGet() == 2) {
                throw new IllegalStateException("a reload listener failed");
            }
            return snapshot;
        });
        ScriptRegistry registry = new ScriptRegistry(loader, properties(), event -> {
        });
        registry.start();
        try {
            changeUntil(() -> loads.get() >= 2, "the failing reload");
            changeUntil(() -> loads.get() >= 3, "a reload after the failure");
        } finally {
            registry.destroy();
        }
    }

    private KanopProperties properties() {
        Scripting scripting = new Scripting(dir.toString(), Reload.WATCH, null, 30, 90, Duration.ofSeconds(2), 20, 4, 1);
        return new KanopProperties(null, null, null, false, "/", null, null, scripting, null, null, null);
    }

    // Writes a new file every second until the condition holds: the watcher thread may not have
    // registered the folder yet when the first file is written.
    private void changeUntil(BooleanSupplier condition, String what) throws Exception {
        Instant deadline = Instant.now().plus(WAIT);
        Instant nextChange = Instant.EPOCH;
        int file = 0;
        while (Instant.now().isBefore(deadline)) {
            if (condition.getAsBoolean()) {
                return;
            }
            if (Instant.now().isAfter(nextChange)) {
                Files.writeString(dir.resolve("change-" + file++ + ".json"), "{}");
                nextChange = Instant.now().plusSeconds(1);
            }
            Thread.sleep(50);
        }
        fail("timed out waiting for " + what);
    }
}
