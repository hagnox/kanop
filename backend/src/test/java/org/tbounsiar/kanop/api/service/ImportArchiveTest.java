// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.Random;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;

class ImportArchiveTest {

    private static final int CENTRAL_HEADER = 0x02014b50;

    @TempDir
    Path folder;

    @Test
    void readsEntriesByTheirExactName() throws IOException {
        Path file = zip(Map.of("project.json", bytes("{}"), "attachments/items/1", bytes("pdf")));
        try (ImportArchive archive = ImportArchive.open(file)) {
            assertThat(archive.read("project.json", 10)).isEqualTo(bytes("{}"));
            assertThat(archive.names()).containsExactlyInAnyOrder("project.json", "attachments/items/1");
            assertThat(archive.contains("attachments/items")).isFalse();
            assertRefused(() -> archive.read("../project.json", 10), Code.IMPORT_CORRUPTED,
                    "The archive has no entry ../project.json");
        }
    }

    @Test
    void refusesAFileThatIsNotAZip() throws IOException {
        Path file = Files.writeString(folder.resolve("x.zip"), "<export/>");
        assertRefused(() -> ImportArchive.open(file), Code.IMPORT_CORRUPTED, "The file is not a zip archive");
    }

    @Test
    void refusesAnEntryLargerThanTheCallerAllows() throws IOException {
        Path file = zip(Map.of("project.json", random(100)));
        try (ImportArchive archive = ImportArchive.open(file)) {
            assertThat(archive.read("project.json", 100)).hasSize(100);
            assertRefused(() -> archive.read("project.json", 99), Code.IMPORT_TOO_LARGE,
                    "The archive entry project.json is larger than 99 bytes");
        }
    }

    @Test
    void stopsAnEntryLongerThanItsDeclaredSize() throws IOException {
        Path file = zip(Map.of("project.json", random(5000)));
        declareSize(file, 1000);
        try (ImportArchive archive = ImportArchive.open(file)) {
            assertRefused(() -> archive.read("project.json", 10_000), Code.IMPORT_CORRUPTED,
                    "The archive entry project.json is longer than declared");
        }
    }

    @Test
    void skippedBytesCountAndSkippingStopsAtTheEnd() throws IOException {
        Path file = zip(Map.of("project.json", random(100)));
        try (ImportArchive archive = ImportArchive.open(file)) {
            try (InputStream in = archive.stream("project.json", 100)) {
                assertThat(in.skip(-1)).isZero();
                in.skipNBytes(100);
                assertThat(in.skip(10)).isZero();
                assertThatThrownBy(() -> in.skipNBytes(1)).isInstanceOf(EOFException.class);
            }
        }
        try (ImportArchive archive = ImportArchive.open(file, 50);
             InputStream in = archive.stream("project.json", 100)) {
            assertRefused(() -> {
                in.skipNBytes(100);
                return null;
            }, Code.IMPORT_TOO_LARGE, "The archive holds more than 50 bytes once uncompressed");
        }
    }

    @Test
    void stopsAnEntryThatInflatesMoreThanAHundredTimes() throws IOException {
        Path file = zip(Map.of("project.json", new byte[4 * 1024 * 1024]));
        try (ImportArchive archive = ImportArchive.open(file); InputStream in = archive.stream("project.json",
                64L * 1024 * 1024)) {
            assertRefused(in::readAllBytes, Code.IMPORT_CORRUPTED,
                    "The archive entry project.json is compressed more than 100 times");
        }
    }

    @Test
    void stopsOnceTheWholeArchiveIsOverItsBudget() throws IOException {
        Path file = zip(Map.of("attachments/items/1", random(600), "attachments/items/2", random(600)));
        try (ImportArchive archive = ImportArchive.open(file, 1000)) {
            assertThat(archive.read("attachments/items/1", 1000)).hasSize(600);
            assertRefused(() -> archive.read("attachments/items/2", 1000), Code.IMPORT_TOO_LARGE,
                    "The archive holds more than 1000 bytes once uncompressed");
        }
    }

    @Test
    void refusesMoreThanAHundredThousandEntries() throws IOException {
        Path file = folder.resolve("many.zip");
        try (ZipOutputStream out = new ZipOutputStream(Files.newOutputStream(file))) {
            out.setLevel(0);
            for (int index = 0; index <= ImportArchive.MAX_ENTRIES; index++) {
                out.putNextEntry(new ZipEntry(Integer.toString(index)));
                out.closeEntry();
            }
        }
        assertRefused(() -> ImportArchive.open(file), Code.IMPORT_CORRUPTED,
                "The archive holds more than 100000 entries");
    }

    private Path zip(Map<String, byte[]> entries) throws IOException {
        Path file = Files.createTempFile(folder, "import", ".zip");
        try (OutputStream raw = Files.newOutputStream(file); ZipOutputStream out = new ZipOutputStream(raw)) {
            for (Map.Entry<String, byte[]> entry : entries.entrySet()) {
                out.putNextEntry(new ZipEntry(entry.getKey()));
                out.write(entry.getValue());
                out.closeEntry();
            }
        }
        return file;
    }

    // Rewrites the uncompressed size of the first central directory record, which is what ZipFile reads.
    private static void declareSize(Path file, int size) throws IOException {
        byte[] content = Files.readAllBytes(file);
        ByteBuffer buffer = ByteBuffer.wrap(content).order(ByteOrder.LITTLE_ENDIAN);
        for (int offset = 0; offset < content.length - 4; offset++) {
            if (buffer.getInt(offset) == CENTRAL_HEADER) {
                buffer.putInt(offset + 24, size);
                Files.write(file, content);
                return;
            }
        }
        throw new IllegalStateException("No central directory record");
    }

    private static void assertRefused(ThrowingCall call, Code code, String message) {
        assertThatThrownBy(call::run)
                .isInstanceOfSatisfying(ApiRuntimeException.class, refusal -> {
                    assertThat(refusal.getCode()).isEqualTo(code);
                    assertThat(refusal.getMessage()).isEqualTo(message);
                });
    }

    @FunctionalInterface
    private interface ThrowingCall {
        Object run() throws IOException;
    }

    private static byte[] random(int size) {
        byte[] bytes = new byte[size];
        new Random(size).nextBytes(bytes);
        return bytes;
    }

    private static byte[] bytes(String text) {
        return text.getBytes(StandardCharsets.UTF_8);
    }
}
