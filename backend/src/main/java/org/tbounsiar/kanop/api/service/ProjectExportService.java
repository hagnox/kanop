// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.AcceptanceTestData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.ActorData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.AttachmentData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.BoardColumnData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.CommentData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.DocAttachmentData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.DocPageData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.FeatureData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.MemberData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.PreferencesData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.ProjectData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.ReleaseData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.SprintData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.StoryData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.NotesTemplateData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.NotesTemplateSectionData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.StoryTemplateData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.StoryTemplateTaskData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.TagData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.TaskData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.UserData;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AttachmentTargetType;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.BaseEntity;
import org.tbounsiar.kanop.api.model.BoardType;
import org.tbounsiar.kanop.api.model.Comment;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.api.model.DocAttachment;
import org.tbounsiar.kanop.api.model.ItemAttachment;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectPreferences;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.BoardColumnRepository;
import org.tbounsiar.kanop.api.repository.DocAttachmentContentRepository;
import org.tbounsiar.kanop.api.repository.ItemAttachmentContentRepository;
import org.tbounsiar.kanop.api.repository.ProjectExportRepository;
import org.tbounsiar.kanop.api.repository.ProjectExportRepository.Link;
import org.tbounsiar.kanop.api.repository.ProjectMemberRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.ReleaseRepository;
import org.tbounsiar.kanop.api.repository.SprintRepository;
import org.tbounsiar.kanop.api.repository.NotesTemplateRepository;
import org.tbounsiar.kanop.api.repository.StoryTemplateRepository;
import org.tbounsiar.kanop.api.repository.TeamMemberRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import tools.jackson.databind.json.JsonMapper;

/**
 * Export of a whole project as a zip: {@code project.json} ({@link ProjectExportDocument}) and the bytes of every
 * attachment under {@code attachments/items/<id>} and {@code attachments/docs/<id>}. Entry names never come from
 * user input, so an import can trust them. Product owner and scrum master only; an archived project can be exported.
 */
@Service
@RequiredArgsConstructor
public class ProjectExportService {

    public static final String DOCUMENT_ENTRY = "project.json";
    public static final String ITEM_FILES = "attachments/items/";
    public static final String DOC_FILES = "attachments/docs/";
    public static final long MAX_ARCHIVE_FILE_BYTES = 32L * 1024 * 1024;

    /** A zip built in memory. */
    public record Archive(String fileName, byte[] content) {
    }

    private final ProjectRepository projects;
    private final ProjectPreferencesService preferences;
    private final TeamMemberRepository teamMembers;
    private final ProjectMemberRepository projectMembers;
    private final UserRepository users;
    private final BoardColumnRepository boardColumns;
    private final StoryTemplateRepository storyTemplates;
    private final NotesTemplateRepository notesTemplates;
    private final ReleaseRepository releases;
    private final SprintRepository sprints;
    private final ProjectExportRepository items;
    private final ItemAttachmentContentRepository itemContents;
    private final DocAttachmentContentRepository docContents;
    private final AuditTrail auditTrail;
    private final JsonMapper jsonMapper;
    private final Clock clock;

    /** {@code <KEY>-yyyy-MM-dd.zip}: the key is uppercase letters and digits only, so the name is safe as is. */
    @PreAuthorize("@security.visible(#projectId) and @security.isPoOrSm(#projectId)")
    @Transactional(readOnly = true)
    public String fileName(Long projectId) {
        return fileName(project(projectId));
    }

    private String fileName(Project project) {
        return project.getPkey() + "-" + LocalDate.now(clock) + ".zip";
    }

    /**
     * Writes the zip and records the export in the audit trail. The document is built before the first byte is
     * written, so a refusal or a missing project still answers as an error; file contents are read while they are
     * written. The stream is not closed here.
     */
    @PreAuthorize("@security.visible(#projectId) and @security.isPoOrSm(#projectId)")
    @Transactional
    public void write(Long projectId, OutputStream out) throws IOException {
        Project project = project(projectId);
        writeZip(project, build(project), out);
    }

    /**
     * The whole zip in memory, for clients that cannot download a file (MCP): refused with EXPORT_TOO_LARGE when
     * the files of the project weigh more than {@link #MAX_ARCHIVE_FILE_BYTES}.
     */
    @PreAuthorize("@security.visible(#projectId) and @security.isPoOrSm(#projectId)")
    @Transactional
    public Archive archive(Long projectId) {
        Project project = project(projectId);
        ProjectExportDocument document = build(project);
        long fileBytes = document.attachments().stream().mapToLong(AttachmentData::size).sum()
                + document.docAttachments().stream().mapToLong(DocAttachmentData::size).sum();
        if (fileBytes > MAX_ARCHIVE_FILE_BYTES) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.EXPORT_TOO_LARGE,
                    "The attachments of this project weigh more than " + MAX_ARCHIVE_FILE_BYTES / (1024 * 1024)
                            + " MiB: download the export from GET /api/v1/projects/" + projectId + "/export");
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try {
            writeZip(project, document, out);
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
        return new Archive(fileName(project), out.toByteArray());
    }

    private void writeZip(Project project, ProjectExportDocument document, OutputStream out) throws IOException {
        auditTrail.record(AuditAction.PROJECT_EXPORTED, AuditTarget.project(project),
                document.stories().size() + " stories, " + document.attachments().size() + " attachments, "
                        + document.docAttachments().size() + " documentation files");
        ZipOutputStream zip = new ZipOutputStream(out);
        zip.putNextEntry(new ZipEntry(DOCUMENT_ENTRY));
        zip.write(jsonMapper.writerWithDefaultPrettyPrinter().writeValueAsBytes(document));
        zip.closeEntry();
        for (AttachmentData attachment : document.attachments()) {
            writeFile(zip, attachment.file(), itemContents.findBytes(attachment.id()));
        }
        for (DocAttachmentData attachment : document.docAttachments()) {
            writeFile(zip, attachment.file(), docContents.findBytes(attachment.id()));
        }
        zip.finish();
    }

    // An attachment row always has its content row (same transaction on upload); a missing one means a broken
    // database, which must fail the export rather than give a zip that silently lacks a file.
    private static void writeFile(ZipOutputStream zip, String name, Optional<byte[]> content) throws IOException {
        zip.putNextEntry(new ZipEntry(name));
        zip.write(content.orElseThrow(() -> new IllegalStateException("No content for " + name)));
        zip.closeEntry();
    }

    private Project project(Long projectId) {
        return projects.findById(projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND));
    }

    private ProjectExportDocument build(Project project) {
        Long projectId = project.getId();
        Set<Long> userIds = new TreeSet<>();

        List<MemberData> members = new ArrayList<>();
        teamMembers.findByTeamId(project.getTeam().getId()).forEach(member -> {
            members.add(new MemberData(member.getUser().getId(), member.getRole(), null));
            userIds.add(member.getUser().getId());
        });
        projectMembers.findByProjectId(projectId).forEach(member -> {
            members.add(new MemberData(member.getUser().getId(), null, member.getRole()));
            userIds.add(member.getUser().getId());
        });
        Long ownerId = project.getTeam().getOwner().getId();
        userIds.add(ownerId);

        Map<Long, List<String>> storyTags = grouped(items.storyTags(projectId));
        Map<Long, List<String>> taskTags = grouped(items.taskTags(projectId));
        Map<Long, List<String>> featureTags = grouped(items.featureTags(projectId));
        Map<Long, List<Long>> followers = groupedIds(items.storyFollowers(projectId));
        followers.values().forEach(userIds::addAll);
        Map<Long, List<Long>> storyActors = groupedIds(items.storyActors(projectId));

        List<StoryData> stories = items.stories(projectId).stream()
                .map(story -> story(story, storyTags, followers, storyActors, userIds)).toList();
        List<TaskData> tasks = items.tasks(projectId).stream().map(task -> task(task, taskTags, userIds)).toList();
        List<AcceptanceTestData> tests = items.acceptanceTests(projectId).stream()
                .map(test -> new AcceptanceTestData(test.getId(), test.getUid(), id(test.getStory()), test.getName(),
                        test.getDescription(), test.getState(), test.getRank(), user(test.getCreator(), userIds),
                        test.getCreatedAt()))
                .toList();
        List<DocPageData> pages = items.docPages(projectId).stream()
                .map(page -> new DocPageData(page.getId(), page.getUid(), id(page.getParent()), page.getRank(),
                        page.getTitle(), page.getBody(), user(page.getCreatedBy(), userIds),
                        user(page.getUpdatedBy(), userIds), page.getCreatedAt(), page.getUpdatedAt()))
                .toList();
        List<CommentData> comments = items.comments(projectId).stream()
                .map(comment -> comment(comment, userIds)).toList();
        List<AttachmentData> attachments = items.attachments(projectId).stream()
                .map(attachment -> attachment(attachment, userIds)).toList();
        List<DocAttachmentData> docAttachments = items.docAttachments(projectId).stream()
                .map(attachment -> new DocAttachmentData(attachment.getId(), id(attachment.getPage()),
                        attachment.getKind(), attachment.getName(), attachment.getContentType(), attachment.getSize(),
                        attachment.getSha256(), user(attachment.getCreatedBy(), userIds), attachment.getCreatedAt(),
                        DOC_FILES + attachment.getId()))
                .toList();

        KanopPrincipal exporter = CurrentUser.get().orElse(null);
        return new ProjectExportDocument(
                ProjectExportDocument.FORMAT,
                ProjectExportDocument.FORMAT_VERSION,
                ProjectExportService.class.getPackage().getImplementationVersion(),
                clock.instant(),
                exporter == null ? null : exporter.getUsername(),
                new ProjectData(projectId, project.getPkey(), project.getName(), project.getDescription(),
                        project.getStartDate(), project.getEndDate(), project.isPrivateProject(),
                        project.isArchived(), project.getPlanningPoker(), project.getType(),
                        project.getTeam().getName(), project.getTeam().getDescription(), ownerId,
                        project.getCreatedAt()),
                preferences(preferences.current(projectId)),
                users(userIds),
                members,
                items.tags(projectId).stream()
                        .map(tag -> new TagData(tag.getId(), tag.getName(), tag.getColor(), tag.getDescription(),
                                tag.isArchived()))
                        .toList(),
                columns(projectId),
                storyTemplates.findByProjectIdOrderByPositionAscIdAsc(projectId).stream()
                        .map(template -> new StoryTemplateData(template.getId(), template.getName(),
                                template.getDescription(), template.getStoryType(), template.getColor(),
                                template.getPosition(), template.getTasks().stream()
                                .map(task -> new StoryTemplateTaskData(task.getPosition(), task.getName(),
                                        task.getDescription(), task.getEstimation(), task.getColor()))
                                .toList()))
                        .toList(),
                notesTemplates.findByProjectIdOrderByPositionAscIdAsc(projectId).stream()
                        .map(template -> new NotesTemplateData(template.getId(), template.getName(),
                                template.getFormat(), template.getHeader(), template.getFooter(),
                                template.getPosition(), template.getSections().stream()
                                .map(section -> new NotesTemplateSectionData(section.getPosition(),
                                        section.getHeader(), section.getFooter(), section.getStoryType(),
                                        List.copyOf(section.getTags()), section.getLineTemplate()))
                                .toList()))
                        .toList(),
                releases.findByProjectIdOrderByOrderNumber(projectId).stream()
                        .map(release -> new ReleaseData(release.getId(), release.getName(), release.getVision(),
                                release.getStartDate(), release.getEndDate(), release.getState(),
                                release.getOrderNumber(), release.getInProgressAt(), release.getDoneAt(),
                                release.getCreatedAt()))
                        .toList(),
                sprints.findByProject(projectId).stream()
                        .map(sprint -> new SprintData(sprint.getId(), sprint.getRelease().getId(),
                                sprint.getOrderNumber(), sprint.getNumber(), sprint.getGoal(), sprint.getStartDate(),
                                sprint.getEndDate(), sprint.getState(), sprint.getVelocity(), sprint.getCapacity(),
                                sprint.getInitialRemainingTime(), sprint.getDeliveredVersion(),
                                sprint.getRetrospective(), sprint.getDoneDefinition(), sprint.getInProgressAt(),
                                sprint.getDoneAt(), sprint.getCreatedAt()))
                        .toList(),
                items.features(projectId).stream()
                        .map(feature -> new FeatureData(feature.getId(), feature.getUid(), feature.getName(),
                                feature.getDescription(), feature.getNotes(), feature.getColor(),
                                feature.getBusinessValue(), feature.getType(), feature.getRank(),
                                id(feature.getRelease()), feature.getDoneAt(),
                                featureTags.getOrDefault(feature.getId(), List.of()), feature.getCreatedAt()))
                        .toList(),
                items.actors(projectId).stream()
                        .map(actor -> new ActorData(actor.getId(), actor.getUid(), actor.getName(),
                                actor.getCreatedAt()))
                        .toList(),
                stories, tasks, tests, pages, comments, attachments, docAttachments);
    }

    private static StoryData story(Story story, Map<Long, List<String>> tags, Map<Long, List<Long>> followers,
                                   Map<Long, List<Long>> actors, Set<Long> userIds) {
        return new StoryData(story.getId(), story.getUid(), story.getName(), story.getDescription(),
                story.getNotes(), story.getType(), story.getState(), story.getRank(), story.getEffort(),
                story.getBusinessValue(), story.getOrigin(), story.getAffectVersion(), story.getColor(),
                user(story.getCreator(), userIds), id(story.getFeature()), id(story.getSprint()),
                id(story.getDependsOn()), id(story.getKanbanColumn()), story.getKanbanRank(),
                id(story.getTemplate()), tags.getOrDefault(story.getId(), List.of()),
                followers.getOrDefault(story.getId(), List.of()), actors.getOrDefault(story.getId(), List.of()),
                story.getSuggestedAt(), story.getAcceptedAt(),
                story.getEstimatedAt(), story.getPlannedAt(), story.getInProgressAt(), story.getDoneAt(),
                story.getCreatedAt());
    }

    private static TaskData task(Task task, Map<Long, List<String>> tags, Set<Long> userIds) {
        return new TaskData(task.getId(), task.getUid(), id(task.getStory()), id(task.getSprint()), task.getType(),
                task.getState(), task.getRank(), task.getName(), task.getDescription(), task.getNotes(),
                task.getEstimation(), task.getInitialEstimation(), task.getSpent(), task.isBlocked(),
                task.getColor(), user(task.getResponsible(), userIds), user(task.getCreator(), userIds),
                id(task.getBoardColumn()), tags.getOrDefault(task.getId(), List.of()), task.getInProgressAt(),
                task.getDoneAt(), task.getCreatedAt());
    }

    private static CommentData comment(Comment comment, Set<Long> userIds) {
        CommentTargetType type;
        Long targetId;
        if (comment.getStory() != null) {
            type = CommentTargetType.STORY;
            targetId = comment.getStory().getId();
        } else if (comment.getTask() != null) {
            type = CommentTargetType.TASK;
            targetId = comment.getTask().getId();
        } else if (comment.getFeature() != null) {
            type = CommentTargetType.FEATURE;
            targetId = comment.getFeature().getId();
        } else {
            type = CommentTargetType.DOC_PAGE;
            targetId = id(comment.getDocPage());
        }
        return new CommentData(comment.getId(), type, targetId, user(comment.getAuthor(), userIds),
                comment.getBody(), comment.getCreatedAt(), comment.getEditedAt());
    }

    private static AttachmentData attachment(ItemAttachment attachment, Set<Long> userIds) {
        AttachmentTargetType type;
        BaseEntity target;
        if (attachment.getStory() != null) {
            type = AttachmentTargetType.STORY;
            target = attachment.getStory();
        } else if (attachment.getTask() != null) {
            type = AttachmentTargetType.TASK;
            target = attachment.getTask();
        } else if (attachment.getFeature() != null) {
            type = AttachmentTargetType.FEATURE;
            target = attachment.getFeature();
        } else if (attachment.getRelease() != null) {
            type = AttachmentTargetType.RELEASE;
            target = attachment.getRelease();
        } else {
            type = AttachmentTargetType.SPRINT;
            target = attachment.getSprint();
        }
        return new AttachmentData(attachment.getId(), type, id(target), attachment.getName(),
                attachment.getContentType(), attachment.getSize(), attachment.getSha256(),
                user(attachment.getCreatedBy(), userIds), attachment.getCreatedAt(), ITEM_FILES + attachment.getId());
    }

    private List<BoardColumnData> columns(Long projectId) {
        List<BoardColumnData> columns = new ArrayList<>();
        for (BoardType board : BoardType.values()) {
            boardColumns.findByProjectIdAndBoardOrderByPosition(projectId, board).forEach(column -> columns.add(
                    new BoardColumnData(column.getId(), column.getBoard(), column.getName(), column.getCategory(),
                            column.getPosition(), column.getWipLimit())));
        }
        return columns;
    }

    private static PreferencesData preferences(ProjectPreferences preferences) {
        return new PreferencesData(preferences.isNoEstimation(), preferences.isAutoDoneStory(),
                preferences.isAssignOnCreateTask(), preferences.isAssignOnBeginTask(),
                preferences.getUrgentTaskLimit(), preferences.getSprintDurationDays(), preferences.getTimeZone(),
                preferences.isDisplayUrgentTasks(), preferences.isDisplayRecurrentTasks());
    }

    private List<UserData> users(Collection<Long> ids) {
        return users.findAllById(ids).stream()
                .sorted(Comparator.comparing(User::getId))
                .map(user -> new UserData(user.getId(), user.getUsername(), user.getEmail(), user.getFirstName(),
                        user.getLastName()))
                .toList();
    }

    private static Map<Long, List<String>> grouped(List<Link> links) {
        return links.stream().collect(Collectors.groupingBy(Link::itemId, LinkedHashMap::new,
                Collectors.mapping(link -> (String) link.value(), Collectors.toList())));
    }

    private static Map<Long, List<Long>> groupedIds(List<Link> links) {
        return links.stream().collect(Collectors.groupingBy(Link::itemId, LinkedHashMap::new,
                Collectors.mapping(link -> (Long) link.value(), Collectors.toList())));
    }

    // Reading the id of a lazy association does not load it.
    private static Long id(BaseEntity entity) {
        return entity == null ? null : entity.getId();
    }

    private static Long user(User user, Set<Long> userIds) {
        Long id = id(user);
        if (id != null) {
            userIds.add(id);
        }
        return id;
    }
}
