// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.attribute.FileAttribute;
import java.nio.file.attribute.FileTime;
import java.nio.file.attribute.PosixFilePermission;
import java.nio.file.attribute.PosixFilePermissions;
import java.nio.file.attribute.UserPrincipal;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Stream;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.util.FileSystemUtils;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.common.BackgroundPoller;
import org.tbounsiar.kanop.config.ProjectImportProperties;

/**
 * Files uploaded for a project import, kept between the preview and the creation of the project. Each file belongs
 * to the user who sent it: another user's id answers as unknown. A file is deleted when the import is created or
 * cancelled, or once it has waited longer than the expiry. The file name is random, never the client's.
 * Every application instance writes into a folder of its own below the configured one and touches it at every
 * cleanup round; folders left by a stopped instance are deleted at startup once untouched for longer than the expiry.
 */
@Slf4j
@Service
public class ImportFileStore {

    /** An uploaded file; {@code size} in bytes. */
    public record StoredImport(UUID id, Long ownerId, Path file, long size, Instant createdAt) {
    }

    private static final String INSTANCE_PREFIX = "instance-";
    private static final Set<PosixFilePermission> OWNER_ONLY = PosixFilePermissions.fromString("rwx------");
    private static final int STICKY_BIT = 01000;

    private final ProjectImportProperties settings;
    private final Clock clock;
    private final Path root;
    private final Path folder;
    /** Owner of the instance folder, compared on POSIX file systems only; null elsewhere (FAT, exFAT, SMB). */
    private final UserPrincipal account;
    private final Map<UUID, StoredImport> imports = new ConcurrentHashMap<>();
    private final BackgroundPoller cleaner = new BackgroundPoller("kanop-import-cleanup", this::cleanUp);

    public ImportFileStore(ProjectImportProperties settings, Clock clock) {
        this.settings = settings;
        this.clock = clock;
        String configured = settings.folder();
        this.root = configured == null || configured.isBlank()
                ? Path.of(System.getProperty("java.io.tmpdir"), "kanop-imports")
                : Path.of(configured);
        try {
            if (Files.notExists(root, LinkOption.NOFOLLOW_LINKS)) {
                Files.createDirectories(root, ownerOnly(root));
            }
            this.folder = sameOwner(root,
                    Files.createTempDirectory(trustedRoot(root), INSTANCE_PREFIX, ownerOnly(root)));
            this.account = posix(root) ? Files.getOwner(folder, LinkOption.NOFOLLOW_LINKS) : null;
        } catch (IOException exception) {
            throw new UncheckedIOException("Cannot create the import folder below " + root, exception);
        }
    }

    @EventListener(ApplicationReadyEvent.class)
    public void start() {
        deleteStaleInstances();
        cleaner.start(settings.cleanupInterval());
    }

    @PreDestroy
    public void stop() throws InterruptedException {
        cleaner.stop();
        imports.keySet().forEach(this::remove);
        FileSystemUtils.deleteRecursively(folder.toFile());
    }

    /**
     * Copies the upload to a new file, counting the bytes while copying: past the maximum size the copy stops, the
     * file is deleted and the upload is refused with 413 IMPORT_TOO_LARGE. An empty upload is refused as corrupted.
     * A user has one pending import at most: a new upload replaces the previous one, so nobody can fill the disk
     * with files that wait an hour.
     */
    public StoredImport save(InputStream content, Long ownerId) {
        Objects.requireNonNull(ownerId, "ownerId");
        long limit = settings.maxSize().toBytes();
        Path file = null;
        try {
            recreateFolder();
            file = Files.createTempFile(folder, "import-", ".tmp");
            long size = copy(content, file, limit);
            if (size == 0) {
                throw ImportArchive.corrupted("The file is empty");
            }
            StoredImport stored = new StoredImport(UUID.randomUUID(), ownerId, file, size, clock.instant());
            // Two uploads of one user ending together must still leave one file.
            synchronized (imports) {
                imports.values().stream()
                        .filter(previous -> previous.ownerId().equals(ownerId))
                        .map(StoredImport::id)
                        .toList()
                        .forEach(this::remove);
                imports.put(stored.id(), stored);
            }
            return stored;
        } catch (IOException exception) {
            deleteQuietly(file);
            throw new UncheckedIOException(exception);
        } catch (RuntimeException exception) {
            deleteQuietly(file);
            throw exception;
        }
    }

    /** The file of this user's import; 404 IMPORT_NOT_FOUND when unknown, expired or someone else's. */
    public StoredImport get(UUID id, Long ownerId) {
        StoredImport stored = id == null ? null : imports.get(id);
        if (stored == null || !stored.ownerId().equals(ownerId) || expired(stored, clock.instant())) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.IMPORT_NOT_FOUND);
        }
        return stored;
    }

    /** Deletes this user's import, with the same refusals as {@link #get}. */
    public void delete(UUID id, Long ownerId) {
        remove(get(id, ownerId).id());
    }

    // A directory's date changes only when an entry is added or removed: touching it keeps an idle instance's folder
    // from looking abandoned to another instance starting on the same root.
    private void cleanUp() {
        try {
            Files.setLastModifiedTime(folder, FileTime.from(clock.instant()));
        } catch (IOException exception) {
            log.warn("Cannot touch the import folder: {}", exception.getClass().getSimpleName());
        }
        deleteExpired();
    }

    void deleteExpired() {
        Instant now = clock.instant();
        imports.values().stream()
                .filter(stored -> expired(stored, now))
                .map(StoredImport::id)
                .toList()
                .forEach(this::remove);
    }

    private boolean expired(StoredImport stored, Instant now) {
        return !stored.createdAt().plus(settings.expiry()).isAfter(now);
    }

    private void remove(UUID id) {
        StoredImport stored = imports.remove(id);
        if (stored != null) {
            deleteQuietly(stored.file());
        }
    }

    private void deleteStaleInstances() {
        Instant before = clock.instant().minus(settings.expiry());
        try (Stream<Path> children = Files.list(root)) {
            children.filter(child -> !child.equals(folder))
                    .filter(child -> child.getFileName().toString().startsWith(INSTANCE_PREFIX))
                    .filter(child -> modifiedBefore(child, before))
                    .forEach(child -> FileSystemUtils.deleteRecursively(child.toFile()));
        } catch (IOException exception) {
            log.warn("Cannot clean the import folder: {}", exception.getClass().getSimpleName());
        }
    }

    private static boolean modifiedBefore(Path path, Instant before) {
        try {
            return Files.getLastModifiedTime(path).toInstant().isBefore(before);
        } catch (IOException exception) {
            return false;
        }
    }

    private static long copy(InputStream content, Path file, long limit) throws IOException {
        byte[] buffer = new byte[64 * 1024];
        long total = 0;
        try (OutputStream out = Files.newOutputStream(file)) {
            int read;
            while ((read = content.read(buffer)) != -1) {
                total += read;
                if (total > limit) {
                    throw new ApiRuntimeException(HttpStatus.CONTENT_TOO_LARGE, Code.IMPORT_TOO_LARGE,
                            "The file is larger than " + ImportArchive.size(limit));
                }
                out.write(buffer, 0, read);
            }
        }
        return total;
    }

    private static Path trustedRoot(Path root) throws IOException {
        if (!Files.isDirectory(root, LinkOption.NOFOLLOW_LINKS)) {
            throw new IllegalStateException("The import folder " + root + " is not a directory");
        }
        if (posix(root) && sharedWithoutStickyBit(root)) {
            throw new IllegalStateException("The import folder " + root
                    + " is writable by other accounts without the sticky bit");
        }
        return root;
    }

    // Whoever may write into a directory may also rename or delete what it holds, our instance folder included,
    // unless the sticky bit restricts that to each entry's owner (as on /tmp). NIO has no sticky bit: it is read from
    // the unix mode where the JDK offers it, and taken as absent elsewhere.
    private static boolean sharedWithoutStickyBit(Path directory) throws IOException {
        Set<PosixFilePermission> permissions = Files.getPosixFilePermissions(directory, LinkOption.NOFOLLOW_LINKS);
        if (!permissions.contains(PosixFilePermission.GROUP_WRITE)
                && !permissions.contains(PosixFilePermission.OTHERS_WRITE)) {
            return false;
        }
        if (!directory.getFileSystem().supportedFileAttributeViews().contains("unix")) {
            return true;
        }
        int mode = (Integer) Files.getAttribute(directory, "unix:mode", LinkOption.NOFOLLOW_LINKS);
        return (mode & STICKY_BIT) == 0;
    }

    // The root may be shared, such as /tmp/kanop-imports: whoever owns it could swap our instance folder between the
    // preview and the creation, so a root that is a link, or belongs to another account than the folders this process
    // creates in it, is refused. The owner is compared with a folder just created rather than looked up by user name, which a
    // container running under a bare uid does not have.
    private static Path sameOwner(Path root, Path created) throws IOException {
        if (posix(root) && !Files.getOwner(root, LinkOption.NOFOLLOW_LINKS).equals(Files.getOwner(created))) {
            FileSystemUtils.deleteRecursively(created);
            throw new IllegalStateException("The import folder " + root + " belongs to another account");
        }
        return created;
    }

    // Temporary file cleaners may delete the instance folder, and with it the root: the root may then have been
    // made again by another account. Both must still be real directories owned by the account that created the
    // instance folder at startup; the root is never created here.
    private void recreateFolder() throws IOException {
        if (Files.isDirectory(folder, LinkOption.NOFOLLOW_LINKS)) {
            ownedByUs(folder);
            return;
        }
        ownedByUs(trustedRoot(root));
        try {
            Files.createDirectory(folder, ownerOnly(root));
        } catch (FileAlreadyExistsException exception) {
            trustedRoot(folder);
        }
        ownedByUs(folder);
    }

    private void ownedByUs(Path path) throws IOException {
        if (posix(path) && !Files.getOwner(path, LinkOption.NOFOLLOW_LINKS).equals(account)) {
            throw new IllegalStateException("The import folder " + path + " belongs to another account");
        }
    }

    private static boolean posix(Path path) {
        return path.getFileSystem().supportedFileAttributeViews().contains("posix");
    }

    // Uploaded projects hold private data: on POSIX systems only the account running Kanop may read them. The mode
    // is given at creation, so a folder is never readable by others, even for a moment.
    private static FileAttribute<?>[] ownerOnly(Path location) {
        if (!posix(location)) {
            return new FileAttribute<?>[0];
        }
        return new FileAttribute<?>[] {PosixFilePermissions.asFileAttribute(OWNER_ONLY)};
    }

    private static void deleteQuietly(Path file) {
        if (file == null) {
            return;
        }
        try {
            Files.deleteIfExists(file);
        } catch (IOException exception) {
            log.warn("Cannot delete an import file: {}", exception.getClass().getSimpleName());
        }
    }
}
