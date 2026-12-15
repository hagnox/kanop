// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.config;

import java.io.IOException;
import java.nio.file.ClosedWatchServiceException;
import java.nio.file.FileSystems;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardWatchEventKinds;
import java.nio.file.WatchKey;
import java.nio.file.WatchService;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.Stream;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.service.ActiveMappings;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.config.KanopProperties.Scripting.Reload;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;

// Current snapshot of the config folder, replaced as a whole on reload so a run always sees one
// consistent version of the files.
@Slf4j
@Component
@ConditionalOnScripting
public class ScriptRegistry implements DisposableBean, ActiveMappings {

    private static final long DEBOUNCE_MS = 500;

    private final ConfigLoader loader;
    private final KanopProperties properties;
    private final ApplicationEventPublisher events;
    private final AtomicReference<RegistrySnapshot> current;
    private volatile Thread watcher;

    public ScriptRegistry(ConfigLoader loader, KanopProperties properties, ApplicationEventPublisher events) {
        this.loader = loader;
        this.properties = properties;
        this.events = events;
        this.current = new AtomicReference<>(RegistrySnapshot.empty(GlobalSettings.empty(null),
                List.of(), Instant.now()));
    }

    public RegistrySnapshot snapshot() {
        return current.get();
    }

    @Override
    public boolean isActive(String name) {
        return name != null && current.get().mappings().containsKey(name);
    }

    public synchronized RegistrySnapshot reload() {
        RegistrySnapshot snapshot = loader.load(current.get());
        current.set(snapshot);
        log.info("Scripting config loaded: {} hook(s), {} endpoint(s), {} schedule(s), {} mapping(s), {} file error(s)",
                snapshot.hooks().size(), snapshot.endpoints().size(), snapshot.schedules().size(),
                snapshot.mappings().size(),
                snapshot.files().stream().filter(file -> file.status() == ConfigFileStatus.Status.ERROR).count());
        events.publishEvent(new RegistryReloadedEvent(snapshot));
        return snapshot;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void start() {
        reload();
        if (properties.scripting().reload() == Reload.WATCH) {
            Thread thread = new Thread(this::watch, "kanop-script-watch");
            thread.setDaemon(true);
            watcher = thread;
            thread.start();
        }
    }

    // A failed reload or registration (a folder removed while it is walked, a listener failing) is
    // logged and the watch goes on: only stopping the application ends it.
    private void watch() {
        Path root = Path.of(properties.scripting().dir()).toAbsolutePath();
        try (WatchService service = FileSystems.getDefault().newWatchService()) {
            registerQuietly(service, root);
            while (!Thread.currentThread().isInterrupted()) {
                WatchKey key = service.take();
                // Let editors finish writing, then reload once for the whole burst of changes.
                Thread.sleep(DEBOUNCE_MS);
                drain(key);
                for (WatchKey other = service.poll(); other != null; other = service.poll()) {
                    drain(other);
                }
                registerQuietly(service, root);
                try {
                    reload();
                } catch (RuntimeException exception) {
                    log.warn("Scripting config reload failed, the previous version stays in use: {}",
                            exception.getClass().getSimpleName());
                }
            }
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
        } catch (IOException | ClosedWatchServiceException exception) {
            log.warn("Scripting config watch stopped: {}", exception.getClass().getSimpleName());
        }
    }

    private static void registerQuietly(WatchService service, Path root) {
        try {
            register(service, root);
        } catch (IOException | RuntimeException exception) {
            log.warn("Scripting config folder not watched completely: {}", exception.getClass().getSimpleName());
        }
    }

    private static void drain(WatchKey key) {
        key.pollEvents();
        key.reset();
    }

    private static void register(WatchService service, Path root) throws IOException {
        if (!Files.isDirectory(root)) {
            return;
        }
        try (Stream<Path> dirs = Files.walk(root)) {
            for (Path dir : dirs.filter(path -> Files.isDirectory(path, LinkOption.NOFOLLOW_LINKS)).toList()) {
                dir.register(service, StandardWatchEventKinds.ENTRY_CREATE, StandardWatchEventKinds.ENTRY_DELETE,
                        StandardWatchEventKinds.ENTRY_MODIFY);
            }
        }
    }

    @Override
    public void destroy() throws InterruptedException {
        Thread thread = watcher;
        if (thread != null) {
            thread.interrupt();
            thread.join(TimeUnit.SECONDS.toMillis(2));
        }
    }
}
