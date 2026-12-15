// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.tbounsiar.kanop.api.service.IceScrumValues.bool;
import static org.tbounsiar.kanop.api.service.IceScrumValues.integer;
import static org.tbounsiar.kanop.api.service.IceScrumValues.integerOr;
import static org.tbounsiar.kanop.api.service.IceScrumValues.join;
import static org.tbounsiar.kanop.api.service.IceScrumValues.number;
import static org.tbounsiar.kanop.api.service.IceScrumValues.tags;
import static org.tbounsiar.kanop.api.service.IceScrumValues.text;

import java.math.BigDecimal;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.tbounsiar.kanop.api.dto.Colors;
import org.tbounsiar.kanop.api.dto.ImportIssue;
import org.tbounsiar.kanop.api.dto.ImportMessage;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.AcceptanceTestData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.ActorData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.AttachmentData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.CommentData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.FeatureData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.PreferencesData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.ProjectData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.ReleaseData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.SprintData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.StoryData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.TaskData;
import org.tbounsiar.kanop.api.model.AcceptanceTestState;
import org.tbounsiar.kanop.api.model.FeatureType;
import org.tbounsiar.kanop.api.model.PlanningPokerType;
import org.tbounsiar.kanop.api.model.ProjectType;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.StoryType;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.api.model.TaskType;
import org.tbounsiar.kanop.api.model.TimeboxState;
import org.tbounsiar.kanop.api.service.IceScrumFile.RawAttachment;
import org.tbounsiar.kanop.api.service.IceScrumFile.RawComment;
import org.tbounsiar.kanop.api.service.IceScrumFile.RawRelease;
import org.tbounsiar.kanop.api.service.IceScrumFile.RawSprint;
import org.tbounsiar.kanop.api.service.IceScrumFile.RawStory;
import org.tbounsiar.kanop.api.service.IceScrumFile.RawTask;
import org.tbounsiar.kanop.api.service.IceScrumReader.IceScrumExport;
import org.tbounsiar.kanop.common.Hashes;

/**
 * Turns what was read from an iceScrum export into the document of a Kanop export: numeric states and types become
 * Kanop's, dates are read in the project's time zone, references to items not in the file are dropped, and texts are
 * fitted to Kanop's limits. Every change is counted for the preview warnings.
 */
final class IceScrumMapper {

    static final String ATTACHMENTS = "attachments/";

    private static final Pattern EXTENSION = Pattern.compile("[A-Za-z0-9]{1,10}");
    // Bounded so a description of many unclosed "A[1-" cannot make the search quadratic; an actor name is at most
    // 100 characters.
    private static final Pattern ACTOR_MARKUP = Pattern.compile("A\\[(\\d{1,10})-([^\\]\\r\\n]{1,100})]");
    private static final Pattern TEXTILE_PARAGRAPH = Pattern.compile("(?m)^p\\. ");
    private static final String OLD_TASK_COLOR = "#f9f157";
    private static final String TASK_COLOR = "#ffcc01";
    private static final String FEATURE_COLOR = "#0067e8";

    private final IceScrumFile file;
    private final ImportArchive archive;
    private final ZoneId zone;
    private final Set<Integer> storyUids = new HashSet<>();
    private final Set<Integer> taskUids = new HashSet<>();
    private final Set<Long> sprintIds = new HashSet<>();
    /** The sprint each story keeps once mapped (null when its state takes it out of the sprint). */
    private final Map<Integer, Long> storySprints = new HashMap<>();
    private final Set<Long> releaseIds = new HashSet<>();
    private boolean textile;

    private IceScrumMapper(IceScrumFile file, ImportArchive archive) {
        this.file = file;
        this.archive = archive;
        ZoneId fileZone = zone(text(file.preferences, "timezone"));
        this.zone = fileZone == null ? ZoneOffset.UTC : fileZone;
    }

    /** The document; {@code archive} is null for a bare XML file, whose attachments are then left out. */
    static IceScrumExport map(IceScrumFile file, ImportArchive archive) {
        return new IceScrumMapper(file, archive).result();
    }

    private IceScrumExport result() {
        file.stories.forEach(story -> storyUids.add(story.uid()));
        List<ReleaseData> releases = fitted(file.releases.stream().map(this::release).toList());
        releases.forEach(release -> releaseIds.add(release.id()));
        List<SprintData> sprints = fitted(numberedSprints());
        sprints.forEach(sprint -> sprintIds.add(sprint.id()));
        List<StoryData> stories = fitted(file.stories.stream().map(this::story).toList());
        List<TaskData> tasks = fitted(file.tasks.stream().map(this::task).filter(Objects::nonNull).toList());
        tasks.forEach(task -> taskUids.add(task.uid()));
        List<AcceptanceTestData> tests = fitted(file.acceptanceTests.stream()
                .filter(test -> storyUids.contains(test.storyUid()))
                .map(test -> new AcceptanceTestData((long) test.uid(), test.uid(), (long) test.storyUid(),
                        text(test.fields(), "name"), textile(test.fields(), "description"),
                        testState(test.fields().get("state")), integerOr(test.fields().get("rank"), 0),
                        file.userOfUid(test.creator()), null))
                .toList());
        List<ActorData> actors = fitted(file.actors.entrySet().stream()
                .map(actor -> new ActorData((long) actor.getKey(), actor.getKey(), actor.getValue(), null)).toList());
        ProjectExportDocument document = new ProjectExportDocument(ProjectExportDocument.FORMAT,
                ProjectExportDocument.FORMAT_VERSION, null, null, null, fitted(project()), fitted(preferences()),
                List.copyOf(file.users.values()), file.members, List.of(), List.of(), List.of(), List.of(), releases,
                sprints, fitted(features()), actors, stories, tasks, tests, List.of(), fitted(comments()),
                fitted(attachments()), List.of());
        return new IceScrumExport(document, file.version, warnings());
    }

    private <T extends Record> T fitted(T record) {
        return ExportRecordLimits.fit(record, cut -> file.dropped(ImportIssue.ICESCRUM_VALUES_CUT,
                "field", cut.field(), "label", cut.label()));
    }

    private <T extends Record> List<T> fitted(List<T> records) {
        return records.stream().map(this::fitted).toList();
    }

    private ProjectData project() {
        Map<String, String> project = file.project;
        LocalDate start = date(project, "startDate");
        if (start == null) {
            start = date(project, "dateCreated");
        }
        Integer poker = integer(project.get("planningPokerGameType"));
        if (poker != null && poker == 2) {
            file.dropped(ImportIssue.ICESCRUM_POKER_SCALE);
        }
        Map<String, String> team = file.team == null ? Map.of() : file.team;
        return new ProjectData(null, text(project, "pkey"), text(project, "name"), textile(project, "description"),
                start, date(project, "endDate"), bool(file.preferences, "hidden"), false,
                poker != null && poker == 0 ? PlanningPokerType.INTEGER : PlanningPokerType.FIBONACCI,
                ProjectType.SCRUM, text(team, "name"), text(team, "description"), file.teamOwnerId,
                created(project));
    }

    private PreferencesData preferences() {
        Map<String, String> preferences = file.preferences;
        int duration = integerOr(preferences.get("estimatedSprintsDuration"), 14);
        String timeZone = text(preferences, "timezone");
        if (timeZone != null && zone(timeZone) == null) {
            file.dropped(ImportIssue.ICESCRUM_TIME_ZONE, "zone", IceScrumValues.shortened(timeZone, 40));
            timeZone = null;
        }
        return new PreferencesData(bool(preferences, "noEstimation"), bool(preferences, "autoDoneStory"),
                bool(preferences, "assignOnCreateTask"), bool(preferences, "assignOnBeginTask"),
                Math.clamp(integerOr(preferences.get("limitUrgentTasks"), 0), 0, 100),
                Math.clamp(duration, 1, 60), timeZone,
                bool(preferences, "displayUrgentTasks"), bool(preferences, "displayRecurrentTasks"));
    }

    private ReleaseData release(RawRelease release) {
        Map<String, String> fields = release.fields();
        return new ReleaseData(release.id(), text(fields, "name"),
                join(textile(fields, "vision"), textile(fields, "goal"), textile(fields, "description")),
                date(fields, "startDate"), date(fields, "endDate"), timebox(fields.get("state")),
                integerOr(fields.get("orderNumber"), 0), instant(fields, "inProgressDate"),
                instant(fields, "doneDate"), created(fields));
    }

    // iceScrum numbers sprints inside their release; Kanop numbers them across the project.
    private List<SprintData> numberedSprints() {
        Map<Long, Integer> releaseOrder = new HashMap<>();
        file.releases.forEach(release -> releaseOrder.put(release.id(),
                integerOr(release.fields().get("orderNumber"), 0)));
        List<RawSprint> ordered = file.sprints.stream()
                .sorted(Comparator.<RawSprint>comparingInt(sprint -> releaseOrder.getOrDefault(sprint.releaseId(), 0))
                        .thenComparingLong(RawSprint::releaseId)
                        .thenComparingInt(sprint -> integerOr(sprint.fields().get("orderNumber"), 0)))
                .toList();
        List<SprintData> numbered = new ArrayList<>();
        for (RawSprint sprint : ordered) {
            Map<String, String> fields = sprint.fields();
            numbered.add(new SprintData(sprint.id(), sprint.releaseId(), integerOr(fields.get("orderNumber"), 0),
                    numbered.size() + 1, join(textile(fields, "goal"), textile(fields, "description")),
                    date(fields, "startDate"), date(fields, "endDate"), timebox(fields.get("state")),
                    decimal(fields, "velocity"), decimal(fields, "capacity"),
                    decimal(fields, "initialRemainingTime"), text(fields, "deliveredVersion"),
                    textile(fields, "retrospective"), textile(fields, "doneDefinition"),
                    instant(fields, "inProgressDate"), instant(fields, "doneDate"), created(fields)));
        }
        return numbered;
    }

    private List<FeatureData> features() {
        return file.features.entrySet().stream().map(feature -> {
            int uid = feature.getKey();
            Map<String, String> fields = feature.getValue();
            String color = text(fields, "color");
            Integer type = integer(fields.get("type"));
            return new FeatureData((long) uid, uid, text(fields, "name"), textile(fields, "description"),
                    textile(fields, "notes"), color == null || !color.matches(Colors.REQUIRED) ? FEATURE_COLOR : color,
                    integerOr(fields.get("value"), 0),
                    type != null && type == 1 ? FeatureType.ENABLER : FeatureType.FUNCTIONAL,
                    integerOr(fields.get("rank"), 0), file.featureRelease.get(uid), instant(fields, "doneDate"),
                    tags(fields), created(fields));
        }).toList();
    }

    private StoryData story(RawStory story) {
        Map<String, String> fields = story.fields();
        Set<Long> actorIds = new LinkedHashSet<>();
        story.actors().forEach(uid -> linkActor(uid, actorIds));
        String description = textile(fields, "description");
        if (description != null) {
            Matcher markup = ACTOR_MARKUP.matcher(description);
            StringBuilder plain = new StringBuilder();
            while (markup.find()) {
                linkActor(integer(markup.group(1)), actorIds);
                markup.appendReplacement(plain, Matcher.quoteReplacement(markup.group(2)));
            }
            markup.appendTail(plain);
            description = plain.toString();
        }
        Integer feature = integer(story.refs().get("feature"));
        Integer dependsOn = integer(story.refs().get("dependsOn"));
        if (dependsOn != null && (!storyUids.contains(dependsOn) || dependsOn == story.uid())) {
            file.dropped(ImportIssue.ICESCRUM_DEPENDENCIES);
            dependsOn = null;
        }
        List<Long> followers = story.followers().stream().map(file::userOfUid).filter(Objects::nonNull)
                .distinct().toList();
        StoryState state = storyState(fields.get("state"), story.sprintId() != null);
        Long sprintId = state.ordinal() >= StoryState.PLANNED.ordinal() ? story.sprintId() : null;
        storySprints.put(story.uid(), sprintId);
        return new StoryData((long) story.uid(), story.uid(), text(fields, "name"), description,
                textile(fields, "notes"), storyType(fields.get("type")), state, integerOr(fields.get("rank"), 0),
                decimal(fields, "effort"), integerOr(fields.get("value"), 0), text(fields, "origin"),
                text(fields, "affectVersion"), null, file.userOfUid(story.refs().get("creator")),
                feature != null && file.features.containsKey(feature) ? (long) feature : null,
                sprintId,
                dependsOn == null ? null : (long) dependsOn, null, 0, null, tags(fields), followers,
                List.copyOf(actorIds), instant(fields, "suggestedDate"), instant(fields, "acceptedDate"),
                instant(fields, "estimatedDate"), instant(fields, "plannedDate"), instant(fields, "inProgressDate"),
                instant(fields, "doneDate"), created(fields));
    }

    private void linkActor(Integer uid, Set<Long> actorIds) {
        if (uid != null && file.actors.containsKey(uid)) {
            actorIds.add((long) uid);
        } else {
            file.dropped(ImportIssue.ICESCRUM_ACTOR_LINKS);
        }
    }

    private StoryState storyState(String state, boolean inSprint) {
        Integer value = integer(state);
        if (value == null) {
            return inSprint ? StoryState.PLANNED : StoryState.SUGGESTED;
        }
        if (value >= 4 && value <= 7 && !inSprint) {
            file.dropped(ImportIssue.ICESCRUM_OUTSIDE_SPRINT);
            return StoryState.ESTIMATED;
        }
        return switch (value) {
            case -1 -> {
                file.dropped(ImportIssue.ICESCRUM_FROZEN);
                yield StoryState.SUGGESTED;
            }
            case 2 -> StoryState.ACCEPTED;
            case 3 -> StoryState.ESTIMATED;
            case 4 -> StoryState.PLANNED;
            case 5 -> StoryState.IN_PROGRESS;
            case 6 -> {
                file.dropped(ImportIssue.ICESCRUM_IN_REVIEW);
                yield StoryState.IN_PROGRESS;
            }
            case 7 -> StoryState.DONE;
            default -> StoryState.SUGGESTED;
        };
    }

    private static StoryType storyType(String type) {
        Integer value = integer(type);
        return value == null ? StoryType.USER_STORY : switch (value) {
            case 2 -> StoryType.DEFECT;
            case 3 -> StoryType.TECHNICAL;
            default -> StoryType.USER_STORY;
        };
    }

    private TaskData task(RawTask task) {
        Map<String, String> fields = task.fields();
        Long storyId = task.storyUid() != null && storyUids.contains(task.storyUid()) ? (long) task.storyUid() : null;
        Long sprintId = task.sprint() != null && file.sprintIds.containsKey(task.sprint())
                ? file.sprintIds.get(task.sprint()) : task.enclosingSprint();
        if (task.storyUid() == null && sprintId == null) {
            file.dropped(ImportIssue.ICESCRUM_ORPHAN_TASKS);
            return null;
        }
        TaskState state = taskState(fields.get("state"));
        // Kanop keeps an unfinished task in the sprint of its story; a done one may stay where it was done.
        if (storyId != null && state != TaskState.DONE
                && !Objects.equals(sprintId, storySprints.get(task.storyUid()))) {
            file.dropped(ImportIssue.ICESCRUM_TASK_SPRINT);
            sprintId = storySprints.get(task.storyUid());
        }
        TaskType type = TaskType.STORY;
        if (storyId == null) {
            Integer value = integer(fields.get("type"));
            type = value != null && value == 10 ? TaskType.RECURRENT : TaskType.URGENT;
        }
        String color = text(fields, "color");
        if (OLD_TASK_COLOR.equalsIgnoreCase(color)) {
            color = TASK_COLOR;
        }
        if (color != null && !color.matches(Colors.REQUIRED)) {
            color = null;
        }
        return new TaskData((long) task.uid(), task.uid(), storyId, sprintId, type, state,
                integerOr(fields.get("rank"), 0), text(fields, "name"), textile(fields, "description"),
                textile(fields, "notes"), decimal(fields, "estimation"), decimal(fields, "initial"),
                decimal(fields, "spent"), bool(fields, "blocked"), color,
                file.userOfUid(task.refs().get("responsible")), file.userOfUid(task.refs().get("creator")), null,
                tags(fields), instant(fields, "inProgressDate"), instant(fields, "doneDate"), created(fields));
    }

    private static TaskState taskState(String state) {
        Integer value = integer(state);
        return value == null ? TaskState.TODO : switch (value) {
            case 1 -> TaskState.IN_PROGRESS;
            case 2 -> TaskState.DONE;
            default -> TaskState.TODO;
        };
    }

    private static AcceptanceTestState testState(String state) {
        Integer value = integer(state);
        return value == null ? AcceptanceTestState.TO_CHECK : switch (value) {
            case 5 -> AcceptanceTestState.FAILED;
            case 10 -> AcceptanceTestState.SUCCESS;
            default -> AcceptanceTestState.TO_CHECK;
        };
    }

    private List<CommentData> comments() {
        List<CommentData> result = new ArrayList<>();
        for (RawComment comment : file.comments) {
            String body = textile(comment.fields(), "body");
            if (!exists(comment.type().name(), comment.targetUid()) || body == null) {
                file.dropped(ImportIssue.ICESCRUM_COMMENTS);
                continue;
            }
            result.add(new CommentData((long) result.size() + 1, comment.type(), (long) comment.targetUid(),
                    poster(comment.fields()), body, instant(comment.fields(), "dateCreated"), null));
        }
        return result;
    }

    private List<AttachmentData> attachments() {
        if (file.attachments.isEmpty()) {
            return List.of();
        }
        if (archive == null) {
            file.attachments.forEach(attachment -> file.dropped(ImportIssue.ICESCRUM_FILES_NOT_IN_XML));
            return List.of();
        }
        List<AttachmentData> result = new ArrayList<>();
        for (RawAttachment attachment : file.attachments) {
            String entry = entry(attachment);
            if (!exists(attachment.type().name(), attachment.target()) || entry == null) {
                file.dropped(ImportIssue.ICESCRUM_FILES_MISSING);
                continue;
            }
            // Only a file the archive declares too large is left out; any other archive error refuses the import.
            if (archive.declaredSize(entry) > ItemAttachmentLimits.MAX_BYTES) {
                file.dropped(ImportIssue.ICESCRUM_FILES_TOO_LARGE, "max",
                        ImportArchive.size(ItemAttachmentLimits.MAX_BYTES));
                continue;
            }
            byte[] bytes = archive.read(entry, ItemAttachmentLimits.MAX_BYTES);
            if (bytes.length == 0) {
                file.dropped(ImportIssue.ICESCRUM_FILES_EMPTY);
                continue;
            }
            Map<String, String> fields = attachment.fields();
            String name = text(fields, "inputName");
            result.add(new AttachmentData((long) result.size() + 1, attachment.type(), attachment.target(),
                    name == null ? entry.substring(ATTACHMENTS.length()) : name, null, bytes.length,
                    Hashes.sha256Hex(bytes), poster(fields), instant(fields, "dateCreated"), entry));
        }
        return result;
    }

    // The entry name is built from the id and a checked extension, never taken from the XML as it is.
    private String entry(RawAttachment attachment) {
        Integer id = integer(attachment.id());
        if (id == null || id < 0) {
            return null;
        }
        String extension = text(attachment.fields(), "ext");
        String name = ATTACHMENTS + id;
        if (extension != null && EXTENSION.matcher(extension).matches()
                && archive.contains(name + "." + extension)) {
            return name + "." + extension;
        }
        return archive.contains(name) ? name : null;
    }

    /** Whether the item a comment or file belongs to is imported; both target types share these names. */
    private boolean exists(String type, long target) {
        return switch (type) {
            case "STORY" -> storyUids.contains((int) target);
            case "TASK" -> taskUids.contains((int) target);
            case "FEATURE" -> file.features.containsKey((int) target);
            case "SPRINT" -> sprintIds.contains(target);
            case "RELEASE" -> releaseIds.contains(target);
            default -> false;
        };
    }

    /** {@code posterId} is the user's {@code <id>}, not its uid. */
    private Long poster(Map<String, String> fields) {
        Long poster = number(fields.get("posterId"));
        return poster != null && file.users.containsKey(poster) ? poster : null;
    }

    /** Textile kept as text: only the paragraph prefix goes. */
    private String textile(Map<String, String> fields, String name) {
        String value = text(fields, name);
        if (value == null) {
            return null;
        }
        Matcher matcher = TEXTILE_PARAGRAPH.matcher(value);
        if (matcher.find()) {
            textile = true;
            return matcher.replaceAll("");
        }
        return value;
    }

    private BigDecimal decimal(Map<String, String> fields, String name) {
        String value = text(fields, name);
        BigDecimal number = IceScrumValues.decimal(value, 2);
        if (value != null && number == null) {
            file.dropped(ImportIssue.ICESCRUM_NUMBERS);
        }
        return number;
    }

    private LocalDateTime dateTime(Map<String, String> fields, String name) {
        String value = text(fields, name);
        LocalDateTime parsed = IceScrumValues.dateTime(value);
        if (value != null && parsed == null) {
            file.dropped(ImportIssue.ICESCRUM_DATES);
        }
        return parsed;
    }

    private LocalDate date(Map<String, String> fields, String name) {
        LocalDateTime value = dateTime(fields, name);
        return value == null ? null : value.toLocalDate();
    }

    private Instant instant(Map<String, String> fields, String name) {
        LocalDateTime value = dateTime(fields, name);
        return value == null ? null : value.atZone(zone).toInstant();
    }

    private Instant created(Map<String, String> fields) {
        Instant created = instant(fields, "dateCreated");
        return created != null ? created : instant(fields, "todoDate");
    }

    private static TimeboxState timebox(String state) {
        Integer value = integer(state);
        return value == null ? TimeboxState.WAIT : switch (value) {
            case 2 -> TimeboxState.IN_PROGRESS;
            case 3 -> TimeboxState.DONE;
            default -> TimeboxState.WAIT;
        };
    }

    /** The zone, or null when there is none or Java does not know it. */
    private static ZoneId zone(String name) {
        try {
            return name == null ? null : ZoneId.of(name);
        } catch (DateTimeException exception) {
            return null;
        }
    }

    private List<ImportMessage> warnings() {
        List<ImportMessage> warnings = new ArrayList<>(file.droppedWarnings());
        if (textile) {
            warnings.add(ImportMessage.of(ImportIssue.ICESCRUM_TEXTILE));
        }
        warnings.add(ImportMessage.of(ImportIssue.ICESCRUM_HISTORY));
        warnings.add(ImportMessage.of(ImportIssue.ICESCRUM_PRIVATE_DATA));
        return warnings;
    }
}
