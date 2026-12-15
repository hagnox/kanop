// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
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
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.NotesTemplateData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.PreferencesData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.ReleaseData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.SprintData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.StoryData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.StoryTemplateData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.TagData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.TaskData;
import org.tbounsiar.kanop.api.event.DocPageSavedEvent;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AcceptanceTest;
import org.tbounsiar.kanop.api.model.Actor;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.BaseEntity;
import org.tbounsiar.kanop.api.model.BoardColumn;
import org.tbounsiar.kanop.api.model.Comment;
import org.tbounsiar.kanop.api.model.DocAttachment;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.model.DocPageVersion;
import org.tbounsiar.kanop.api.model.Feature;
import org.tbounsiar.kanop.api.model.FeatureType;
import org.tbounsiar.kanop.api.model.ItemAttachment;
import org.tbounsiar.kanop.api.model.NotesTemplate;
import org.tbounsiar.kanop.api.model.NotesTemplateSection;
import org.tbounsiar.kanop.api.model.PlanningPokerType;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectMember;
import org.tbounsiar.kanop.api.model.ProjectPreferences;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.ProjectType;
import org.tbounsiar.kanop.api.model.Release;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.StoryFollower;
import org.tbounsiar.kanop.api.model.StoryTemplate;
import org.tbounsiar.kanop.api.model.StoryTemplateTask;
import org.tbounsiar.kanop.api.model.Tag;
import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.model.Team;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.ProjectMemberRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.TagRepository;
import org.tbounsiar.kanop.api.repository.TeamMemberRepository;
import org.tbounsiar.kanop.common.Hashes;

/**
 * Creates a project from an import document that passed the reader and the validator, in the caller's
 * transaction. Ids of the file are keys only: every row gets a new id, and references go through one id map per
 * kind. Uids, ranks and sprint numbers are kept, since the project is new. A person of the file mapped to nobody
 * leaves their items to the importer (creator, author) or to no one (responsible, follower).
 */
@Component
@RequiredArgsConstructor
class ProjectImportWriter {

    private static final String IMPORTED = " (import)";

    /**
     * What to create. {@code users} maps the file's user ids to the Kanop users the importer chose; a missing id is
     * nobody.
     */
    record Plan(ProjectExportDocument document, ImportFiles files, String pkey, String name, Team team,
                User importer, Map<Long, User> users) {
    }

    private final EntityManager entityManager;
    private final JdbcTemplate jdbc;
    private final ProjectRepository projectRepository;
    private final TeamMemberRepository teamMemberRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final TagRepository tagRepository;
    private final TeamMemberships teamMemberships;
    private final NotesTemplateService notesTemplateService;
    private final DocAttachmentSanitizer sanitizer;
    private final ApplicationEventPublisher events;
    private final AuditTrail auditTrail;

    private final class Run {
        private final Plan plan;
        private final ProjectExportDocument document;
        private final Project project = new Project();
        private final Map<String, Tag> tags = new HashMap<>();
        private final Map<Long, BoardColumn> columns = new HashMap<>();
        private final Map<Long, StoryTemplate> templates = new HashMap<>();
        private final Map<Long, Release> releases = new HashMap<>();
        private final Map<Long, Sprint> sprints = new HashMap<>();
        private final Map<Long, Feature> features = new HashMap<>();
        private final Map<Long, Actor> actors = new HashMap<>();
        private final Map<Long, Story> stories = new HashMap<>();
        private final Map<Long, Task> tasks = new HashMap<>();
        private final Map<Long, DocPage> pages = new HashMap<>();
        private final Map<String, List<Object[]>> createdAt = new HashMap<>();

        private Run(Plan plan) {
            this.plan = plan;
            this.document = plan.document();
        }

        private User mapped(Long fileUserId) {
            return fileUserId == null ? null : plan.users().get(fileUserId);
        }

        // For a column that must name someone: whoever the file names, or the importer.
        private User mappedOrImporter(Long fileUserId) {
            User user = mapped(fileUserId);
            return user == null ? plan.importer() : user;
        }

        // For an optional column: empty in the file stays empty, a person mapped to nobody becomes the importer.
        private User kept(Long fileUserId) {
            return fileUserId == null ? null : mappedOrImporter(fileUserId);
        }

        private void keepDate(String table, BaseEntity entity, Instant at) {
            if (at != null) {
                createdAt.computeIfAbsent(table, key -> new ArrayList<>())
                        .add(new Object[] {Timestamp.from(at), entity.getId()});
            }
        }
    }

    Project write(Plan plan) {
        Run run = new Run(plan);
        project(run);
        members(run);
        preferences(run);
        tags(run);
        columns(run);
        storyTemplates(run);
        notesTemplates(run);
        releases(run);
        features(run);
        actors(run);
        stories(run);
        tasks(run);
        acceptanceTests(run);
        pages(run);
        comments(run);
        attachments(run);
        docAttachments(run);
        entityManager.flush();
        restoreDates(run);
        entityManager.refresh(run.project);
        return run.project;
    }

    private void project(Run run) {
        ProjectExportDocument.ProjectData data = run.document.project();
        Project project = run.project;
        project.setPkey(run.plan.pkey());
        project.setName(run.plan.name().trim());
        project.setDescription(data.description());
        project.setStartDate(data.startDate());
        project.setEndDate(data.endDate());
        project.setPrivateProject(data.privateProject());
        project.setPlanningPoker(data.planningPoker() == null ? PlanningPokerType.FIBONACCI : data.planningPoker());
        project.setType(data.type() == null ? ProjectType.SCRUM : data.type());
        project.setTeam(run.plan.team());
        // The key was checked free before; a concurrent creation that took it in between ends here.
        try {
            projectRepository.saveAndFlush(project);
        } catch (DataIntegrityViolationException exception) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.PROJECT_KEY_TAKEN);
        }
        run.keepDate("project", project, data.createdAt());
    }

    // Team roles go only to people not yet in the team, so an import never changes someone's role in an existing
    // team; project roles then follow the same rules as a project moved to the team.
    private void members(Run run) {
        Team team = run.plan.team();
        Set<Long> inTeam = new HashSet<>();
        teamMemberRepository.findByTeamId(team.getId()).forEach(row -> inTeam.add(row.getUser().getId()));
        Set<String> projectRows = new HashSet<>();
        List<ProjectMember> rows = new ArrayList<>();
        for (MemberData member : run.document.members()) {
            User user = run.mapped(member.userId());
            if (user == null) {
                continue;
            }
            if (member.teamRole() != null && inTeam.add(user.getId())) {
                teamMemberships.assign(team, user, member.teamRole());
                auditTrail.record(AuditAction.TEAM_MEMBER_SET, AuditTarget.team(team),
                        user.getUsername() + ": " + member.teamRole() + IMPORTED);
            }
            if (member.projectRole() != null && projectRows.add(user.getId() + " " + member.projectRole())) {
                ProjectMember row = new ProjectMember();
                row.setProject(run.project);
                row.setUser(user);
                row.setRole(member.projectRole());
                rows.add(row);
            }
        }
        projectMemberRepository.saveAll(rows);
        teamMemberships.normalise(run.project);
        if (!run.project.isPrivateProject()) {
            projectMemberRepository.deleteAll(
                    projectMemberRepository.findByProjectIdAndRole(run.project.getId(), ProjectRole.STAKEHOLDER));
        }
        Map<String, Set<String>> roles = new TreeMap<>();
        projectMemberRepository.findByProjectId(run.project.getId()).forEach(row -> roles
                .computeIfAbsent(row.getUser().getUsername(), username -> new TreeSet<>()).add(row.getRole().name()));
        roles.forEach((username, names) -> auditTrail.record(AuditAction.PROJECT_MEMBER_SET,
                AuditTarget.project(run.project), username + ": " + List.copyOf(names) + IMPORTED));
    }

    private void preferences(Run run) {
        PreferencesData data = run.document.preferences();
        if (data == null) {
            return;
        }
        ProjectPreferences preferences = new ProjectPreferences();
        preferences.setProjectId(run.project.getId());
        preferences.setNoEstimation(data.noEstimation());
        preferences.setAutoDoneStory(data.autoDoneStory());
        preferences.setAssignOnCreateTask(data.assignOnCreateTask());
        preferences.setAssignOnBeginTask(data.assignOnBeginTask());
        preferences.setUrgentTaskLimit(data.urgentTaskLimit());
        preferences.setSprintDurationDays(data.sprintDurationDays());
        preferences.setTimeZone(data.timeZone() == null || data.timeZone().isBlank() ? null : data.timeZone());
        preferences.setDisplayUrgentTasks(data.displayUrgentTasks());
        preferences.setDisplayRecurrentTasks(data.displayRecurrentTasks());
        entityManager.persist(preferences);
    }

    // A tag name resolves to a global tag of this instance first (a project tag may not shadow one), then to a tag
    // of the file, and is otherwise created in the project with the first colour of the palette.
    private void tags(Run run) {
        Set<String> names = new LinkedHashSet<>();
        run.document.tags().forEach(tag -> names.add(tag.name()));
        run.document.features().forEach(feature -> names.addAll(feature.tags()));
        run.document.stories().forEach(story -> names.addAll(story.tags()));
        run.document.tasks().forEach(task -> names.addAll(task.tags()));
        Set<String> keys = names.stream().map(Tag::key).collect(Collectors.toSet());
        if (!keys.isEmpty()) {
            tagRepository.findAvailableByKeys(run.project.getId(), keys)
                    .forEach(tag -> run.tags.put(tag.getNameKey(), tag));
        }
        List<Tag> created = new ArrayList<>();
        for (TagData data : run.document.tags()) {
            if (!run.tags.containsKey(Tag.key(data.name()))) {
                Tag tag = projectTag(run, data.name(), data.color());
                tag.setDescription(data.description());
                tag.setArchived(data.archived());
                created.add(tag);
            }
        }
        for (String name : names) {
            if (!run.tags.containsKey(Tag.key(name))) {
                created.add(projectTag(run, name, Tag.PALETTE.getFirst()));
            }
        }
        tagRepository.saveAll(created);
    }

    private static Tag projectTag(Run run, String name, String color) {
        Tag tag = new Tag();
        tag.setProject(run.project);
        tag.setName(name.strip());
        tag.setColor(color.toLowerCase(Locale.ROOT));
        run.tags.put(Tag.key(name), tag);
        return tag;
    }

    private Set<Tag> tagsOf(Run run, List<String> names) {
        Set<Tag> tags = new LinkedHashSet<>();
        names.forEach(name -> tags.add(run.tags.get(Tag.key(name))));
        return tags;
    }

    private void columns(Run run) {
        for (BoardColumnData data : run.document.boardColumns()) {
            BoardColumn column = new BoardColumn();
            column.setProject(run.project);
            column.setBoard(data.board());
            column.setName(data.name());
            column.setCategory(data.category());
            column.setPosition(data.position());
            column.setWipLimit(data.wipLimit());
            entityManager.persist(column);
            run.columns.put(data.id(), column);
        }
    }

    private void storyTemplates(Run run) {
        for (StoryTemplateData data : run.document.storyTemplates()) {
            StoryTemplate template = new StoryTemplate();
            template.setProject(run.project);
            template.setName(data.name());
            template.setDescription(data.description());
            template.setStoryType(data.storyType());
            template.setColor(data.color());
            template.setPosition(data.position());
            data.tasks().forEach(taskData -> {
                StoryTemplateTask task = new StoryTemplateTask();
                task.setTemplate(template);
                task.setPosition(taskData.position());
                task.setName(taskData.name());
                task.setDescription(taskData.description());
                task.setEstimation(taskData.estimation());
                task.setColor(taskData.color());
                template.getTasks().add(task);
            });
            entityManager.persist(template);
            run.templates.put(data.id(), template);
        }
    }

    // A file written before notes templates were exported gets the defaults a new Scrum project gets.
    private void notesTemplates(Run run) {
        List<NotesTemplateData> templates = run.document.notesTemplates();
        if (templates == null) {
            notesTemplateService.addDefaults(run.project);
            return;
        }
        for (NotesTemplateData data : templates) {
            NotesTemplate template = new NotesTemplate();
            template.setProject(run.project);
            template.setName(data.name());
            template.setFormat(data.format());
            template.setHeader(data.header());
            template.setFooter(data.footer());
            template.setPosition(data.position());
            data.sections().forEach(sectionData -> {
                NotesTemplateSection section = new NotesTemplateSection();
                section.setTemplate(template);
                section.setPosition(sectionData.position());
                section.setHeader(sectionData.header());
                section.setFooter(sectionData.footer());
                section.setStoryType(sectionData.storyType());
                section.setLineTemplate(sectionData.lineTemplate());
                section.getTags().addAll(sectionData.tags());
                template.getSections().add(section);
            });
            entityManager.persist(template);
        }
    }

    private void releases(Run run) {
        for (ReleaseData data : run.document.releases()) {
            Release release = new Release();
            release.setProject(run.project);
            release.setName(data.name());
            release.setVision(data.vision());
            release.setStartDate(data.startDate());
            release.setEndDate(data.endDate());
            release.setState(data.state());
            release.setOrderNumber(data.orderNumber());
            release.setInProgressAt(data.inProgressAt());
            release.setDoneAt(data.doneAt());
            entityManager.persist(release);
            run.releases.put(data.id(), release);
            run.keepDate("project_release", release, data.createdAt());
        }
        int lastNumber = 0;
        for (SprintData data : run.document.sprints()) {
            Sprint sprint = new Sprint();
            sprint.setRelease(run.releases.get(data.releaseId()));
            sprint.setProjectId(run.project.getId());
            sprint.setOrderNumber(data.orderNumber());
            sprint.setNumber(data.number());
            sprint.setGoal(data.goal());
            sprint.setStartDate(data.startDate());
            sprint.setEndDate(data.endDate());
            sprint.setState(data.state());
            sprint.setVelocity(zeroIfNull(data.velocity()));
            sprint.setCapacity(zeroIfNull(data.capacity()));
            sprint.setInitialRemainingTime(data.initialRemainingTime());
            sprint.setDeliveredVersion(data.deliveredVersion());
            sprint.setRetrospective(data.retrospective());
            sprint.setDoneDefinition(data.doneDefinition());
            sprint.setInProgressAt(data.inProgressAt());
            sprint.setDoneAt(data.doneAt());
            entityManager.persist(sprint);
            run.sprints.put(data.id(), sprint);
            run.keepDate("sprint", sprint, data.createdAt());
            lastNumber = Math.max(lastNumber, data.number());
        }
        // The next sprint created in the project continues after the highest imported number.
        if (lastNumber > 0) {
            projectRepository.reserveSprintNumbers(run.project.getId(), lastNumber);
        }
    }

    private static BigDecimal zeroIfNull(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    private void features(Run run) {
        for (FeatureData data : run.document.features()) {
            Feature feature = new Feature();
            feature.setProject(run.project);
            feature.setUid(data.uid());
            feature.setName(data.name());
            feature.setDescription(data.description());
            feature.setNotes(data.notes());
            feature.setColor(data.color());
            feature.setBusinessValue(data.businessValue());
            feature.setType(data.type() == null ? FeatureType.FUNCTIONAL : data.type());
            feature.setRank(data.rank());
            feature.setRelease(get(run.releases, data.releaseId()));
            feature.setDoneAt(data.doneAt());
            feature.getTags().addAll(tagsOf(run, data.tags()));
            entityManager.persist(feature);
            run.features.put(data.id(), feature);
            run.keepDate("feature", feature, data.createdAt());
        }
    }

    private void actors(Run run) {
        if (run.document.actors() == null) {
            return;
        }
        for (ActorData data : run.document.actors()) {
            Actor actor = new Actor();
            actor.setProject(run.project);
            actor.setUid(data.uid());
            actor.setName(data.name());
            entityManager.persist(actor);
            run.actors.put(data.id(), actor);
            run.keepDate("actor", actor, data.createdAt());
        }
    }

    private void stories(Run run) {
        List<StoryFollower> followers = new ArrayList<>();
        for (StoryData data : run.document.stories()) {
            Story story = new Story();
            story.setProject(run.project);
            story.setUid(data.uid());
            story.setName(data.name());
            story.setDescription(data.description());
            story.setNotes(data.notes());
            story.setType(data.type());
            story.setState(data.state());
            story.setRank(data.rank());
            story.setEffort(data.effort());
            story.setBusinessValue(data.businessValue());
            story.setOrigin(data.origin());
            story.setAffectVersion(data.affectVersion());
            story.setColor(data.color());
            story.setCreator(run.kept(data.creatorId()));
            story.setFeature(get(run.features, data.featureId()));
            story.setSprint(get(run.sprints, data.sprintId()));
            story.setKanbanColumn(get(run.columns, data.kanbanColumnId()));
            story.setKanbanRank(data.kanbanRank());
            story.setTemplate(get(run.templates, data.templateId()));
            story.getTags().addAll(tagsOf(run, data.tags()));
            if (data.actorIds() != null) {
                data.actorIds().forEach(actorId -> story.getActors().add(run.actors.get(actorId)));
            }
            story.setSuggestedAt(data.suggestedAt());
            story.setAcceptedAt(data.acceptedAt());
            story.setEstimatedAt(data.estimatedAt());
            story.setPlannedAt(data.plannedAt());
            story.setInProgressAt(data.inProgressAt());
            story.setDoneAt(data.doneAt());
            entityManager.persist(story);
            run.stories.put(data.id(), story);
            run.keepDate("story", story, data.createdAt());
            new LinkedHashSet<>(data.followerIds()).stream().map(run::mapped).filter(user -> user != null)
                    .forEach(user -> {
                        StoryFollower follower = new StoryFollower();
                        follower.setStory(story);
                        follower.setUser(user);
                        followers.add(follower);
                    });
        }
        run.document.stories().stream().filter(data -> data.dependsOnId() != null)
                .forEach(data -> run.stories.get(data.id()).setDependsOn(run.stories.get(data.dependsOnId())));
        followers.forEach(entityManager::persist);
    }

    private void tasks(Run run) {
        for (TaskData data : run.document.tasks()) {
            Task task = new Task();
            task.setProject(run.project);
            task.setUid(data.uid());
            task.setStory(get(run.stories, data.storyId()));
            task.setSprint(get(run.sprints, data.sprintId()));
            task.setType(data.type());
            task.setState(data.state());
            task.setRank(data.rank());
            task.setName(data.name());
            task.setDescription(data.description());
            task.setNotes(data.notes());
            task.setEstimation(data.estimation());
            task.setInitialEstimation(data.initialEstimation());
            task.setSpent(data.spent());
            task.setBlocked(data.blocked());
            task.setColor(data.color());
            task.setResponsible(run.mapped(data.responsibleId()));
            task.setCreator(run.mappedOrImporter(data.creatorId()));
            task.setBoardColumn(get(run.columns, data.boardColumnId()));
            task.getTags().addAll(tagsOf(run, data.tags()));
            task.setInProgressAt(data.inProgressAt());
            task.setDoneAt(data.doneAt());
            entityManager.persist(task);
            run.tasks.put(data.id(), task);
            run.keepDate("task", task, data.createdAt());
        }
    }

    private void acceptanceTests(Run run) {
        for (AcceptanceTestData data : run.document.acceptanceTests()) {
            AcceptanceTest test = new AcceptanceTest();
            test.setProject(run.project);
            test.setStory(run.stories.get(data.storyId()));
            test.setUid(data.uid());
            test.setName(data.name());
            test.setDescription(data.description());
            test.setState(data.state());
            test.setRank(data.rank());
            test.setCreator(run.mappedOrImporter(data.creatorId()));
            entityManager.persist(test);
            run.keepDate("acceptance_test", test, data.createdAt());
        }
    }

    // Parents are written before their children (the reader refused cycles). Each page gets one version, written
    // by whoever last saved it in the file; links between pages are computed once every page exists.
    private void pages(Run run) {
        List<DocPageData> pending = new ArrayList<>(run.document.docPages());
        Map<DocPageVersion, Timestamp> savedAt = new HashMap<>();
        List<DocPageVersion> versions = new ArrayList<>();
        while (!pending.isEmpty()) {
            List<DocPageData> ready = pending.stream()
                    .filter(data -> data.parentId() == null || run.pages.containsKey(data.parentId()))
                    .toList();
            pending.removeAll(ready);
            for (DocPageData data : ready) {
                DocPage page = new DocPage();
                page.setProject(run.project);
                page.setParent(get(run.pages, data.parentId()));
                page.setUid(data.uid());
                page.setRank(data.rank());
                page.setTitle(data.title());
                page.setBody(data.body());
                page.setCurrentVersion(1);
                page.setCreatedBy(run.kept(data.createdById()));
                User author = run.kept(data.updatedById() == null ? data.createdById() : data.updatedById());
                page.setUpdatedBy(author);
                entityManager.persist(page);
                run.pages.put(data.id(), page);
                run.keepDate("doc_page", page, data.createdAt());
                DocPageVersion version = new DocPageVersion();
                version.setPage(page);
                version.setNumber(1);
                version.setTitle(page.getTitle());
                version.setBody(page.getBody());
                version.setAuthor(author);
                versions.add(version);
                Instant saved = data.updatedAt() == null ? data.createdAt() : data.updatedAt();
                if (saved != null) {
                    savedAt.put(version, Timestamp.from(saved));
                }
            }
        }
        versions.forEach(entityManager::persist);
        entityManager.flush();
        for (DocPageVersion version : versions) {
            DocPage page = version.getPage();
            events.publishEvent(new DocPageSavedEvent(page.getId(), 1, page.getTitle(), page.getBody()));
        }
        savedAt.forEach((version, at) -> {
            run.createdAt.computeIfAbsent("doc_page_version", key -> new ArrayList<>())
                    .add(new Object[] {at, version.getId()});
            run.createdAt.computeIfAbsent("doc_page.updated_at", key -> new ArrayList<>())
                    .add(new Object[] {at, version.getPage().getId()});
        });
    }

    private void comments(Run run) {
        for (CommentData data : run.document.comments()) {
            Comment comment = new Comment();
            comment.setProject(run.project);
            switch (data.targetType()) {
                case STORY -> comment.setStory(run.stories.get(data.targetId()));
                case TASK -> comment.setTask(run.tasks.get(data.targetId()));
                case FEATURE -> comment.setFeature(run.features.get(data.targetId()));
                case DOC_PAGE -> comment.setDocPage(run.pages.get(data.targetId()));
            }
            comment.setAuthor(run.mappedOrImporter(data.authorId()));
            comment.setBody(data.body());
            comment.setEditedAt(data.editedAt());
            entityManager.persist(comment);
            run.keepDate("comment", comment, data.createdAt());
        }
    }

    // Files are read one at a time and their content rows written straight through JDBC, so a large import never
    // holds every file in memory. The rows they point to are flushed once beforehand: an identity id is inserted on
    // persist, and a flush per file would dirty-check the whole imported project each time.
    private void attachments(Run run) {
        entityManager.flush();
        List<AttachmentData> attachments = run.document.attachments();
        for (int index = 0; index < attachments.size(); index++) {
            AttachmentData data = attachments.get(index);
            byte[] bytes = verified(run, "attachments[" + index + "]", data.file(), data.size(), data.sha256());
            ItemAttachment attachment = new ItemAttachment();
            attachment.setProject(run.project);
            switch (data.targetType()) {
                case STORY -> attachment.setStory(run.stories.get(data.targetId()));
                case TASK -> attachment.setTask(run.tasks.get(data.targetId()));
                case FEATURE -> attachment.setFeature(run.features.get(data.targetId()));
                case RELEASE -> attachment.setRelease(run.releases.get(data.targetId()));
                case SPRINT -> attachment.setSprint(run.sprints.get(data.targetId()));
            }
            attachment.setName(AttachmentNames.clean(data.name(), "file"));
            attachment.setContentType(FileTypes.detect(bytes));
            attachment.setSize(bytes.length);
            attachment.setSha256(data.sha256());
            attachment.setCreatedBy(run.kept(data.createdById()));
            attachment.setChargedTo(run.plan.importer());
            entityManager.persist(attachment);
            writeContent("item_attachment_content", attachment.getId(), bytes);
            run.keepDate("item_attachment", attachment, data.createdAt());
        }
    }

    // Documentation files are cleaned again, as on upload: the file may come from anywhere.
    private void docAttachments(Run run) {
        List<DocAttachmentData> attachments = run.document.docAttachments();
        for (int index = 0; index < attachments.size(); index++) {
            DocAttachmentData data = attachments.get(index);
            String path = "docAttachments[" + index + "]";
            byte[] bytes = verified(run, path, data.file(), data.size(), data.sha256());
            SanitizedImage clean;
            try {
                clean = sanitizer.sanitize(data.kind(), bytes);
            } catch (ApiRuntimeException exception) {
                throw invalid(path + " (" + data.name() + "): " + exception.getMessage());
            }
            User author = run.kept(data.createdById());
            DocAttachment attachment = new DocAttachment();
            attachment.setProject(run.project);
            attachment.setPage(run.pages.get(data.pageId()));
            attachment.setKind(data.kind());
            attachment.setName(AttachmentNames.clean(data.name(), data.kind()));
            attachment.setContentType(clean.mediaType());
            attachment.setSize(clean.content().length);
            attachment.setSha256(Hashes.sha256Hex(clean.content()));
            attachment.setCreatedBy(author);
            attachment.setUpdatedBy(author);
            attachment.setChargedTo(run.plan.importer());
            entityManager.persist(attachment);
            writeContent("doc_attachment_content", attachment.getId(), clean.content());
            run.keepDate("doc_attachment", attachment, data.createdAt());
        }
    }

    private void writeContent(String table, Long attachmentId, byte[] content) {
        jdbc.update("insert into " + table + " (attachment_id, content) values (?, ?)", attachmentId, content);
    }

    private static byte[] verified(Run run, String path, String file, int size, String sha256) {
        // One byte more than declared, so a longer entry reads as a mismatch rather than as a file too large.
        byte[] bytes = run.plan.files().read(file, size + 1L);
        if (bytes.length != size || !Hashes.sha256Hex(bytes).equals(sha256)) {
            throw ImportArchive.corrupted(path + ": the file " + file + " does not match its size or sha256");
        }
        return bytes;
    }

    // created_at cannot be set through JPA (it is filled on insert and never updated), so the dates of the file
    // are written once every row exists.
    private void restoreDates(Run run) {
        run.createdAt.forEach((target, rows) -> {
            String table = target.contains(".") ? target.substring(0, target.indexOf('.')) : target;
            String column = target.contains(".") ? target.substring(target.indexOf('.') + 1) : "created_at";
            jdbc.batchUpdate("update " + table + " set " + column + " = ? where id = ?", rows);
        });
    }

    static ApiRuntimeException invalid(String message) {
        return new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.IMPORT_INVALID, message);
    }

    private static <T> T get(Map<Long, T> items, Long id) {
        return id == null ? null : items.get(id);
    }
}
