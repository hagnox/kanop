// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.lang.reflect.RecordComponent;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.ImportIssue;
import org.tbounsiar.kanop.api.dto.ImportMessage;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.AttachmentData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.DocAttachmentData;
import org.tbounsiar.kanop.api.exception.ValidationMessages;
import org.tbounsiar.kanop.api.model.AttachmentTargetType;
import org.tbounsiar.kanop.api.model.BoardType;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.Tag;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.api.model.TimeboxState;
import org.tbounsiar.kanop.config.LimitsProperties;

/**
 * The values of a readable document that break a rule of Kanop: the Bean Validation of the REST requests, then the
 * rules the services enforce (unique names and numbers, one running release or sprint, attachment sizes and
 * counts). Each error names its place in the document, such as {@code stories[3].name}; nothing is cut or renamed,
 * the importer fixes the file or gives up.
 */
@Component
@RequiredArgsConstructor
public class ProjectImportValidator {

    public static final int MAX_ERRORS = 100;
    private static final LocalDate FIRST_DAY = LocalDate.of(1900, 1, 1);
    private static final LocalDate LAST_DAY = LocalDate.of(9999, 12, 31);

    private final Validator validator;
    private final LimitsProperties limits;

    public List<ImportMessage> errors(ProjectExportDocument document) {
        List<ImportMessage> errors = new ArrayList<>();
        validator.validate(document).stream()
                .sorted(Comparator.comparing(violation -> violation.getPropertyPath().toString()))
                .map(ProjectImportValidator::describe)
                .forEach(errors::add);
        if (errors.isEmpty()) {
            rules(document, errors);
            if (document.docPages().size() > limits.docPages()) {
                errors.add(ImportMessage.of(ImportIssue.DOC_PAGE_COUNT, "count", document.docPages().size(), "max",
                        limits.docPages()));
            }
        }
        if (errors.size() > MAX_ERRORS) {
            int more = errors.size() - MAX_ERRORS;
            List<ImportMessage> first = new ArrayList<>(errors.subList(0, MAX_ERRORS));
            first.add(ImportMessage.of(ImportIssue.MORE_ERRORS, "count", more));
            return first;
        }
        return errors;
    }

    private static ImportMessage describe(ConstraintViolation<?> violation) {
        ValidationMessages.Rule rule = ValidationMessages.rule(violation);
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("path", violation.getPropertyPath().toString());
        params.put("rule", rule.text());
        params.put("check", rule.code());
        params.putAll(rule.params());
        return ImportMessage.of(ImportIssue.INVALID_VALUE, params);
    }

    private static void rules(ProjectExportDocument document, List<ImportMessage> errors) {
        unique(errors, "stories", document.stories(), story -> key(story.name()), "name");
        unique(errors, "stories", document.stories(), story -> story.uid(), "uid");
        unique(errors, "features", document.features(), feature -> key(feature.name()), "name");
        unique(errors, "features", document.features(), feature -> feature.uid(), "uid");
        unique(errors, "actors", optional(document.actors()), actor -> key(actor.name()), "name");
        unique(errors, "actors", optional(document.actors()), actor -> actor.uid(), "uid");
        unique(errors, "releases", document.releases(), release -> key(release.name()), "name");
        unique(errors, "releases", document.releases(), release -> release.orderNumber(), "orderNumber");
        unique(errors, "sprints", document.sprints(), sprint -> sprint.number(), "number");
        unique(errors, "tasks", document.tasks(), task -> task.uid(), "uid");
        unique(errors, "acceptanceTests", document.acceptanceTests(), test -> test.uid(), "uid");
        unique(errors, "docPages", document.docPages(), page -> page.uid(), "uid");
        unique(errors, "tags", document.tags(), tag -> key(tag.name()), "name");
        unique(errors, "storyTemplates", document.storyTemplates(), template -> key(template.name()), "name");
        unique(errors, "notesTemplates", optional(document.notesTemplates()), template -> key(template.name()),
                "name");
        unique(errors, "boardColumns", document.boardColumns(),
                column -> column.board() + "/" + key(column.name()), "name");

        each(document.members(), "members", (member, path) -> {
            if (member.projectRole() == ProjectRole.SCRUM_MASTER || member.projectRole() == ProjectRole.TEAM_MEMBER) {
                errors.add(ImportMessage.of(ImportIssue.PROJECT_ROLE, "path", path + ".projectRole"));
            }
        });
        each(document.tags(), "tags", (tag, path) -> {
            if (!Tag.PALETTE.contains(tag.color().toLowerCase(Locale.ROOT))) {
                errors.add(ImportMessage.of(ImportIssue.TAG_COLOR, "path", path + ".color", "colors",
                        String.join(", ", Tag.PALETTE)));
            }
        });
        each(document.releases(), "releases", (release, path) -> dates(errors, path, release.startDate(),
                release.endDate()));
        each(document.sprints(), "sprints", (sprint, path) -> dates(errors, path, sprint.startDate(),
                sprint.endDate()));
        if (document.releases().stream().filter(release -> release.state() == TimeboxState.IN_PROGRESS).count() > 1) {
            errors.add(ImportMessage.of(ImportIssue.RELEASES_IN_PROGRESS));
        }
        if (document.sprints().stream().filter(sprint -> sprint.state() == TimeboxState.IN_PROGRESS).count() > 1) {
            errors.add(ImportMessage.of(ImportIssue.SPRINTS_IN_PROGRESS));
        }
        if (document.project().endDate() != null) {
            dates(errors, "project", document.project().startDate(), document.project().endDate());
        }
        timeZone(document, errors);
        planning(document, errors);
        attachments(document, errors);
        dateRanges(errors, "", document);
    }

    // Dates outside these years are no real planning dates; refused here, they cannot fail the import at the
    // database or break the date arithmetic of the boards and charts later.
    private static void dateRanges(List<ImportMessage> errors, String path, Object value) {
        switch (value) {
            case LocalDate date -> inRange(errors, path, date.isBefore(FIRST_DAY) || date.isAfter(LAST_DAY));
            case Instant instant -> inRange(errors, path, instant.isBefore(FIRST_DAY.atStartOfDay(ZoneOffset.UTC)
                    .toInstant()) || !instant.isBefore(LAST_DAY.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant()));
            case List<?> items -> {
                for (int index = 0; index < items.size(); index++) {
                    if (items.get(index) != null) {
                        dateRanges(errors, path + "[" + index + "]", items.get(index));
                    }
                }
            }
            case Record record -> {
                for (RecordComponent component : record.getClass().getRecordComponents()) {
                    Object field = read(component, record);
                    if (field != null) {
                        dateRanges(errors, (path.isEmpty() ? "" : path + ".") + component.getName(), field);
                    }
                }
            }
            default -> {
            }
        }
    }

    private static void inRange(List<ImportMessage> errors, String path, boolean outside) {
        if (outside) {
            errors.add(ImportMessage.of(ImportIssue.YEAR_RANGE, "path", path, "first", FIRST_DAY.getYear(), "last",
                    LAST_DAY.getYear()));
        }
    }

    private static Object read(RecordComponent component, Record record) {
        try {
            return component.getAccessor().invoke(record);
        } catch (ReflectiveOperationException exception) {
            throw new IllegalStateException("Cannot read " + component, exception);
        }
    }

    private static void timeZone(ProjectExportDocument document, List<ImportMessage> errors) {
        String zone = document.preferences() == null ? null : document.preferences().timeZone();
        if (zone == null || zone.isBlank()) {
            return;
        }
        try {
            ZoneId.of(zone);
        } catch (DateTimeException exception) {
            errors.add(ImportMessage.of(ImportIssue.TIME_ZONE, "path", "preferences.timeZone", "zone", zone));
        }
    }

    // The rules the services keep on every later change, so that the board and the planning screens never meet
    // an item they could not have made themselves.
    private static void planning(ProjectExportDocument document, List<ImportMessage> errors) {
        Map<Long, BoardType> boards = new HashMap<>();
        document.boardColumns().forEach(column -> boards.put(column.id(), column.board()));
        Map<Long, Long> storySprints = new HashMap<>();
        each(document.stories(), "stories", (story, path) -> {
            storySprints.put(story.id(), story.sprintId());
            if (story.state() == StoryState.SUGGESTED && story.sprintId() != null) {
                errors.add(ImportMessage.of(ImportIssue.SUGGESTED_IN_SPRINT, "path", path + ".sprintId"));
            }
            if (story.kanbanColumnId() != null && boards.get(story.kanbanColumnId()) != BoardType.KANBAN) {
                errors.add(ImportMessage.of(ImportIssue.STORY_COLUMN, "path", path + ".kanbanColumnId"));
            }
        });
        each(document.tasks(), "tasks", (task, path) -> {
            // A done task stays in its sprint when its story goes back to the backlog (PlanningSupport.sendToBacklog).
            if (task.storyId() != null && task.state() != TaskState.DONE
                    && !Objects.equals(task.sprintId(), storySprints.get(task.storyId()))) {
                errors.add(ImportMessage.of(ImportIssue.TASK_SPRINT, "path", path + ".sprintId"));
            }
            if (task.boardColumnId() != null && boards.get(task.boardColumnId()) != BoardType.SCRUM) {
                errors.add(ImportMessage.of(ImportIssue.TASK_COLUMN, "path", path + ".boardColumnId"));
            }
        });
    }

    private static void attachments(ProjectExportDocument document, List<ImportMessage> errors) {
        long total = 0;
        Map<Map.Entry<AttachmentTargetType, Long>, Integer> perItem = new HashMap<>();
        for (int index = 0; index < document.attachments().size(); index++) {
            AttachmentData attachment = document.attachments().get(index);
            size(errors, "attachments[" + index + "]", attachment.size());
            total += attachment.size();
            perItem.merge(Map.entry(attachment.targetType(), attachment.targetId()), 1, Integer::sum);
        }
        Map<Long, Integer> perPage = new HashMap<>();
        for (int index = 0; index < document.docAttachments().size(); index++) {
            DocAttachmentData attachment = document.docAttachments().get(index);
            size(errors, "docAttachments[" + index + "]", attachment.size());
            total += attachment.size();
            perPage.merge(attachment.pageId(), 1, Integer::sum);
        }
        perItem.forEach((item, count) -> {
            if (count > ItemAttachmentService.MAX_PER_ITEM) {
                errors.add(ImportMessage.of(ImportIssue.ITEM_ATTACHMENT_COUNT, "target",
                        item.getKey().name().toLowerCase(Locale.ROOT).replace('_', ' '), "targetId", item.getValue(),
                        "count", count, "max", ItemAttachmentService.MAX_PER_ITEM));
            }
        });
        perPage.forEach((page, count) -> {
            if (count > DocAttachmentService.MAX_PER_PAGE) {
                errors.add(ImportMessage.of(ImportIssue.PAGE_ATTACHMENT_COUNT, "pageId", page, "count", count, "max",
                        DocAttachmentService.MAX_PER_PAGE));
            }
        });
        if (total > AttachmentQuota.MAX_PROJECT_BYTES) {
            errors.add(ImportMessage.of(ImportIssue.ATTACHMENTS_TOO_HEAVY, "max",
                    ImportArchive.size(AttachmentQuota.MAX_PROJECT_BYTES)));
        }
    }

    private static void size(List<ImportMessage> errors, String path, int size) {
        if (size < 1 || size > ItemAttachmentLimits.MAX_BYTES) {
            errors.add(ImportMessage.of(ImportIssue.ATTACHMENT_SIZE, "path", path + ".size", "max",
                    ImportArchive.size(ItemAttachmentLimits.MAX_BYTES)));
        }
    }

    private static void dates(List<ImportMessage> errors, String path, LocalDate start, LocalDate end) {
        if (end.isBefore(start)) {
            errors.add(ImportMessage.of(ImportIssue.END_BEFORE_START, "path", path + ".endDate"));
        }
    }

    private static <T> void unique(List<ImportMessage> errors, String list, List<T> items, Function<T, Object> key,
                                   String field) {
        Set<Object> seen = new HashSet<>();
        for (int index = 0; index < items.size(); index++) {
            if (!seen.add(key.apply(items.get(index)))) {
                errors.add(ImportMessage.of(ImportIssue.DUPLICATE, "path", list + "[" + index + "]." + field, "field",
                        field));
            }
        }
    }

    @FunctionalInterface
    private interface ItemCheck<T> {
        void check(T item, String path);
    }

    private static <T> void each(List<T> items, String list, ItemCheck<T> check) {
        for (int index = 0; index < items.size(); index++) {
            check.check(items.get(index), list + "[" + index + "]");
        }
    }

    private static <T> List<T> optional(List<T> items) {
        return items == null ? List.of() : items;
    }

    private static String key(String name) {
        return name.strip().toLowerCase(Locale.ROOT);
    }
}
