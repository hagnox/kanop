// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.io.Closeable;

/** The files an import document points at: the entries of a zip export, or none for a bare XML file. */
public interface ImportFiles extends Closeable {

    ImportFiles NONE = new ImportFiles() {
        @Override
        public byte[] read(String name, long maxBytes) {
            throw ImportArchive.corrupted("The file has no entry " + name);
        }

        @Override
        public void close() {
        }
    };

    /** The whole file, at most {@code maxBytes} long. */
    byte[] read(String name, long maxBytes);

    @Override
    void close();
}
