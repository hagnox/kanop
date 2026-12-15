// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.nio.file.Path;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.AttachmentData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.CommentData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.DocAttachmentData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.DocPageData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.StoryData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.TaskData;
import tools.jackson.core.JacksonException;
import tools.jackson.core.StreamReadConstraints;
import tools.jackson.core.json.JsonFactory;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

/**
 * Reads a Kanop project export (LP.3a): {@code project.json} and the names of the attached files. The file is
 * refused as IMPORT_CORRUPTED when it is not a Kanop export, comes from a newer format, or holds a reference that
 * points at nothing (a story in an unknown sprint, an attachment whose file is missing...). Values that break a rule
 * of Kanop (a name too long) are not checked here: see {@link ProjectImportValidator}.
 */
@Component
public class KanopArchiveReader {

    public static final long MAX_DOCUMENT_BYTES = 64L * 1024 * 1024;
    // A page body is the longest text of the document (512 KiB in UTF-8, so at most as many characters).
    private static final int MAX_STRING_LENGTH = 1024 * 1024;

    /** The document, and how many entries of the zip are neither the document nor one of its files. */
    public record KanopArchive(ProjectExportDocument document, int unexpectedEntries) {
    }

    // Fields added to a later version of format 1 are ignored; a change that old readers cannot ignore raises the
    // format version, which is refused below. A missing number or flag reads as 0 or false, and the validation of
    // the document then names the value that does not fit.
    private final JsonMapper mapper = JsonMapper.builder(JsonFactory.builder()
                    .streamReadConstraints(StreamReadConstraints.builder().maxStringLength(MAX_STRING_LENGTH).build())
                    .build())
            .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .disable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES)
            .build();

    public KanopArchive read(Path file) {
        try (ImportArchive archive = ImportArchive.open(file)) {
            if (!archive.contains(ProjectExportService.DOCUMENT_ENTRY)) {
                throw ImportArchive.corrupted("The archive has no " + ProjectExportService.DOCUMENT_ENTRY
                        + ": it is not a Kanop project export");
            }
            ProjectExportDocument document = parse(archive.read(ProjectExportService.DOCUMENT_ENTRY,
                    MAX_DOCUMENT_BYTES));
            Set<String> files = checkReferences(document);
            files.forEach(name -> {
                if (!archive.contains(name)) {
                    throw ImportArchive.corrupted("The archive has no entry " + name);
                }
            });
            int unexpected = (int) archive.names().stream()
                    .filter(name -> !name.equals(ProjectExportService.DOCUMENT_ENTRY) && !files.contains(name))
                    .count();
            return new KanopArchive(document, unexpected);
        }
    }

    private ProjectExportDocument parse(byte[] json) {
        ProjectExportDocument document;
        try {
            document = mapper.readValue(json, ProjectExportDocument.class);
        } catch (JacksonException exception) {
            throw ImportArchive.corrupted(ProjectExportService.DOCUMENT_ENTRY + " cannot be read: "
                    + shorten(exception.getOriginalMessage()));
        }
        if (document == null || !ProjectExportDocument.FORMAT.equals(document.format())) {
            throw ImportArchive.corrupted(ProjectExportService.DOCUMENT_ENTRY + " is not a Kanop project export");
        }
        if (document.formatVersion() > ProjectExportDocument.FORMAT_VERSION) {
            throw ImportArchive.corrupted("The file was exported by a newer Kanop (format version "
                    + document.formatVersion() + "): update this Kanop first");
        }
        if (document.formatVersion() < 1) {
            throw ImportArchive.corrupted("Unknown format version " + document.formatVersion());
        }
        return document;
    }

    /** Checks that every id is unique in its list and every reference resolves; answers the names of the files. */
    private static Set<String> checkReferences(ProjectExportDocument document) {
        Set<Long> users = ids("users", document.users(), ProjectExportDocument.UserData::id);
        ids("tags", document.tags(), ProjectExportDocument.TagData::id);
        Set<Long> columns = ids("boardColumns", document.boardColumns(), ProjectExportDocument.BoardColumnData::id);
        Set<Long> templates = ids("storyTemplates", document.storyTemplates(),
                ProjectExportDocument.StoryTemplateData::id);
        ids("notesTemplates", document.notesTemplates(), ProjectExportDocument.NotesTemplateData::id);
        Set<Long> releases = ids("releases", document.releases(), ProjectExportDocument.ReleaseData::id);
        Set<Long> sprints = ids("sprints", document.sprints(), ProjectExportDocument.SprintData::id);
        Set<Long> features = ids("features", document.features(), ProjectExportDocument.FeatureData::id);
        Set<Long> actors = ids("actors", document.actors(), ProjectExportDocument.ActorData::id);
        Set<Long> stories = ids("stories", document.stories(), StoryData::id);
        Set<Long> tasks = ids("tasks", document.tasks(), TaskData::id);
        ids("acceptanceTests", document.acceptanceTests(), ProjectExportDocument.AcceptanceTestData::id);
        Set<Long> pages = ids("docPages", document.docPages(), DocPageData::id);
        ids("comments", document.comments(), CommentData::id);
        ids("attachments", document.attachments(), AttachmentData::id);
        ids("docAttachments", document.docAttachments(), DocAttachmentData::id);

        if (document.project() != null) {
            refer("project.teamOwnerId", document.project().teamOwnerId(), users);
        }
        each(document.members(), (member, path) -> refer(path + ".userId", member.userId(), users), "members");
        each(document.sprints(), (sprint, path) -> refer(path + ".releaseId", sprint.releaseId(), releases),
                "sprints");
        each(document.features(), (feature, path) -> refer(path + ".releaseId", feature.releaseId(), releases),
                "features");
        each(document.stories(), (story, path) -> {
            refer(path + ".creatorId", story.creatorId(), users);
            refer(path + ".featureId", story.featureId(), features);
            refer(path + ".sprintId", story.sprintId(), sprints);
            refer(path + ".dependsOnId", story.dependsOnId(), stories);
            refer(path + ".kanbanColumnId", story.kanbanColumnId(), columns);
            refer(path + ".templateId", story.templateId(), templates);
            referAll(path + ".followerIds", story.followerIds(), users);
            referAll(path + ".actorIds", story.actorIds(), actors);
        }, "stories");
        checkStoryDependencies(document.stories());
        each(document.tasks(), (task, path) -> {
            refer(path + ".storyId", task.storyId(), stories);
            refer(path + ".sprintId", task.sprintId(), sprints);
            refer(path + ".responsibleId", task.responsibleId(), users);
            refer(path + ".creatorId", task.creatorId(), users);
            refer(path + ".boardColumnId", task.boardColumnId(), columns);
        }, "tasks");
        each(document.acceptanceTests(), (test, path) -> {
            refer(path + ".storyId", test.storyId(), stories);
            refer(path + ".creatorId", test.creatorId(), users);
        }, "acceptanceTests");
        each(document.docPages(), (page, path) -> {
            refer(path + ".parentId", page.parentId(), pages);
            refer(path + ".createdById", page.createdById(), users);
            refer(path + ".updatedById", page.updatedById(), users);
        }, "docPages");
        checkPageTree(document.docPages());
        each(document.comments(), (comment, path) -> {
            refer(path + ".authorId", comment.authorId(), users);
            if (comment.targetType() != null) {
                refer(path + ".targetId", comment.targetId(), switch (comment.targetType()) {
                    case STORY -> stories;
                    case TASK -> tasks;
                    case FEATURE -> features;
                    case DOC_PAGE -> pages;
                });
            }
        }, "comments");
        Set<String> files = new HashSet<>();
        each(document.attachments(), (attachment, path) -> {
            refer(path + ".createdById", attachment.createdById(), users);
            if (attachment.targetType() != null) {
                refer(path + ".targetId", attachment.targetId(), switch (attachment.targetType()) {
                    case STORY -> stories;
                    case TASK -> tasks;
                    case FEATURE -> features;
                    case RELEASE -> releases;
                    case SPRINT -> sprints;
                });
            }
            files.add(file(path, attachment.file(), ProjectExportService.ITEM_FILES, attachment.id()));
        }, "attachments");
        each(document.docAttachments(), (attachment, path) -> {
            refer(path + ".pageId", attachment.pageId(), pages);
            refer(path + ".createdById", attachment.createdById(), users);
            files.add(file(path, attachment.file(), ProjectExportService.DOC_FILES, attachment.id()));
        }, "docAttachments");
        return files;
    }

    // The file of an attachment is named after its id by the export: any other name is refused, so a document
    // cannot point the importer at an entry of its choice.
    private static String file(String path, String file, String folder, Long id) {
        String expected = folder + id;
        if (!expected.equals(file)) {
            throw ImportArchive.corrupted(path + ".file must be " + expected);
        }
        return expected;
    }

    private static void checkPageTree(List<DocPageData> pages) {
        checkChains(links(pages, DocPageData::id, DocPageData::parentId),
                "The documentation page %d is its own ancestor");
    }

    /** Refuses stories that depend on themselves through their dependencies; the iceScrum reader uses it too. */
    static void checkStoryDependencies(List<StoryData> stories) {
        checkChains(links(stories, StoryData::id, StoryData::dependsOnId),
                "The story %d depends on itself through its dependencies");
    }

    private static <T> Map<Long, Long> links(List<T> items, Function<T, Long> id, Function<T, Long> next) {
        Map<Long, Long> links = new HashMap<>();
        if (items != null) {
            items.stream().filter(Objects::nonNull).forEach(item -> links.put(id.apply(item), next.apply(item)));
        }
        return links;
    }

    // Each item points at one other at most, so a walk that meets an item of its own path has found a cycle; items
    // already cleared by an earlier walk end the walk, which keeps the check linear for long chains.
    private static void checkChains(Map<Long, Long> next, String cycle) {
        Set<Long> cleared = new HashSet<>();
        for (Long start : next.keySet()) {
            Set<Long> path = new HashSet<>();
            for (Long current = start; current != null && !cleared.contains(current); current = next.get(current)) {
                if (!path.add(current)) {
                    throw ImportArchive.corrupted(cycle.formatted(current));
                }
            }
            cleared.addAll(path);
        }
    }

    private static <T> Set<Long> ids(String list, Collection<T> items, Function<T, Long> id) {
        Set<Long> ids = new HashSet<>();
        if (items == null) {
            return ids;
        }
        for (T item : items) {
            Long value = item == null ? null : id.apply(item);
            if (value != null && !ids.add(value)) {
                throw ImportArchive.corrupted("The id " + value + " appears twice in " + list);
            }
        }
        return ids;
    }

    private static void refer(String path, Long id, Set<Long> targets) {
        if (id != null && !targets.contains(id)) {
            throw ImportArchive.corrupted(path + " " + id + " points at nothing in the file");
        }
    }

    private static void referAll(String path, List<Long> ids, Set<Long> targets) {
        if (ids != null) {
            ids.forEach(id -> refer(path, id, targets));
        }
    }

    @FunctionalInterface
    private interface ItemCheck<T> {
        void check(T item, String path);
    }

    private static <T> void each(List<T> items, ItemCheck<T> check, String list) {
        if (items == null) {
            return;
        }
        for (int index = 0; index < items.size(); index++) {
            T item = items.get(index);
            if (item != null) {
                check.check(item, list + "[" + index + "]");
            }
        }
    }

    private static String shorten(String message) {
        String text = message == null ? "" : message.replaceAll("\\s+", " ").strip();
        return text.length() > 200 ? text.substring(0, 200) + "..." : text;
    }
}
