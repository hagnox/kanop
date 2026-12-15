// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.engine;

import java.io.IOException;
import java.net.URI;
import java.nio.ByteBuffer;
import java.nio.channels.NonWritableChannelException;
import java.nio.channels.SeekableByteChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.AccessDeniedException;
import java.nio.file.AccessMode;
import java.nio.file.DirectoryStream;
import java.nio.file.LinkOption;
import java.nio.file.NoSuchFileException;
import java.nio.file.OpenOption;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.FileAttribute;
import java.nio.file.attribute.FileTime;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import org.graalvm.polyglot.io.FileSystem;

// Read-only, in-memory view of the scripts loaded in the registry snapshot. Scripts never touch the
// disk at run time: imports only see files that were validated (inside scripts/, no symlink) and
// TypeScript files are served already transpiled. Anything else is denied.
final class ScriptFileSystem implements FileSystem {

    private final Path root;
    private final Map<Path, byte[]> files;
    private final FileTime loadedAt;
    // File system calls run on the thread evaluating the script, so a thread-local identifies the run.
    private final ThreadLocal<Boolean> denied = new ThreadLocal<>();

    ScriptFileSystem(Path root, Map<Path, String> files, FileTime loadedAt) {
        this.root = root;
        this.files = new HashMap<>();
        files.forEach((path, content) -> this.files.put(path, content.getBytes(StandardCharsets.UTF_8)));
        this.loadedAt = loadedAt;
    }

    @Override
    public Path parsePath(URI uri) {
        if (!"file".equalsIgnoreCase(uri.getScheme())) {
            throw new UnsupportedOperationException("Only file URIs are supported");
        }
        return Path.of(uri);
    }

    @Override
    public Path parsePath(String path) {
        return Path.of(path);
    }

    @Override
    public void checkAccess(Path path, Set<? extends AccessMode> modes, LinkOption... linkOptions)
            throws IOException {
        Path resolved = inside(path);
        if (modes.contains(AccessMode.WRITE) || modes.contains(AccessMode.EXECUTE)) {
            throw new AccessDeniedException(path.toString());
        }
        if (!files.containsKey(resolved) && !isDirectory(resolved)) {
            throw new NoSuchFileException(path.toString());
        }
    }

    @Override
    public void createDirectory(Path dir, FileAttribute<?>... attrs) throws IOException {
        throw new AccessDeniedException(dir.toString());
    }

    @Override
    public void delete(Path path) throws IOException {
        throw new AccessDeniedException(path.toString());
    }

    @Override
    public SeekableByteChannel newByteChannel(Path path, Set<? extends OpenOption> options,
                                              FileAttribute<?>... attrs) throws IOException {
        for (OpenOption option : options) {
            if (option != StandardOpenOption.READ) {
                throw new AccessDeniedException(path.toString());
            }
        }
        byte[] content = files.get(inside(path));
        if (content == null) {
            throw new NoSuchFileException(path.toString());
        }
        return new ReadOnlyChannel(content);
    }

    @Override
    public DirectoryStream<Path> newDirectoryStream(Path dir, DirectoryStream.Filter<? super Path> filter)
            throws IOException {
        throw new AccessDeniedException(dir.toString());
    }

    @Override
    public Path toAbsolutePath(Path path) {
        return path.isAbsolute() ? path : root.resolve(path);
    }

    @Override
    public Path toRealPath(Path path, LinkOption... linkOptions) throws IOException {
        return inside(path);
    }

    @Override
    public Map<String, Object> readAttributes(Path path, String attributes, LinkOption... options)
            throws IOException {
        Path resolved = inside(path);
        byte[] content = files.get(resolved);
        boolean directory = content == null && isDirectory(resolved);
        if (content == null && !directory) {
            throw new NoSuchFileException(path.toString());
        }
        Map<String, Object> result = new HashMap<>();
        result.put("lastModifiedTime", loadedAt);
        result.put("lastAccessTime", loadedAt);
        result.put("creationTime", loadedAt);
        result.put("isRegularFile", !directory);
        result.put("isDirectory", directory);
        result.put("isSymbolicLink", false);
        result.put("isOther", false);
        result.put("size", content == null ? 0L : (long) content.length);
        result.put("fileKey", null);
        return result;
    }

    private Path inside(Path path) throws IOException {
        Path resolved = toAbsolutePath(path).normalize();
        if (!resolved.startsWith(root)) {
            denied.set(Boolean.TRUE);
            throw new AccessDeniedException(path.toString());
        }
        return resolved;
    }

    boolean clearDenied() {
        boolean wasDenied = Boolean.TRUE.equals(denied.get());
        denied.remove();
        return wasDenied;
    }

    private boolean isDirectory(Path path) {
        return path.equals(root) || files.keySet().stream().anyMatch(file -> file.startsWith(path) && !file.equals(path));
    }

    private static final class ReadOnlyChannel implements SeekableByteChannel {

        private final byte[] content;
        private int position;
        private boolean open = true;

        private ReadOnlyChannel(byte[] content) {
            this.content = content;
        }

        @Override
        public int read(ByteBuffer destination) {
            if (position >= content.length) {
                return -1;
            }
            int count = Math.min(destination.remaining(), content.length - position);
            destination.put(content, position, count);
            position += count;
            return count;
        }

        @Override
        public int write(ByteBuffer source) {
            throw new NonWritableChannelException();
        }

        @Override
        public long position() {
            return position;
        }

        @Override
        public SeekableByteChannel position(long newPosition) {
            position = (int) Math.min(newPosition, content.length);
            return this;
        }

        @Override
        public long size() {
            return content.length;
        }

        @Override
        public SeekableByteChannel truncate(long size) {
            throw new NonWritableChannelException();
        }

        @Override
        public boolean isOpen() {
            return open;
        }

        @Override
        public void close() {
            open = false;
        }
    }
}
