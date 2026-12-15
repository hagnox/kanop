// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;

class KanopArchiveReaderTest {

    private static final String EMPTY_LISTS = "\"users\": [], \"members\": [], \"tags\": [], \"boardColumns\": [],"
            + " \"storyTemplates\": [], \"releases\": [], \"sprints\": [], \"features\": [], \"stories\": [],"
            + " \"tasks\": [], \"acceptanceTests\": [], \"docPages\": [], \"comments\": [], \"docAttachments\": []";
    private static final String PROJECT = "\"project\": {\"pkey\": \"KAN\", \"name\": \"Kanop\","
            + " \"startDate\": \"2030-01-01\"}";
    private static final String ATTACHMENT = "{\"id\": 7, \"targetType\": \"STORY\", \"targetId\": 1,"
            + " \"name\": \"spec.pdf\", \"size\": 3, \"sha256\": \"" + "0".repeat(64) + "\", \"file\": \"%s\"}";

    private final KanopArchiveReader reader = new KanopArchiveReader();

    @TempDir
    Path folder;

    @Test
    void readsTheDocumentAndCountsTheEntriesItDoesNotUse() throws IOException {
        Path file = zip(Map.of("project.json", document(1, "[]", ""), "notes.txt", bytes("x")));
        KanopArchiveReader.KanopArchive archive = reader.read(file);
        assertThat(archive.document().project().pkey()).isEqualTo("KAN");
        assertThat(archive.document().actors()).isNull();
        assertThat(archive.unexpectedEntries()).isEqualTo(1);
    }

    @Test
    void refusesAZipWithoutProjectJson() throws IOException {
        assertRefused(zip(Map.of("other.json", bytes("{}"))),
                "The archive has no project.json: it is not a Kanop project export");
    }

    @Test
    void refusesAnotherFormatAndANewerVersion() throws IOException {
        assertRefused(zip(Map.of("project.json", bytes("{\"format\": \"other\"}"))),
                "project.json is not a Kanop project export");
        assertRefused(zip(Map.of("project.json", document(2, "[]", ""))),
                "The file was exported by a newer Kanop (format version 2): update this Kanop first");
    }

    @Test
    void refusesAReferenceToNothing() throws IOException {
        assertRefused(zip(Map.of("project.json", document(1, "[" + ATTACHMENT.formatted("attachments/items/7") + "]",
                ""))), "attachments[0].targetId 1 points at nothing in the file");
    }

    @Test
    void refusesAFileNameOtherThanTheExportGives() throws IOException {
        String story = ", \"stories\": [{\"id\": 1, \"uid\": 1, \"name\": \"Login\", \"type\": \"USER_STORY\","
                + " \"state\": \"SUGGESTED\", \"tags\": [], \"followerIds\": []}]";
        assertRefused(zip(Map.of("project.json", document(1, "[" + ATTACHMENT.formatted("../../etc/passwd") + "]",
                story))), "attachments[0].file must be attachments/items/7");
        assertRefused(zip(Map.of("project.json", document(1, "[" + ATTACHMENT.formatted("attachments/items/7") + "]",
                story))), "The archive has no entry attachments/items/7");
    }

    @Test
    void refusesStoriesThatDependOnEachOther() throws IOException {
        String stories = ", \"stories\": [" + story(1, 2L) + ", " + story(2, 3L) + ", " + story(3, 2L) + "]";
        assertRefused(zip(Map.of("project.json", document(1, "[]", stories))),
                "The story 2 depends on itself through its dependencies");
    }

    @Test
    void acceptsALongChainOfDependencies() throws IOException {
        StringBuilder stories = new StringBuilder(", \"stories\": [" + story(1, null));
        for (int id = 2; id <= 2000; id++) {
            stories.append(", ").append(story(id, (long) id - 1));
        }
        Path file = zip(Map.of("project.json", document(1, "[]", stories + "]")));
        assertThat(reader.read(file).document().stories()).hasSize(2000);
    }

    private static String story(long id, Long dependsOnId) {
        return "{\"id\": " + id + ", \"uid\": " + id + ", \"name\": \"S" + id + "\", \"type\": \"USER_STORY\","
                + " \"state\": \"SUGGESTED\", \"tags\": [], \"followerIds\": [], \"dependsOnId\": " + dependsOnId
                + "}";
    }

    private static byte[] document(int version, String attachments, String stories) {
        String lists = stories.isEmpty() ? EMPTY_LISTS : EMPTY_LISTS.replace(" \"stories\": [],", "");
        return bytes("{\"format\": \"kanop-project-export\", \"formatVersion\": " + version + ", " + PROJECT + ", "
                + lists + ", \"attachments\": " + attachments + stories + "}");
    }

    private void assertRefused(Path file, String message) {
        assertThatThrownBy(() -> reader.read(file))
                .isInstanceOfSatisfying(ApiRuntimeException.class, refusal -> {
                    assertThat(refusal.getCode()).isEqualTo(Code.IMPORT_CORRUPTED);
                    assertThat(refusal.getMessage()).isEqualTo(message);
                });
    }

    private Path zip(Map<String, byte[]> entries) throws IOException {
        Path file = Files.createTempFile(folder, "import-", ".zip");
        try (OutputStream out = Files.newOutputStream(file); ZipOutputStream zip = new ZipOutputStream(out)) {
            for (Map.Entry<String, byte[]> entry : new LinkedHashMap<>(entries).entrySet()) {
                zip.putNextEntry(new ZipEntry(entry.getKey()));
                zip.write(entry.getValue());
                zip.closeEntry();
            }
        }
        return file;
    }

    private static byte[] bytes(String text) {
        return text.getBytes(StandardCharsets.UTF_8);
    }
}
