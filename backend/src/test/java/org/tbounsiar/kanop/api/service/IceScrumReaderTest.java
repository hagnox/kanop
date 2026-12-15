// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

import java.io.IOException;
import java.io.OutputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.tbounsiar.kanop.api.dto.ImportMessage;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.service.IceScrumReader.IceScrumExport;

class IceScrumReaderTest {

    private static final String USER = "<user uid=\"u1\"><id>42</id><username>ada</username><password>secret</password>"
            + "<email>ada@example.com</email></user>";
    private static final String RELEASE = """
            <releases><release id="10"><name>R1</name><orderNumber>1</orderNumber>
            <startDate>2026-03-02 00:00:00.0</startDate><endDate>2026-03-31 00:00:00.0</endDate>
            <sprints><sprint id="20"><orderNumber>1</orderNumber>
            <startDate>2026-03-02 00:00:00.0</startDate><endDate>2026-03-15 00:00:00.0</endDate>%s</sprint></sprints>
            </release></releases>""";

    private final IceScrumReader reader = new IceScrumReader();

    @TempDir
    Path folder;

    @Test
    void readsDatesInTheProjectTimeZoneWhereverThePreferencesAre() throws IOException {
        IceScrumExport export = readXml(RELEASE.formatted("<inProgressDate>2026-03-02 09:30:00.0</inProgressDate>")
                + "<stories><story uid=\"1\"><name>S</name><state>2</state>"
                + "<dateCreated>2026-07-01 10:00:00.0</dateCreated></story></stories>"
                + "<preferences><timezone>Europe/Paris</timezone></preferences>");
        ProjectExportDocument document = export.document();
        assertThat(document.stories().getFirst().createdAt()).isEqualTo(Instant.parse("2026-07-01T08:00:00Z"));
        assertThat(document.sprints().getFirst().inProgressAt()).isEqualTo(Instant.parse("2026-03-02T08:30:00Z"));
        assertThat(document.sprints().getFirst().startDate()).isEqualTo(LocalDate.parse("2026-03-02"));
    }

    @Test
    void commentAuthorsAreTheUsersIdNotTheirUid() throws IOException {
        IceScrumExport export = readXml("<productOwners>" + USER + "</productOwners>"
                + "<stories><story uid=\"1\"><name>S</name><state>2</state><comments>"
                + "<comment><posterId>42</posterId><body>Known</body></comment>"
                + "<comment><posterId>99</posterId><body>Unknown</body></comment>"
                + "</comments></story></stories>");
        ProjectExportDocument document = export.document();
        assertThat(document.users()).singleElement().satisfies(user -> {
            assertThat(user.id()).isEqualTo(42L);
            assertThat(user.username()).isEqualTo("ada");
        });
        assertThat(document.comments()).extracting(ProjectExportDocument.CommentData::authorId)
                .containsExactly(42L, null);
    }

    @Test
    void craftedNumbersAreDroppedQuicklyInsteadOfFailing() {
        IceScrumExport export = assertTimeoutPreemptively(Duration.ofSeconds(5), () -> readXml(
                "<actors><actor uid=\"1\"><name>Visitor</name></actor></actors>"
                        + "<stories><story uid=\"1\"><name>S</name><state>3</state><effort>1e999999999</effort>"
                        + "<description>As A[9999999999-Ghost], with A[1-Visitor]</description></story></stories>"));
        ProjectExportDocument.StoryData story = export.document().stories().getFirst();
        assertThat(story.description()).isEqualTo("As Ghost, with Visitor");
        assertThat(story.actorIds()).containsExactly(1L);
        assertThat(story.effort()).isNull();
        assertThat(warnings(export)).contains("Not imported or changed: 1 links to unknown actors",
                "Not imported or changed: 1 unreadable numbers");
    }

    @Test
    void textsLongerThanKanopAllowsAreCutWithAWarning() throws IOException {
        IceScrumExport export = readXml(RELEASE.formatted("<retrospective>" + "r".repeat(10_001) + "</retrospective>")
                + "<stories><story uid=\"1\"><name>" + "n".repeat(150) + "</name><state>2</state>"
                + "<tags>[" + "t".repeat(60) + ", short]</tags></story></stories>");
        ProjectExportDocument document = export.document();
        assertThat(document.sprints().getFirst().retrospective()).hasSize(10_000);
        assertThat(document.stories().getFirst().name()).hasSize(100);
        assertThat(document.stories().getFirst().tags()).containsExactly("t".repeat(50), "short");
        assertThat(warnings(export)).contains("Not imported or changed: 1 values cut to Kanop's limits"
                + " (sprint retrospective)", "Not imported or changed: 1 values cut to Kanop's limits (story name)",
                "Not imported or changed: 1 values cut to Kanop's limits (story tags)");
    }

    @Test
    void anUnknownTimeZoneIsLeftOutAndDatesAreReadInUtc() throws IOException {
        IceScrumExport export = readXml("<preferences><timezone>Mars/Olympus</timezone></preferences>"
                + "<stories><story uid=\"1\"><name>S</name><state>2</state>"
                + "<dateCreated>2026-07-01 10:00:00.0</dateCreated></story></stories>");
        assertThat(export.document().preferences().timeZone()).isNull();
        assertThat(export.document().stories().getFirst().createdAt()).isEqualTo(Instant.parse("2026-07-01T10:00:00Z"));
        assertThat(warnings(export)).contains("Not imported or changed: 1 unknown time zone Mars/Olympus"
                + " (dates read in UTC)");
    }

    @Test
    void numbersAndTeamNamesBeyondKanopLimitsAreFittedWithAWarning() throws IOException {
        IceScrumExport export = readXml("<teams><team uid=\"t1\"><name>" + "t".repeat(300) + "</name></team></teams>"
                + "<stories><story uid=\"1\"><name>S</name><state>3</state><effort>1000</effort></story>"
                + "<story uid=\"2\"><name>T</name><state>3</state><effort>999.5</effort></story></stories>");
        ProjectExportDocument document = export.document();
        assertThat(document.project().teamName()).hasSize(255);
        assertThat(document.stories()).extracting(ProjectExportDocument.StoryData::effort)
                .containsExactly(null, new BigDecimal("999.5"));
        assertThat(warnings(export)).contains("Not imported or changed: 1 values cut to Kanop's limits"
                + " (story effort)", "Not imported or changed: 1 values cut to Kanop's limits (project team name)");
    }

    @Test
    void aCutNeverSplitsACharacterInTwo() throws IOException {
        String name = "n".repeat(99) + "😀" + "end";
        IceScrumExport export = readXml("<stories><story uid=\"1\"><name>" + name + "</name><state>2</state>"
                + "</story></stories>");
        assertThat(export.document().stories().getFirst().name()).isEqualTo("n".repeat(99));
    }

    @Test
    void aStoryDoneOutsideASprintBecomesEstimatedAndSaysSo() throws IOException {
        IceScrumExport export = readXml("<stories><story uid=\"1\"><name>S</name><state>7</state></story></stories>");
        assertThat(export.document().stories().getFirst().state()).isEqualTo(StoryState.ESTIMATED);
        assertThat(warnings(export)).contains("Not imported or changed: 1 stories planned, in progress or done"
                + " outside a sprint (imported as estimated)");
    }

    @Test
    void theUnfinishedTasksOfAStoryLeavingItsSprintFollowIt() throws IOException {
        IceScrumExport export = readXml(RELEASE.formatted("<stories><story uid=\"1\"><name>S</name><state>2</state>"
                + "<tasks><task uid=\"5\"><name>Open</name><state>0</state></task>"
                + "<task uid=\"6\"><name>Done</name><state>2</state></task></tasks></story></stories>"));
        assertThat(export.document().stories().getFirst().sprintId()).isNull();
        assertThat(export.document().tasks()).extracting(ProjectExportDocument.TaskData::name,
                        ProjectExportDocument.TaskData::sprintId)
                .containsExactlyInAnyOrder(tuple("Open", null), tuple("Done", 1L));
        assertThat(warnings(export)).contains(
                "Not imported or changed: 1 unfinished tasks moved to the sprint of their story");
    }

    @Test
    void aZipWithTwoXmlFilesAtItsRootIsRefused() throws IOException {
        Map<String, byte[]> entries = new LinkedHashMap<>();
        entries.put("one.xml", export(""));
        entries.put("two.xml", export(""));
        try (ImportArchive archive = ImportArchive.open(zip(entries))) {
            assertThatThrownBy(() -> IceScrumReader.rootXml(archive)).isInstanceOfSatisfying(
                    ApiRuntimeException.class, refused -> assertThat(refused.getCode()).isEqualTo(Code.IMPORT_CORRUPTED));
        }
    }

    @Test
    void aFileLargerThanKanopTakesIsLeftOutWithAWarning() throws IOException {
        Map<String, byte[]> entries = new LinkedHashMap<>();
        entries.put("project.xml", export(storyWithFile()));
        entries.put("attachments/7.bin", new byte[ItemAttachmentLimits.MAX_BYTES + 1]);
        try (ImportArchive archive = ImportArchive.open(zip(entries))) {
            IceScrumExport export = reader.readZip(archive, "project.xml");
            assertThat(export.document().attachments()).isEmpty();
            assertThat(warnings(export)).contains("Not imported or changed: 1 files larger than 4 MiB");
        }
    }

    @Test
    void anArchiveErrorOnAFileIsNotTakenForALargeFile() throws IOException {
        Map<String, byte[]> entries = new LinkedHashMap<>();
        byte[] xml = export(storyWithFile());
        entries.put("project.xml", xml);
        entries.put("attachments/7.bin", new byte[100]);
        try (ImportArchive archive = ImportArchive.open(zip(entries), xml.length + 50L)) {
            assertThatThrownBy(() -> reader.readZip(archive, "project.xml")).isInstanceOfSatisfying(
                    ApiRuntimeException.class, refused -> assertThat(refused.getMessage())
                            .contains("once uncompressed"));
        }
    }

    @Test
    void manyUnclosedActorMarkupsAreReadQuickly() {
        String description = "A[1-".repeat(500_000);
        IceScrumExport export = assertTimeoutPreemptively(Duration.ofSeconds(5), () -> readXml(
                "<stories><story uid=\"1\"><name>S</name><state>2</state><description>" + description
                        + "</description></story></stories>"));
        assertThat(export.document().stories().getFirst().description()).hasSize(3000);
    }

    @Test
    void aListLongerThanKanopTakesIsRefusedWhileReading() {
        String stories = IntStream.rangeClosed(1, ProjectExportDocument.MAX_ITEMS + 1)
                .mapToObj(uid -> "<story uid=\"" + uid + "\"/>").collect(Collectors.joining());
        assertThatThrownBy(() -> readXml("<stories>" + stories + "</stories>")).isInstanceOfSatisfying(
                ApiRuntimeException.class, refused -> {
                    assertThat(refused.getCode()).isEqualTo(Code.IMPORT_INVALID);
                    assertThat(refused.getMessage()).contains("more than 100000 stories");
                });
    }

    @Test
    void aHugeTagListIsNeverSplitWhole() {
        String tags = "a,".repeat(5_000_000);
        IceScrumExport export = assertTimeoutPreemptively(Duration.ofSeconds(5), () -> readXml(
                "<stories><story uid=\"1\"><name>S</name><state>2</state><tags>[" + tags + "]</tags></story>"
                        + "</stories>"));
        assertThat(export.document().stories().getFirst().tags()).containsExactly("a");
    }

    @Test
    void releasesAndSprintsSharingAnIdGetTheirOwn() throws IOException {
        IceScrumExport export = readXml(RELEASE.formatted("") + RELEASE.formatted("").replace("R1", "R2"));
        ProjectExportDocument document = export.document();
        assertThat(document.releases()).extracting(ProjectExportDocument.ReleaseData::id).containsExactly(1L, 2L);
        assertThat(document.sprints()).extracting(ProjectExportDocument.SprintData::id).containsExactly(1L, 2L);
        assertThat(document.sprints()).extracting(ProjectExportDocument.SprintData::releaseId)
                .containsExactly(1L, 2L);
        assertThat(warnings(export)).contains(
                "Not imported or changed: 1 releases sharing an id with another one (given their own)",
                "Not imported or changed: 1 sprints sharing an id with another one (given their own)");
    }

    @Test
    void usersWithoutAValidIdNeverReplaceAnother() throws IOException {
        IceScrumExport export = readXml("<productOwners>"
                + "<user uid=\"a\"><id>-1</id><username>ada</username></user>"
                + "<user uid=\"b\"><username>bo</username></user>"
                + "<user uid=\"c\"><id>0</id><username>cy</username></user></productOwners>");
        assertThat(export.document().users()).extracting(ProjectExportDocument.UserData::username)
                .containsExactly("ada", "bo", "cy");
        assertThat(export.document().users()).extracting(ProjectExportDocument.UserData::id).doesNotHaveDuplicates();
    }

    @Test
    void anAttachmentNeverPointsOutsideItsFolder() throws IOException {
        Map<String, byte[]> entries = new LinkedHashMap<>();
        entries.put("project.xml", export("<stories><story uid=\"1\"><name>S</name><state>2</state><attachments>"
                + "<attachment id=\"7\"><ext>../x</ext></attachment>"
                + "<attachment id=\"-7\"><ext>bin</ext></attachment></attachments></story></stories>"));
        entries.put("attachments/7.../x", new byte[] {1});
        entries.put("x", new byte[] {1});
        try (ImportArchive archive = ImportArchive.open(zip(entries))) {
            IceScrumExport export = reader.readZip(archive, "project.xml");
            assertThat(export.document().attachments()).isEmpty();
            assertThat(warnings(export)).contains("Not imported or changed: 2 files missing from the archive");
        }
    }

    @Test
    void storiesDependingOnEachOtherAreRefused() {
        assertThatThrownBy(() -> readXml("<stories>"
                + "<story uid=\"1\"><name>A</name><state>2</state><dependsOn uid=\"2\"/></story>"
                + "<story uid=\"2\"><name>B</name><state>2</state><dependsOn uid=\"1\"/></story></stories>"))
                .isInstanceOfSatisfying(ApiRuntimeException.class,
                        refused -> assertThat(refused.getCode()).isEqualTo(Code.IMPORT_CORRUPTED));
    }

    @Test
    void aYearKanopCannotStoreReadsAsNoDate() throws IOException {
        IceScrumExport export = readXml("<stories><story uid=\"1\"><name>S</name><state>2</state>"
                + "<dateCreated>9999-12-31 23:00:00.0</dateCreated><todoDate>1900-01-01 00:30:00.0</todoDate>"
                + "</story></stories>");
        assertThat(export.document().stories().getFirst().createdAt()).isNull();
        assertThat(warnings(export)).contains("Not imported or changed: 2 unreadable dates");
    }

    @Test
    void aLongVersionOrRootNameIsShortenedInTheMessage() throws IOException {
        Path file = folder.resolve("version.xml");
        Files.writeString(file, "<export version=\"" + "7".repeat(100_000) + "\"><project/></export>");
        assertThatThrownBy(() -> reader.readXml(file)).isInstanceOfSatisfying(ApiRuntimeException.class,
                refused -> assertThat(refused.getMessage()).hasSizeLessThan(200));
        Files.writeString(file, "<" + "r".repeat(100_000) + "/>");
        assertThatThrownBy(() -> reader.readXml(file)).isInstanceOfSatisfying(ApiRuntimeException.class,
                refused -> assertThat(refused.getMessage()).hasSizeLessThan(200));
        String tag = "t".repeat(100_000);
        Files.writeString(file, "<export version=\"7.55\"><" + tag + "></x></export>");
        assertThatThrownBy(() -> reader.readXml(file)).isInstanceOfSatisfying(ApiRuntimeException.class,
                refused -> assertThat(refused.getMessage()).hasSizeLessThan(500));
        IceScrumExport export = readXml("<preferences><timezone>" + "z".repeat(100_000) + "</timezone></preferences>");
        assertThat(warnings(export)).allSatisfy(warning -> assertThat(warning).hasSizeLessThan(200));
    }

    private static String storyWithFile() {
        return "<stories><story uid=\"1\"><name>S</name><state>2</state><attachments>"
                + "<attachment id=\"7\"><inputName>big.bin</inputName><ext>bin</ext></attachment>"
                + "</attachments></story></stories>";
    }

    private IceScrumExport readXml(String projectContent) throws IOException {
        Path file = folder.resolve("export.xml");
        Files.write(file, export(projectContent));
        return reader.readXml(file);
    }

    private static byte[] export(String projectContent) {
        return ("<?xml version=\"1.0\" encoding=\"UTF-8\"?><export version=\"7.55\"><project id=\"1\">"
                + "<pkey>ICE</pkey><name>Ice</name><startDate>2026-03-02 00:00:00.0</startDate>" + projectContent
                + "</project></export>").getBytes(StandardCharsets.UTF_8);
    }

    private Path zip(Map<String, byte[]> entries) throws IOException {
        Path file = folder.resolve("export.zip");
        try (OutputStream out = Files.newOutputStream(file); ZipOutputStream zip = new ZipOutputStream(out)) {
            for (Map.Entry<String, byte[]> entry : entries.entrySet()) {
                zip.putNextEntry(new ZipEntry(entry.getKey()));
                zip.write(entry.getValue());
                zip.closeEntry();
            }
        }
        return file;
    }

    private static List<String> warnings(IceScrumExport export) {
        return export.warnings().stream().map(ImportMessage::text).toList();
    }
}
