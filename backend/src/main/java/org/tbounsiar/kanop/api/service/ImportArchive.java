// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Path;
import java.util.Collections;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipException;
import java.util.zip.ZipFile;
import org.springframework.http.HttpStatus;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;

/**
 * A zip sent for a project import, read in place and never extracted: entries are looked up by the names the
 * importer expects, so an entry name is never turned into a path. Reading is bounded, so a zip bomb stops early:
 * at most {@link #MAX_ENTRIES} entries, {@link #MAX_TOTAL_BYTES} uncompressed bytes read from the whole archive,
 * an entry never longer than its declared size nor than the caller's maximum, and above one MiB an entry may not
 * inflate more than {@link #MAX_RATIO} times its compressed size. Not thread-safe.
 */
public final class ImportArchive implements ImportFiles {

    public static final int MAX_ENTRIES = 100_000;
    public static final long MAX_TOTAL_BYTES = 2L * 1024 * 1024 * 1024;
    public static final int MAX_RATIO = 100;
    private static final long RATIO_FREE_BYTES = 1024 * 1024;

    private final ZipFile zip;
    private final long maxTotalBytes;
    private long totalRead;

    private ImportArchive(ZipFile zip, long maxTotalBytes) {
        this.zip = zip;
        this.maxTotalBytes = maxTotalBytes;
    }

    /** Opens the zip; refused as IMPORT_CORRUPTED when it is not one or holds too many entries. */
    public static ImportArchive open(Path file) {
        return open(file, MAX_TOTAL_BYTES);
    }

    static ImportArchive open(Path file, long maxTotalBytes) {
        ZipFile zip;
        try {
            zip = new ZipFile(file.toFile());
        } catch (ZipException exception) {
            throw corrupted("The file is not a zip archive");
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
        if (zip.size() > MAX_ENTRIES) {
            closeQuietly(zip);
            throw corrupted("The archive holds more than " + MAX_ENTRIES + " entries");
        }
        return new ImportArchive(zip, maxTotalBytes);
    }

    /** Names of every entry, to report the unexpected ones; never use one as a path. */
    public List<String> names() {
        return Collections.list(zip.entries()).stream().map(ZipEntry::getName).toList();
    }

    public boolean contains(String name) {
        ZipEntry entry = zip.getEntry(name);
        return entry != null && !entry.isDirectory() && entry.getName().equals(name);
    }

    /** The size the archive declares for the entry, -1 when unknown; reading still checks it. */
    public long declaredSize(String name) {
        return contains(name) ? zip.getEntry(name).getSize() : -1;
    }

    /** The whole entry, at most {@code maxBytes} long. */
    @Override
    public byte[] read(String name, long maxBytes) {
        try (InputStream in = stream(name, maxBytes)) {
            return in.readAllBytes();
        } catch (IOException exception) {
            throw corrupted("The archive entry " + name + " cannot be read");
        }
    }

    /**
     * The entry as a stream, at most {@code maxBytes} long: IMPORT_TOO_LARGE past that or past the archive budget,
     * IMPORT_CORRUPTED when it is missing, longer than declared or inflates too much. The caller closes it.
     */
    public InputStream stream(String name, long maxBytes) {
        if (!contains(name)) {
            throw corrupted("The archive has no entry " + name);
        }
        ZipEntry entry = zip.getEntry(name);
        if (entry.getSize() > maxBytes) {
            throw tooLarge(name, maxBytes);
        }
        try {
            return new BoundedEntryStream(zip.getInputStream(entry), entry, maxBytes);
        } catch (ZipException exception) {
            throw corrupted("The archive entry " + name + " cannot be read");
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }

    @Override
    public void close() {
        closeQuietly(zip);
    }

    private final class BoundedEntryStream extends FilterInputStream {

        private final ZipEntry entry;
        private final long maxBytes;
        private long read;

        BoundedEntryStream(InputStream in, ZipEntry entry, long maxBytes) {
            super(in);
            this.entry = entry;
            this.maxBytes = maxBytes;
        }

        @Override
        public int read() throws IOException {
            int value = guarded(() -> super.read());
            if (value != -1) {
                count(1);
            }
            return value;
        }

        @Override
        public int read(byte[] buffer, int offset, int length) throws IOException {
            int count = guarded(() -> super.read(buffer, offset, length));
            if (count > 0) {
                count(count);
            }
            return count;
        }

        // Skipped bytes are inflated all the same: read them so that they count.
        @Override
        public long skip(long count) throws IOException {
            if (count <= 0) {
                return 0;
            }
            int length = (int) Math.min(count, 8192);
            return Math.max(0, read(new byte[length], 0, length));
        }

        private void count(int bytes) {
            read += bytes;
            totalRead += bytes;
            String name = entry.getName();
            if (read > maxBytes) {
                throw tooLarge(name, maxBytes);
            }
            if (totalRead > maxTotalBytes) {
                throw new ApiRuntimeException(HttpStatus.CONTENT_TOO_LARGE, Code.IMPORT_TOO_LARGE,
                        "The archive holds more than " + size(maxTotalBytes) + " once uncompressed");
            }
            if (entry.getSize() >= 0 && read > entry.getSize()) {
                throw corrupted("The archive entry " + name + " is longer than declared");
            }
            if (read > RATIO_FREE_BYTES && read > entry.getCompressedSize() * MAX_RATIO) {
                throw corrupted("The archive entry " + name + " is compressed more than " + MAX_RATIO + " times");
            }
        }

        private int guarded(IoRead action) throws IOException {
            try {
                return action.read();
            } catch (ZipException exception) {
                throw corrupted("The archive entry " + entry.getName() + " cannot be read");
            }
        }
    }

    @FunctionalInterface
    private interface IoRead {
        int read() throws IOException;
    }

    private static ApiRuntimeException tooLarge(String name, long maxBytes) {
        return new ApiRuntimeException(HttpStatus.CONTENT_TOO_LARGE, Code.IMPORT_TOO_LARGE,
                "The archive entry " + name + " is larger than " + size(maxBytes));
    }

    /** A byte count for a refusal message: whole MiB when it is one, bytes otherwise. */
    static String size(long bytes) {
        long mib = 1024 * 1024;
        return bytes % mib == 0 ? bytes / mib + " MiB" : bytes + " bytes";
    }

    static ApiRuntimeException corrupted(String message) {
        return new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.IMPORT_CORRUPTED, message);
    }

    private static void closeQuietly(ZipFile zip) {
        try {
            zip.close();
        } catch (IOException ignored) {
            // Read-only file: nothing is lost when closing fails.
        }
    }
}
