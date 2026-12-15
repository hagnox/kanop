// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.engine;

import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Instant;
import java.util.Map;
import org.graalvm.polyglot.io.IOAccess;

// The files one registry snapshot exposes to its scripts.
public final class ScriptSandbox {

    private final Path root;
    private final ScriptFileSystem fileSystem;
    private final IOAccess io;

    public ScriptSandbox(Path root, Map<Path, String> files, Instant loadedAt) {
        this.root = root;
        this.fileSystem = new ScriptFileSystem(root, Map.copyOf(files), FileTime.from(loadedAt));
        this.io = IOAccess.newBuilder()
                .fileSystem(fileSystem)
                .allowHostSocketAccess(false)
                .build();
    }

    public Path root() {
        return root;
    }

    // Whether the script running on this thread was denied a path outside the root since the last call.
    boolean clearDenied() {
        return fileSystem.clearDenied();
    }

    IOAccess io() {
        return io;
    }
}
