// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.AcceptanceTestDto;
import org.tbounsiar.kanop.api.dto.ActivityDto;
import org.tbounsiar.kanop.api.dto.BoardColumnDto;
import org.tbounsiar.kanop.api.dto.CommentDto;
import org.tbounsiar.kanop.api.dto.DocAttachmentDto;
import org.tbounsiar.kanop.api.dto.ItemAttachmentDto;
import org.tbounsiar.kanop.api.dto.DocSpaceDto;
import org.tbounsiar.kanop.api.dto.MemberDto;
import org.tbounsiar.kanop.api.dto.ProjectDto;
import org.tbounsiar.kanop.api.dto.TeamDto;
import org.tbounsiar.kanop.api.dto.TeamProjectDto;
import org.tbounsiar.kanop.api.dto.UserActivityDto;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.event.ChangeAudience;
import org.tbounsiar.kanop.api.event.EntityChangedEvent;
import org.tbounsiar.kanop.api.event.EntityChangedEvent.Change;
import org.tbounsiar.kanop.api.event.EntityChangedEvent.Entity;
import org.tbounsiar.kanop.api.event.Viewer;
import org.tbounsiar.kanop.api.event.ViewerSpecific;
import org.tbounsiar.kanop.api.model.AcceptanceTest;
import org.tbounsiar.kanop.api.model.Activity;
import org.tbounsiar.kanop.api.model.ActivityCode;
import org.tbounsiar.kanop.api.model.BaseEntity;
import org.tbounsiar.kanop.api.model.BoardColumn;
import org.tbounsiar.kanop.api.model.Comment;
import org.tbounsiar.kanop.api.model.DocAttachment;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.model.DocSpace;
import org.tbounsiar.kanop.api.model.DocSpaceMember;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.api.model.Feature;
import org.tbounsiar.kanop.api.model.ItemAttachment;
import org.tbounsiar.kanop.api.dto.PokerVoteEventDto;
import org.tbounsiar.kanop.api.model.PokerCard;
import org.tbounsiar.kanop.api.model.PokerRound;
import org.tbounsiar.kanop.api.model.PokerVote;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectApp;
import org.tbounsiar.kanop.api.model.ProjectMember;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.Release;
import org.tbounsiar.kanop.api.model.RetrospectiveBoard;
import org.tbounsiar.kanop.api.model.RetrospectiveBoardState;
import org.tbounsiar.kanop.api.model.RetrospectiveCard;
import org.tbounsiar.kanop.api.model.RetrospectiveVote;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.model.Team;
import org.tbounsiar.kanop.api.model.TeamMember;
import org.tbounsiar.kanop.api.model.TimeboxState;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.AcceptanceTestRepository;
import org.tbounsiar.kanop.api.repository.ActivityRepository;
import org.tbounsiar.kanop.api.repository.BoardColumnRepository;
import org.tbounsiar.kanop.api.repository.CommentRepository;
import org.tbounsiar.kanop.api.repository.DocAttachmentRepository;
import org.tbounsiar.kanop.api.repository.ItemAttachmentRepository;
import org.tbounsiar.kanop.api.repository.DocPageRepository;
import org.tbounsiar.kanop.api.repository.DocSpaceMemberRepository;
import org.tbounsiar.kanop.api.repository.DocSpaceRepository;
import org.tbounsiar.kanop.api.repository.FeatureRepository;
import org.tbounsiar.kanop.api.repository.PokerRoundRepository;
import org.tbounsiar.kanop.api.repository.PokerVoteRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.ReleaseRepository;
import org.tbounsiar.kanop.api.repository.RetrospectiveBoardRepository;
import org.tbounsiar.kanop.api.repository.SprintRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;
import org.tbounsiar.kanop.api.repository.TeamMemberRepository;
import org.tbounsiar.kanop.api.repository.TeamRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.api.service.TrackedChanges.Kind;
import org.tbounsiar.kanop.api.service.TrackedChanges.Tracked;
import org.tbounsiar.kanop.common.BackgroundQueue;
import org.tbounsiar.kanop.common.ReadOnlyTransaction;
import org.tbounsiar.kanop.config.KanopProperties;

/**
 * Turns the entities written by a committed transaction into {@link EntityChangedEvent}s carrying the REST DTO
 * in its committed state. One background thread builds them in commit order, in its own read-only transaction:
 * built in the commit callback, it would need a second connection while the request still holds its own, which
 * can exhaust the pool. A full queue or a failed build only loses the events (logged by class), never the
 * change, and the audience is told ({@link ChangeAudience#missed()}). No authorization here: recipients are
 * filtered by the listener.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class EntityChangePublisher {

    private static final Set<String> IGNORED = Set.of("version", "updatedAt");
    private static final Map<Class<?>, Set<String>> RANK_PROPERTIES = Map.of(Story.class, Set.of("rank"),
            Task.class, Set.of("rank"), Feature.class, Set.of("rank"), AcceptanceTest.class, Set.of("rank"),
            Sprint.class, Set.of("orderNumber"), Release.class, Set.of("orderNumber"));
    private static final Map<Class<?>, Set<String>> MOVE_PROPERTIES = Map.of(
            Story.class, Set.of("state", "sprint", "kanbanColumn"),
            Task.class, Set.of("state", "sprint", "story", "boardColumn", "type"),
            BoardColumn.class, Set.of("position"),
            DocPage.class, Set.of("parent", "rank"));
    // Parents whose counters (task, test and story counts, efforts, remaining time) follow their children.
    private static final Map<Class<?>, Map<String, Class<?>>> PARENTS = Map.of(
            Task.class, Map.of("story", Story.class, "sprint", Sprint.class),
            AcceptanceTest.class, Map.of("story", Story.class),
            Story.class, Map.of("feature", Feature.class, "sprint", Sprint.class),
            Sprint.class, Map.of("release", Release.class),
            Feature.class, Map.of("release", Release.class),
            ItemAttachment.class, Map.of("story", Story.class, "task", Task.class, "feature", Feature.class,
                    "release", Release.class, "sprint", Sprint.class));
    private static final Set<ProjectRole> MODERATORS = EnumSet.of(ProjectRole.PRODUCT_OWNER, ProjectRole.SCRUM_MASTER);
    private static final Set<ProjectRole> TEAM_ROLES = EnumSet.of(ProjectRole.SCRUM_MASTER, ProjectRole.TEAM_MEMBER);

    private final ReadOnlyTransaction readOnly;
    private final KanopProperties properties;
    private final ApplicationEventPublisher events;
    private final ProjectRepository projectRepository;
    private final TeamRepository teamRepository;
    private final TeamMemberRepository teamMemberRepository;
    private final UserRepository userRepository;
    private final StoryRepository storyRepository;
    private final TaskRepository taskRepository;
    private final FeatureRepository featureRepository;
    private final AcceptanceTestRepository acceptanceTestRepository;
    private final SprintRepository sprintRepository;
    private final ReleaseRepository releaseRepository;
    private final BoardColumnRepository boardColumnRepository;
    private final CommentRepository commentRepository;
    private final DocPageRepository docPageRepository;
    private final DocPages docPages;
    private final DocAttachmentRepository docAttachmentRepository;
    private final ItemAttachmentRepository itemAttachmentRepository;
    private final DocSpaceRepository docSpaceRepository;
    private final DocSpaceMemberRepository docSpaceMemberRepository;
    private final ActivityRepository activityRepository;
    private final RetrospectiveBoardRepository retrospectiveBoardRepository;
    private final StoryAssembler storyAssembler;
    private final TaskAssembler taskAssembler;
    private final FeatureAssembler featureAssembler;
    private final SprintAssembler sprintAssembler;
    private final ReleaseAssembler releaseAssembler;
    private final TeamAssembler teamAssembler;
    private final ProjectMembersView membersView;
    private final ProjectMemberships memberships;
    private final ProjectApps projectApps;
    private final PokerVoteRepository pokerVoteRepository;
    private final PokerRoundRepository pokerRoundRepository;
    private final ObjectProvider<ChangeAudience> audience;
    private BackgroundQueue queue;

    @PostConstruct
    void start() {
        queue = new BackgroundQueue("kanop-change-events", properties.push().queueCapacity());
    }

    void publish(TrackedChanges changes) {
        if (!queue.submit(() -> build(changes))) {
            log.warn("Change event queue full: events dropped");
            audience.ifAvailable(ChangeAudience::missed);
        }
    }

    // Lets shutdown and tests wait for the changes already committed.
    public boolean awaitIdle(Duration timeout) {
        return queue.awaitIdle(timeout);
    }

    @PreDestroy
    void stop() {
        queue.shutdown(Duration.ofSeconds(2));
    }

    private void build(TrackedChanges changes) {
        List<EntityChangedEvent> built;
        try {
            built = readOnly.execute(() -> new Build(changes).run());
        } catch (RuntimeException exception) {
            log.warn("Change events could not be built: {}", exception.getClass().getName());
            audience.ifAvailable(ChangeAudience::missed);
            return;
        }
        built.forEach(events::publishEvent);
    }

    /** The container of an item: a project or a documentation space; both null when unknown. */
    private record Scope(Long projectId, Long spaceId) {

        static Scope project(Long projectId) {
            return new Scope(projectId, null);
        }

        static Scope space(Long spaceId) {
            return new Scope(null, spaceId);
        }

        static Scope of(Project project, DocSpace space) {
            return new Scope(project == null ? null : project.getId(), space == null ? null : space.getId());
        }
    }

    private final class Build {

        private final TrackedChanges changes;
        private final List<EntityChangedEvent> out = new ArrayList<>();
        private final Set<List<Long>> memberPairs = new LinkedHashSet<>();

        Build(TrackedChanges changes) {
            this.changes = changes;
        }

        // Project, team and membership events first: they refresh the recipients of the other events.
        List<EntityChangedEvent> run() {
            changes.all().forEach(this::deriveParents);
            Map<Class<?>, List<Tracked>> byType = new LinkedHashMap<>();
            for (Tracked tracked : changes.all()) {
                byType.computeIfAbsent(tracked.type, type -> new ArrayList<>()).add(tracked);
            }
            projects(byType.getOrDefault(Project.class, List.of()));
            projectApps(byType.getOrDefault(ProjectApp.class, List.of()));
            teams(byType.getOrDefault(Team.class, List.of()));
            projectRows(byType.getOrDefault(ProjectMember.class, List.of()));
            teamRows(byType.getOrDefault(TeamMember.class, List.of()));
            members();
            items(Entity.RELEASE, byType.get(Release.class), releaseRepository::findAllById,
                    releaseAssembler::toDtos, release -> release.getProject().getId(), this::projectRef);
            items(Entity.SPRINT, byType.get(Sprint.class), sprintRepository::findAllById, sprintAssembler::toDtos,
                    sprint -> sprint.getRelease().getProject().getId(),
                    tracked -> releaseProject(tracked.refs.get("release")));
            items(Entity.FEATURE, byType.get(Feature.class), featureRepository::findAllById,
                    featureAssembler::toDtos, feature -> feature.getProject().getId(), this::projectRef);
            items(Entity.STORY, byType.get(Story.class), storyRepository::findAllById, storyAssembler::toDtos,
                    story -> story.getProject().getId(), this::projectRef);
            items(Entity.TASK, byType.get(Task.class), taskRepository::findAllById,
                    taskAssembler::toDtos, task -> task.getProject().getId(),
                    this::projectRef);
            items(Entity.ACCEPTANCE_TEST, byType.get(AcceptanceTest.class), acceptanceTestRepository::findAllById,
                    tests -> tests.stream().map(AcceptanceTestDto::of).toList(), test -> test.getProject().getId(),
                    this::projectRef);
            items(Entity.BOARD_COLUMN, byType.get(BoardColumn.class), boardColumnRepository::findAllById,
                    columns -> columns.stream().map(BoardColumnDto::of).toList(),
                    column -> column.getProject().getId(), this::projectRef);
            spaces(byType.getOrDefault(DocSpace.class, List.of()));
            spaceRows(byType.getOrDefault(DocSpaceMember.class, List.of()));
            scopedItems(Entity.DOC_PAGE, byType.get(DocPage.class), docPageRepository::findAllById,
                    pages -> pages.stream().map(docPages::toNode).toList(),
                    page -> Scope.of(page.getProject(), page.getSpace()), this::containerRef);
            scopedItems(Entity.DOC_ATTACHMENT, byType.get(DocAttachment.class), docAttachmentRepository::findAllById,
                    attachments -> attachments.stream().map(DocAttachmentDto::of).toList(),
                    attachment -> Scope.of(attachment.getProject(), attachment.getSpace()), this::containerRef);
            items(Entity.ATTACHMENT, byType.get(ItemAttachment.class), itemAttachmentRepository::findAllById,
                    attachments -> attachments.stream().map(ItemAttachmentDto::of).toList(),
                    attachment -> attachment.getProject().getId(), this::projectRef);
            comments(byType.getOrDefault(Comment.class, List.of()));
            retrospectives(byType);
            pokerVotes(byType);
            activities(byType.getOrDefault(Activity.class, List.of()));
            return out;
        }

        private void deriveParents(Tracked tracked) {
            Map<String, Class<?>> parents = PARENTS.get(tracked.type);
            if (parents == null || rankOnly(tracked)) {
                return;
            }
            parents.forEach((property, type) -> {
                Long current = tracked.refs.get(property);
                Long previous = tracked.oldRefs.get(property);
                if (current != null) {
                    changes.derive(type, current);
                }
                if (previous != null) {
                    changes.derive(type, previous);
                }
            });
        }

        private <E extends BaseEntity> void items(Entity entity, List<Tracked> tracked,
                                                  Function<Collection<Long>, List<E>> load,
                                                  Function<List<E>, List<?>> toDtos, Function<E, Long> projectOf,
                                                  Function<Tracked, Long> deletedProject) {
            scopedItems(entity, tracked, load, toDtos, item -> Scope.project(projectOf.apply(item)),
                    change -> Scope.project(deletedProject.apply(change)));
        }

        private <E extends BaseEntity> void scopedItems(Entity entity, List<Tracked> tracked,
                                                        Function<Collection<Long>, List<E>> load,
                                                        Function<List<E>, List<?>> toDtos, Function<E, Scope> scopeOf,
                                                        Function<Tracked, Scope> deletedScope) {
            if (tracked == null) {
                return;
            }
            List<Long> ids = tracked.stream().filter(change -> change.kind != Kind.DELETE)
                    .map(change -> change.id).toList();
            Map<Long, E> loaded = ids.isEmpty() ? Map.of()
                    : load.apply(ids).stream().collect(Collectors.toMap(BaseEntity::getId, Function.identity()));
            List<E> present = tracked.stream().map(change -> loaded.get(change.id)).filter(Objects::nonNull)
                    .distinct().toList();
            List<?> dtos = toDtos.apply(present);
            Map<Long, Object> dtoById = new HashMap<>();
            for (int index = 0; index < present.size(); index++) {
                dtoById.put(present.get(index).getId(), dtos.get(index));
            }
            for (Tracked change : tracked) {
                if (change.kind == Kind.DELETE) {
                    emit(entity, Change.DELETED, deletedScope.apply(change), change.id, null);
                    continue;
                }
                E item = loaded.get(change.id);
                if (item != null) {
                    emit(entity, change(change, item), scopeOf.apply(item), change.id, dtoById.get(change.id));
                }
            }
        }

        private void projects(List<Tracked> tracked) {
            for (Tracked change : tracked) {
                if (change.kind == Kind.DELETE) {
                    out.add(new EntityChangedEvent(Entity.PROJECT, Change.DELETED, change.id, change.id, null,
                            changes.actorId, changes.originClientId, null, changes.formerReaders(change.id), false));
                    continue;
                }
                Project project = projectRepository.findById(change.id).orElse(null);
                if (project == null) {
                    continue;
                }
                boolean moved = change.kind == Kind.UPDATE && change.dirty.contains("team");
                emit(Entity.PROJECT, change.kind == Kind.INSERT ? Change.CREATED : Change.UPDATED, project.getId(),
                        project.getId(), projectView(project), change.kind == Kind.INSERT || moved);
                if (moved) {
                    teamUsers(change.oldRefs.get("team")).forEach(userId -> pair(project.getId(), userId));
                    teamUsers(change.refs.get("team")).forEach(userId -> pair(project.getId(), userId));
                }
            }
        }

        // An app switched on or off changes the project's own view (its apps), once per project.
        private void projectApps(List<Tracked> tracked) {
            Set<Long> projectIds = new LinkedHashSet<>();
            tracked.stream().map(this::projectRef).filter(Objects::nonNull).forEach(projectIds::add);
            for (Long projectId : projectIds) {
                boolean sent = out.stream().anyMatch(event -> event.entity() == Entity.PROJECT
                        && projectId.equals(event.projectId()));
                Project project = sent ? null : projectRepository.findById(projectId).orElse(null);
                if (project != null) {
                    emit(Entity.PROJECT, Change.UPDATED, projectId, projectId, projectView(project));
                }
            }
        }

        // Rename or owner change; a team is created and deleted without projects, so nobody reads those.
        private void teams(List<Tracked> tracked) {
            for (Tracked change : tracked) {
                Team team = change.kind == Kind.UPDATE ? teamRepository.findById(change.id).orElse(null) : null;
                if (team == null) {
                    continue;
                }
                List<Project> projects = projectRepository.findByTeamIdIn(List.of(team.getId()));
                ViewerSpecific view = teamView(teamAssembler.toDto(team), projects);
                boolean ownerChanged = change.dirty.contains("owner");
                for (Project project : projects) {
                    emit(Entity.TEAM, Change.UPDATED, project.getId(), team.getId(), view, ownerChanged);
                    emit(Entity.PROJECT, Change.UPDATED, project.getId(), project.getId(), projectView(project),
                            ownerChanged);
                    if (ownerChanged) {
                        pair(project.getId(), change.oldRefs.get("owner"));
                        pair(project.getId(), change.refs.get("owner"));
                    }
                }
            }
        }

        private void projectRows(List<Tracked> tracked) {
            for (Tracked change : tracked) {
                pair(change.refs.getOrDefault("project", change.oldRefs.get("project")), change.refs.get("user"));
                pair(change.oldRefs.get("project"), change.oldRefs.get("user"));
            }
        }

        private void teamRows(List<Tracked> tracked) {
            for (Tracked change : tracked) {
                Set<Long> teams = new HashSet<>();
                teams.add(change.refs.get("team"));
                teams.add(change.oldRefs.get("team"));
                teams.remove(null);
                for (Project project : teams.isEmpty() ? List.<Project>of() : projectRepository.findByTeamIdIn(teams)) {
                    pair(project.getId(), change.refs.get("user"));
                    pair(project.getId(), change.oldRefs.get("user"));
                }
            }
        }

        private void members() {
            for (List<Long> pair : memberPairs) {
                Long projectId = pair.get(0);
                Long userId = pair.get(1);
                Project project = projectRepository.findById(projectId).orElse(null);
                User user = userRepository.findById(userId).orElse(null);
                if (project == null || user == null) {
                    continue;
                }
                MemberDto member = membersView.member(project, userId).orElse(null);
                emit(Entity.MEMBER, Change.CHANGED, projectId, userId, member);
                ProjectMemberships.Membership membership = memberships.of(projectId, userId);
                boolean readable = user.isAdmin() || membership.member() || !project.isPrivateProject();
                ProjectDto seen = readable ? ProjectDto.of(project, membership.roles(), membership.owner(),
                        projectApps.enabled(projectId)) : null;
                emitTo(userId, Entity.MEMBERSHIP, Change.CHANGED, projectId, userId, seen);
            }
        }

        private void comments(List<Tracked> tracked) {
            for (Tracked change : tracked) {
                if (change.kind == Kind.DELETE) {
                    emit(Entity.COMMENT, Change.DELETED, containerRef(change), change.id, null);
                    continue;
                }
                Comment comment = commentRepository.findById(change.id).orElse(null);
                if (comment != null) {
                    emit(Entity.COMMENT, change.kind == Kind.INSERT ? Change.CREATED : Change.UPDATED,
                            Scope.of(comment.getProject(), comment.getSpace()), comment.getId(),
                            comment.getSpace() != null ? spaceCommentView(comment) : commentView(comment));
                }
            }
        }

        // One event per board for its own changes and those of its cards and votes, without item: the readers read
        // the board again, rendered for them (a board is up to 200 cards, kept once per event in the replay buffer
        // otherwise). No actor either: the author of a card or a vote is never told to the others, not even by the
        // time of an event.
        private void retrospectives(Map<Class<?>, List<Tracked>> byType) {
            Map<Long, Tracked> boards = new LinkedHashMap<>();
            for (Tracked change : byType.getOrDefault(RetrospectiveBoard.class, List.of())) {
                boards.put(change.id, change);
            }
            for (Class<?> type : List.of(RetrospectiveCard.class, RetrospectiveVote.class)) {
                for (Tracked change : byType.getOrDefault(type, List.of())) {
                    Long boardId = change.refs.get("board");
                    if (boardId != null) {
                        boards.putIfAbsent(boardId, null);
                    }
                }
            }
            boards.forEach((boardId, own) -> {
                RetrospectiveBoard board = retrospectiveBoardRepository.findById(boardId).orElse(null);
                if (board == null) {
                    Long projectId = own == null ? null : projectRef(own);
                    if (projectId != null) {
                        emitAnonymous(Entity.RETROSPECTIVE, Change.DELETED, projectId, boardId);
                    }
                    return;
                }
                Change change = own != null && own.kind == Kind.INSERT ? Change.CREATED
                        : own != null && own.dirty.contains("state")
                        && board.getState() == RetrospectiveBoardState.CLOSED ? Change.CLOSED : Change.UPDATED;
                emitAnonymous(Entity.RETROSPECTIVE, change, board.getProject().getId(), boardId);
            });
        }

        // One event per vote, without the vote itself: the readers read it again, with their own card only. A new
        // card tells everybody that its voter played (shown anyway); a card changed before the reveal goes to its
        // voter only, so the others cannot tell that it changed. No actor: who did what is not told by the event.
        private void pokerVotes(Map<Class<?>, List<Tracked>> byType) {
            Map<Long, Boolean> votes = new LinkedHashMap<>();
            Map<Long, Long> privateChanges = new LinkedHashMap<>();
            for (Tracked change : byType.getOrDefault(PokerVote.class, List.of())) {
                if (change.kind != Kind.DELETE) {
                    votes.put(change.id, change.kind == Kind.INSERT);
                }
            }
            byType.getOrDefault(PokerRound.class, List.of()).stream().map(change -> change.refs.get("vote"))
                    .filter(Objects::nonNull).forEach(voteId -> votes.putIfAbsent(voteId, false));
            List<Tracked> cards = byType.getOrDefault(PokerCard.class, List.of());
            Set<Long> roundIds = cards.stream().map(change -> change.refs.get("round")).filter(Objects::nonNull)
                    .collect(Collectors.toSet());
            Map<Long, Long> voteOfRound = roundIds.isEmpty() ? Map.of() : pokerRoundRepository.findVoteIdsByRound(roundIds);
            for (Tracked card : cards) {
                Long voteId = voteOfRound.get(card.refs.get("round"));
                if (voteId == null) {
                    continue;
                }
                if (card.kind == Kind.INSERT) {
                    votes.putIfAbsent(voteId, false);
                } else if (card.kind == Kind.UPDATE) {
                    privateChanges.putIfAbsent(voteId, card.refs.get("voter"));
                }
            }
            privateChanges.keySet().removeAll(votes.keySet());
            Set<Long> ids = new LinkedHashSet<>(votes.keySet());
            ids.addAll(privateChanges.keySet());
            if (ids.isEmpty()) {
                return;
            }
            for (PokerVote vote : pokerVoteRepository.findAllById(ids)) {
                PokerRound round = vote.currentRound();
                PokerVoteEventDto item = new PokerVoteEventDto(vote.getId(), vote.getStory().getId(), vote.getState(),
                        round.getNumber(), round.getState());
                Long projectId = vote.getProject().getId();
                Long voterId = privateChanges.get(vote.getId());
                if (voterId != null) {
                    out.add(new EntityChangedEvent(Entity.POKER_VOTE, Change.UPDATED, projectId, vote.getId(), item,
                            null, null, voterId, null, false));
                } else {
                    out.add(new EntityChangedEvent(Entity.POKER_VOTE,
                            Boolean.TRUE.equals(votes.get(vote.getId())) ? Change.CREATED : Change.UPDATED, projectId,
                            vote.getId(), item, null, null, null, null, false));
                }
            }
        }

        // The baseline entries (an update without field) are hidden by the history endpoint: not sent either.
        private void activities(List<Tracked> tracked) {
            for (Tracked change : tracked) {
                Activity activity = change.kind == Kind.INSERT
                        ? activityRepository.findById(change.id).orElse(null) : null;
                if (activity == null || (activity.getCode() == ActivityCode.UPDATED && activity.getField() == null)) {
                    continue;
                }
                Project project = activity.getProject();
                emit(Entity.ACTIVITY, Change.CREATED, project.getId(), activity.getId(), ActivityDto.of(activity));
                if (activity.getTargetType() == CommentTargetType.STORY
                        && ActivityFeedService.CODES.contains(activity.getCode())) {
                    unread(activity, project);
                }
            }
        }

        // Same audience as the header feed: members of the project other than the author of the activity.
        private void unread(Activity activity, Project project) {
            Story story = storyRepository.findById(activity.getTargetId()).orElse(null);
            if (story == null) {
                return;
            }
            Long authorId = activity.getUser() == null ? null : activity.getUser().getId();
            UserActivityDto item = UserActivityDto.of(activity, story, Instant.EPOCH);
            for (MemberDto member : membersView.list(project)) {
                if (!member.user().id().equals(authorId)) {
                    emitTo(member.user().id(), Entity.ACTIVITY, Change.UNREAD, project.getId(), activity.getId(),
                            item);
                }
            }
        }

        private ViewerSpecific projectView(Project project) {
            ProjectDto base = ProjectDto.unviewed(project, projectApps.enabled(project.getId()));
            Long projectId = project.getId();
            return viewer -> base.withViewer(viewer.roles(projectId), viewer.owner(projectId));
        }

        // Same rules as CommentRights: the author edits while they may write, PO / SM / admin moderate.
        private ViewerSpecific commentView(Comment comment) {
            Long projectId = comment.getProject().getId();
            boolean archived = comment.getProject().isArchived();
            Long authorId = comment.getAuthor().getId();
            CommentDto base = new CommentDto(comment.getId(), comment.getTargetType(), comment.getTargetId(),
                    comment.getBody(), UserSummaryDto.of(comment.getAuthor()), comment.getCreatedAt(),
                    comment.getEditedAt(), false, false);
            return viewer -> {
                boolean writable = viewer.admin() || (viewer.member(projectId) && !archived);
                boolean moderator = viewer.admin()
                        || (!archived && viewer.roles(projectId).stream().anyMatch(MODERATORS::contains));
                boolean canEdit = writable && authorId.equals(viewer.userId());
                return new CommentDto(base.id(), base.targetType(), base.targetId(), base.body(), base.author(),
                        base.createdAt(), base.editedAt(), canEdit, moderator || canEdit);
            };
        }

        // Same rules as DocSpaceCommentService: the author edits, space managers and administrators moderate.
        private ViewerSpecific spaceCommentView(Comment comment) {
            Long spaceId = comment.getSpace().getId();
            Long authorId = comment.getAuthor().getId();
            CommentDto base = new CommentDto(comment.getId(), comment.getTargetType(), comment.getTargetId(),
                    comment.getBody(), UserSummaryDto.of(comment.getAuthor()), comment.getCreatedAt(),
                    comment.getEditedAt(), false, false);
            return viewer -> {
                boolean canEdit = authorId.equals(viewer.userId());
                boolean moderator = viewer.admin() || viewer.managesSpace(spaceId);
                return new CommentDto(base.id(), base.targetType(), base.targetId(), base.body(), base.author(),
                        base.createdAt(), base.editedAt(), canEdit, moderator || canEdit);
            };
        }

        // Readers outside the team get the reduced view of GET /projects/{id}/team.
        private ViewerSpecific teamView(TeamDto full, List<Project> projects) {
            Map<Long, Boolean> privacy = projects.stream()
                    .collect(Collectors.toMap(Project::getId, Project::isPrivateProject));
            return viewer -> {
                for (TeamProjectDto project : full.projects()) {
                    if (inTeam(viewer, project.id())) {
                        return full;
                    }
                }
                List<TeamProjectDto> readable = full.projects().stream()
                        .filter(project -> viewer.canRead(project.id(), privacy.getOrDefault(project.id(), true)))
                        .toList();
                return new TeamDto(full.id(), full.name(), full.description(), full.owner(), null, readable,
                        List.of());
            };
        }

        private boolean inTeam(Viewer viewer, Long projectId) {
            return viewer.admin() || viewer.owner(projectId)
                    || viewer.roles(projectId).stream().anyMatch(TEAM_ROLES::contains);
        }

        private Change change(Tracked tracked, Object entity) {
            if (tracked.kind == Kind.INSERT) {
                return Change.CREATED;
            }
            Set<String> dirty = relevant(tracked);
            if (dirty.contains("state") && (entity instanceof Sprint || entity instanceof Release)) {
                TimeboxState state = entity instanceof Sprint sprint ? sprint.getState() : ((Release) entity).getState();
                return state == TimeboxState.IN_PROGRESS ? Change.ACTIVATED
                        : state == TimeboxState.DONE ? Change.CLOSED : Change.UPDATED;
            }
            if (rankOnly(tracked)) {
                return Change.RANKED;
            }
            Set<String> moves = MOVE_PROPERTIES.getOrDefault(tracked.type, Set.of());
            return dirty.stream().anyMatch(moves::contains) ? Change.MOVED : Change.UPDATED;
        }

        private boolean rankOnly(Tracked tracked) {
            Set<String> dirty = relevant(tracked);
            return tracked.kind == Kind.UPDATE && !dirty.isEmpty()
                    && RANK_PROPERTIES.getOrDefault(tracked.type, Set.of()).containsAll(dirty);
        }

        private Set<String> relevant(Tracked tracked) {
            Set<String> dirty = new HashSet<>(tracked.dirty);
            dirty.removeAll(IGNORED);
            return dirty;
        }

        private Long projectRef(Tracked tracked) {
            return tracked.refs.get("project");
        }

        private Scope containerRef(Tracked tracked) {
            return new Scope(tracked.refs.get("project"), tracked.refs.get("space"));
        }

        // A space deleted is told to its members by their membership events (its member rows go first), and to
        // the administrators who are not members by a deletion event (they read every space).
        private void spaces(List<Tracked> tracked) {
            for (Tracked change : tracked) {
                if (change.kind == Kind.DELETE) {
                    emit(Entity.DOC_SPACE, Change.DELETED, Scope.space(change.id), change.id, null);
                    continue;
                }
                DocSpace space = docSpaceRepository.findById(change.id).orElse(null);
                if (space != null) {
                    emit(Entity.DOC_SPACE, change.kind == Kind.INSERT ? Change.CREATED : Change.UPDATED,
                            Scope.space(space.getId()), space.getId(), DocSpaceDto.of(space, null));
                }
            }
        }

        // Sent to the member only, before the page events of the same commit: it reloads their access first.
        private void spaceRows(List<Tracked> tracked) {
            for (Tracked change : tracked) {
                Long spaceId = change.refs.getOrDefault("space", change.oldRefs.get("space"));
                Long userId = change.refs.getOrDefault("user", change.oldRefs.get("user"));
                if (spaceId == null || userId == null) {
                    continue;
                }
                DocSpaceMember member = change.kind == Kind.DELETE ? null
                        : docSpaceMemberRepository.findById(change.id).orElse(null);
                DocSpaceDto seen = member == null ? null : DocSpaceDto.of(member.getSpace(), member.getRole());
                out.add(new EntityChangedEvent(Entity.DOC_SPACE_MEMBERSHIP, Change.CHANGED, null, userId, seen,
                        changes.actorId, changes.originClientId, userId, null, false, spaceId));
            }
        }

        private Long releaseProject(Long releaseId) {
            if (releaseId == null) {
                return null;
            }
            Tracked deleted = changes.find(Release.class, releaseId);
            if (deleted != null && deleted.kind == Kind.DELETE) {
                return projectRef(deleted);
            }
            return releaseRepository.findById(releaseId).map(release -> release.getProject().getId()).orElse(null);
        }

        private List<Long> teamUsers(Long teamId) {
            if (teamId == null) {
                return List.of();
            }
            List<Long> users = new ArrayList<>();
            teamRepository.findById(teamId).ifPresent(team -> users.add(team.getOwner().getId()));
            teamMemberRepository.findByTeamId(teamId).forEach(row -> users.add(row.getUser().getId()));
            return users;
        }

        private void pair(Long projectId, Long userId) {
            if (projectId != null && userId != null) {
                memberPairs.add(List.of(projectId, userId));
            }
        }

        private void emit(Entity entity, Change change, Long projectId, Long id, Object item) {
            emit(entity, change, projectId, id, item, false);
        }

        // Nothing for an item whose container is unknown (deleted with it).
        private void emit(Entity entity, Change change, Scope scope, Long id, Object item) {
            if (scope.spaceId() != null) {
                out.add(new EntityChangedEvent(entity, change, null, id, item, changes.actorId,
                        changes.originClientId, null, null, false, scope.spaceId()));
            } else if (scope.projectId() != null) {
                emit(entity, change, scope.projectId(), id, item);
            }
        }

        private void emit(Entity entity, Change change, Long projectId, Long id, Object item,
                          boolean readersChanged) {
            out.add(new EntityChangedEvent(entity, change, projectId, id, item, changes.actorId,
                    changes.originClientId, null, null, readersChanged));
        }

        private void emitAnonymous(Entity entity, Change change, Long projectId, Long id) {
            out.add(new EntityChangedEvent(entity, change, projectId, id, null, null, null, null, null, false));
        }

        private void emitTo(Long userId, Entity entity, Change change, Long projectId, Long id, Object item) {
            out.add(new EntityChangedEvent(entity, change, projectId, id, item, changes.actorId,
                    changes.originClientId, userId, null, false));
        }
    }
}
