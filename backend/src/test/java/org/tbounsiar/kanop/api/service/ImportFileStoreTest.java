// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.nio.file.attribute.PosixFilePermissions;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.Stream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.HttpStatus;
import org.springframework.util.FileSystemUtils;
import org.springframework.util.unit.DataSize;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.service.ImportFileStore.StoredImport;
import org.tbounsiar.kanop.config.ProjectImportProperties;
import org.tbounsiar.kanop.support.TestClock;

class ImportFileStoreTest {

    private static final long OWNER = 7L;

    @TempDir
    Path root;

    private final TestClock clock = new TestClock();
    private ImportFileStore store;

    @BeforeEach
    void createStore() {
        clock.set(Instant.parse("2030-01-01T10:00:00Z"));
        store = new ImportFileStore(new ProjectImportProperties(DataSize.ofBytes(100), Duration.ofHours(1),
                Duration.ofMinutes(5), root.toString()), clock);
    }

    @AfterEach
    void stopStore() throws InterruptedException {
        store.stop();
    }

    @Test
    void keepsTheFileForItsOwnerOnly() throws IOException {
        StoredImport stored = store.save(content(100), OWNER);

        assertThat(store.get(stored.id(), OWNER).file()).hasSize(100);
        assertThat(stored.size()).isEqualTo(100);
        assertThat(stored.file().getFileName().toString()).startsWith("import-");
        assertNotFound(() -> store.get(stored.id(), 8L));
        assertNotFound(() -> store.get(UUID.randomUUID(), OWNER));
    }

    @Test
    void aNewUploadReplacesTheOwnersPreviousOne() {
        StoredImport first = store.save(content(10), OWNER);
        StoredImport other = store.save(content(10), 8L);

        StoredImport second = store.save(content(20), OWNER);

        assertThat(first.file()).doesNotExist();
        assertNotFound(() -> store.get(first.id(), OWNER));
        assertThat(store.get(second.id(), OWNER).size()).isEqualTo(20);
        assertThat(store.get(other.id(), 8L).file()).exists();
    }

    @Test
    void parallelUploadsOfOneUserLeaveOneFile() throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(8);
        try {
            CountDownLatch go = new CountDownLatch(1);
            List<Future<StoredImport>> saves = new ArrayList<>();
            for (int index = 0; index < 16; index++) {
                saves.add(pool.submit(() -> {
                    go.await();
                    return store.save(content(10), OWNER);
                }));
            }
            go.countDown();
            for (Future<StoredImport> save : saves) {
                save.get();
            }
        } finally {
            pool.shutdownNow();
        }
        assertThat(files()).hasSize(1);
    }

    @Test
    void recreatesItsFolderWhenACleanerDeletedIt() throws IOException {
        StoredImport first = store.save(content(10), OWNER);
        FileSystemUtils.deleteRecursively(first.file().getParent());

        StoredImport second = store.save(content(10), OWNER);

        assertThat(second.file()).exists();
    }

    @Test
    void neverRecreatesADeletedRoot() {
        FileSystemUtils.deleteRecursively(root.toFile());

        assertThatThrownBy(() -> store.save(content(10), OWNER))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageEndingWith("is not a directory");
        assertThat(root).doesNotExist();
    }

    @Test
    void refusesARootReplacedByALink() throws IOException {
        assumeTrue(root.getFileSystem().supportedFileAttributeViews().contains("posix"));
        Path elsewhere = Files.createTempDirectory("kanop-imports-elsewhere");
        try {
            FileSystemUtils.deleteRecursively(root);
            Files.createSymbolicLink(root, elsewhere);

            assertThatThrownBy(() -> store.save(content(10), OWNER))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageEndingWith("is not a directory");
            assertThat(elsewhere).isEmptyDirectory();
            assertThatThrownBy(() -> new ImportFileStore(new ProjectImportProperties(DataSize.ofBytes(100),
                    Duration.ofHours(1), Duration.ofMinutes(5), root.toString()), clock))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageEndingWith("is not a directory");
        } finally {
            Files.deleteIfExists(root);
            FileSystemUtils.deleteRecursively(elsewhere);
        }
    }

    @Test
    void refusesARootOthersMayWriteIntoWithoutTheStickyBit() throws IOException {
        assumeTrue(root.getFileSystem().supportedFileAttributeViews().contains("posix"));
        Path shared = Files.createDirectory(root.resolve("shared"));
        Files.setPosixFilePermissions(shared, PosixFilePermissions.fromString("rwxrwxrwx"));

        assertThatThrownBy(() -> new ImportFileStore(new ProjectImportProperties(DataSize.ofBytes(100),
                Duration.ofHours(1), Duration.ofMinutes(5), shared.toString()), clock))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageEndingWith("is writable by other accounts without the sticky bit");
        assertThat(shared).isEmptyDirectory();
    }

    @Test
    void acceptsARootOthersMayWriteIntoWithTheStickyBit() throws IOException, InterruptedException {
        assumeTrue(root.getFileSystem().supportedFileAttributeViews().contains("unix"));
        Path shared = Files.createDirectory(root.resolve("shared"));
        Files.setAttribute(shared, "unix:mode", 01777);

        ImportFileStore onShared = new ImportFileStore(new ProjectImportProperties(DataSize.ofBytes(100),
                Duration.ofHours(1), Duration.ofMinutes(5), shared.toString()), clock);
        try {
            assertThat(onShared.save(content(10), OWNER).size()).isEqualTo(10);
        } finally {
            onShared.stop();
        }
    }

    @Test
    void refusesARootThatIsNotADirectory() throws IOException {
        Path file = Files.writeString(root.resolve("not-a-folder"), "x");
        assertThatThrownBy(() -> new ImportFileStore(new ProjectImportProperties(DataSize.ofBytes(100),
                Duration.ofHours(1), Duration.ofMinutes(5), file.toString()), clock))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageEndingWith("is not a directory");
    }

    @Test
    void refusesAFileOverTheMaximumAndKeepsNothing() throws IOException {
        assertThatThrownBy(() -> store.save(content(101), OWNER))
                .isInstanceOfSatisfying(ApiRuntimeException.class, refusal -> {
                    assertThat(refusal.getStatus()).isEqualTo(HttpStatus.CONTENT_TOO_LARGE);
                    assertThat(refusal.getCode()).isEqualTo(Code.IMPORT_TOO_LARGE);
                    assertThat(refusal.getMessage()).isEqualTo("The file is larger than 100 bytes");
                });
        assertThat(files()).isEmpty();
    }

    @Test
    void refusesAnEmptyFile() throws IOException {
        assertThatThrownBy(() -> store.save(content(0), OWNER))
                .isInstanceOfSatisfying(ApiRuntimeException.class,
                        refusal -> assertThat(refusal.getCode()).isEqualTo(Code.IMPORT_CORRUPTED));
        assertThat(files()).isEmpty();
    }

    @Test
    void deleteRemovesTheFile() throws IOException {
        StoredImport stored = store.save(content(10), OWNER);
        assertNotFound(() -> store.delete(stored.id(), 8L));

        store.delete(stored.id(), OWNER);

        assertThat(stored.file()).doesNotExist();
        assertNotFound(() -> store.get(stored.id(), OWNER));
    }

    @Test
    void anImportExpiresAfterAnHour() throws IOException {
        StoredImport stored = store.save(content(10), OWNER);
        clock.advance(Duration.ofMinutes(59));
        store.deleteExpired();
        assertThat(store.get(stored.id(), OWNER).file()).exists();

        clock.advance(Duration.ofMinutes(1));
        assertNotFound(() -> store.get(stored.id(), OWNER));
        store.deleteExpired();
        assertThat(stored.file()).doesNotExist();
    }

    @Test
    void startupDeletesTheOldFoldersOfStoppedInstancesOnly() throws IOException {
        Path stale = Files.createDirectory(root.resolve("instance-old"));
        Files.writeString(stale.resolve("import-1.tmp"), "x");
        Files.setLastModifiedTime(stale, FileTime.from(clock.instant().minus(Duration.ofHours(2))));
        Path recent = Files.createDirectory(root.resolve("instance-recent"));
        Files.setLastModifiedTime(recent, FileTime.from(clock.instant().minus(Duration.ofMinutes(10))));
        Path other = Files.createDirectory(root.resolve("unrelated"));
        Files.setLastModifiedTime(other, FileTime.from(clock.instant().minus(Duration.ofHours(2))));

        store.start();

        assertThat(stale).doesNotExist();
        assertThat(recent).exists();
        assertThat(other).exists();
    }

    private static void assertNotFound(Runnable call) {
        assertThatThrownBy(call::run)
                .isInstanceOfSatisfying(ApiRuntimeException.class, refusal -> {
                    assertThat(refusal.getStatus()).isEqualTo(HttpStatus.NOT_FOUND);
                    assertThat(refusal.getCode()).isEqualTo(Code.IMPORT_NOT_FOUND);
                });
    }

    private List<Path> files() throws IOException {
        try (Stream<Path> paths = Files.walk(root)) {
            return paths.filter(Files::isRegularFile).toList();
        }
    }

    private static ByteArrayInputStream content(int size) {
        return new ByteArrayInputStream(new byte[size]);
    }
}
