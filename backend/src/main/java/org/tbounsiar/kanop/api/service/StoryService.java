// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.Colors;
import org.tbounsiar.kanop.api.dto.StoryDto;
import org.tbounsiar.kanop.api.dto.StoryRequest;
import org.tbounsiar.kanop.api.event.ItemChange;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.api.model.Feature;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.StoryTemplate;
import org.tbounsiar.kanop.api.model.Tags;
import org.tbounsiar.kanop.api.repository.FeatureRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.config.security.ProjectSecurity;

import static org.tbounsiar.kanop.api.model.StoryState.ACCEPTED;
import static org.tbounsiar.kanop.api.model.StoryState.DONE;
import static org.tbounsiar.kanop.api.model.StoryState.ESTIMATED;
import static org.tbounsiar.kanop.api.model.StoryState.IN_PROGRESS;
import static org.tbounsiar.kanop.api.model.StoryState.PLANNED;
import static org.tbounsiar.kanop.api.model.StoryState.SUGGESTED;

@Service
@RequiredArgsConstructor
public class StoryService {

    public enum Bucket {
        SANDBOX(List.of(SUGGESTED)),
        BACKLOG(List.of(ACCEPTED, ESTIMATED));

        private final List<StoryState> states;

        Bucket(List<StoryState> states) {
            this.states = states;
        }
    }

    private final StoryRepository storyRepository;
    private final FeatureRepository featureRepository;
    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final RankingService rankingService;
    private final PlanningSupport planning;
    private final StoryAssembler assembler;
    private final ProjectSecurity security;
    private final SprintSnapshotService snapshots;
    private final StoryTransitions transitions;
    private final StoryFollowerService followers;
    private final DomainEvents events;
    private final StoryTemplateService templates;
    private final TagCatalog tagCatalog;
    private final ProjectPreferencesService preferences;
    private final ActorService actors;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<StoryDto> list(Long projectId, Bucket bucket, Long sprintId, Long featureId, StoryState state,
                               String tag, Long actorId) {
        List<StoryState> states = bucket == null ? Arrays.asList(StoryState.values()) : bucket.states;
        if (state != null) {
            states = states.stream().filter(state::equals).toList();
        }
        List<Story> stories = states.isEmpty() ? List.of()
                : storyRepository.findFiltered(projectId, states, featureId, sprintId);
        if (tag != null && !tag.isBlank()) {
            stories = stories.stream().filter(story -> Tags.contains(story.getTags(), tag.strip())).toList();
        }
        if (actorId != null) {
            stories = stories.stream()
                    .filter(story -> story.getActors().stream().anyMatch(actor -> actor.getId().equals(actorId)))
                    .toList();
        }
        return assembler.toDtos(stories);
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public StoryDto get(Long projectId, Long id) {
        return assembler.toDto(find(projectId, id));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.memberWritable(#projectId)")
    @Transactional
    public StoryDto create(Long projectId, StoryRequest request) {
        Project project = lockProject(projectId);
        if (storyRepository.existsByProjectIdAndName(projectId, request.name())) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.STORY_NAME_TAKEN);
        }
        Story story = new Story();
        story.setProject(project);
        story.setState(SUGGESTED);
        story.setUid(storyRepository.findMaxUid(projectId).orElse(0) + 1);
        story.setRank(storyRepository.findMaxRankByState(projectId, SUGGESTED).orElse(0) + 1);
        story.setSuggestedAt(Instant.now());
        story.setCreator(userRepository.getReferenceById(CurrentUser.id()));
        apply(story, request);
        StoryTemplate template = request.templateId() == null ? null
                : templates.find(projectId, request.templateId());
        if (template != null) {
            fillFromTemplate(story, template, request);
        }
        requireType(story);
        link(story, request);
        storyRepository.save(story);
        followers.autoFollow(story.getId(), CurrentUser.id());
        if (template != null && security.projectWritable(projectId)) {
            templates.applyTasks(projectId, story.getId(), template);
        }
        return publish(story, ItemChange.CREATED);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.canEditStory(#projectId, #id)")
    @Transactional
    public StoryDto update(Long projectId, Long id, StoryRequest request) {
        lockProject(projectId);
        Story story = find(projectId, id);
        if (!security.poWritable(projectId)
                && !(story.getState() == SUGGESTED && isCreator(story))) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN);
        }
        if (story.getState() == DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.STORY_DONE);
        }
        if (storyRepository.existsByProjectIdAndNameAndIdNot(projectId, request.name(), id)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.STORY_NAME_TAKEN);
        }
        Long previousDependency = story.getDependsOn() == null ? null : story.getDependsOn().getId();
        apply(story, request);
        requireType(story);
        link(story, request);
        if (story.getDependsOn() != null && !story.getDependsOn().getId().equals(previousDependency)
                && story.getState().compareTo(PLANNED) < 0) {
            keepAfterDependency(story);
        }
        snapshots.record(story.getSprint());
        return publish(story, ItemChange.UPDATED);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.canDeleteStory(#projectId, #id)")
    @Transactional
    public void delete(Long projectId, Long id) {
        lockProject(projectId);
        Story story = find(projectId, id);
        if (!security.poWritable(projectId) && !isCreator(story)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN);
        }
        if (story.getState().compareTo(PLANNED) >= 0) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.STORY_ALREADY_PLANNED);
        }
        storyRepository.findByDependsOnId(id).forEach(dependent -> dependent.setDependsOn(null));
        List<Story> remaining = rankingService.without(bucket(story), story);
        events.item(CommentTargetType.STORY, ItemChange.DELETED, projectId, id, assembler.toDto(story));
        storyRepository.delete(story);
        rankingService.assign(remaining, Story::setRank);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poWritable(#projectId)")
    @Transactional
    public StoryDto accept(Long projectId, Long id) {
        lockProject(projectId);
        Story story = find(projectId, id);
        requireState(story, SUGGESTED);
        if (story.getDependsOn() != null && story.getDependsOn().getState() == SUGGESTED) {
            throw DependencyRefusal.of(Code.DEPENDENCY_NOT_ACCEPTED, story.getDependsOn());
        }
        rankingService.assign(rankingService.without(bucket(story), story), Story::setRank);
        story.setAcceptedAt(Instant.now());
        if (preferences.current(projectId).isNoEstimation()) {
            // Legacy noEstimation: an accepted story skips estimation with one point.
            transitions.change(story, ESTIMATED);
            story.setEffort(BigDecimal.ONE);
            story.setEstimatedAt(story.getAcceptedAt());
        } else {
            transitions.change(story, ACCEPTED);
        }
        planning.placeInBacklog(story, Integer.MAX_VALUE);
        return assembler.toDto(story);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poWritable(#projectId)")
    @Transactional
    public StoryDto returnToSandbox(Long projectId, Long id) {
        lockProject(projectId);
        Story story = find(projectId, id);
        requireState(story, ACCEPTED, ESTIMATED);
        storyRepository.findByDependsOnId(id).stream()
                .filter(dependent -> dependent.getState() != SUGGESTED)
                .findFirst()
                .ifPresent(dependent -> {
                    throw DependencyRefusal.of(Code.DEPENDENT_STORY_ACCEPTED, dependent);
                });
        rankingService.assign(rankingService.without(bucket(story), story), Story::setRank);
        List<Story> sandbox = storyRepository.findBucket(projectId, Bucket.SANDBOX.states);
        transitions.change(story, SUGGESTED);
        story.setEffort(null);
        story.setAcceptedAt(null);
        story.setEstimatedAt(null);
        rankingService.assign(rankingService.moved(sandbox, story, 1), Story::setRank);
        return assembler.toDto(story);
    }

    @PreAuthorize("@security.visible(#projectId) and (@security.teamWritable(#projectId) "
            + "or @security.poWritable(#projectId))")
    @Transactional
    public StoryDto estimate(Long projectId, Long id, BigDecimal effort) {
        lockProject(projectId);
        Story story = find(projectId, id);
        requireState(story, ACCEPTED, ESTIMATED);
        if (effort == null) {
            transitions.change(story, ACCEPTED);
            story.setEffort(null);
            story.setEstimatedAt(null);
        } else {
            if (story.getState() == ACCEPTED) {
                story.setEstimatedAt(Instant.now());
            }
            transitions.change(story, ESTIMATED);
            story.setEffort(effort);
        }
        return assembler.toDto(story);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public List<StoryDto> rank(Long projectId, Long id, int rank) {
        lockProject(projectId);
        Story story = find(projectId, id);
        boolean inSprint = story.getState() == PLANNED || story.getState() == IN_PROGRESS;
        if (!inSprint && !security.poWritable(projectId)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN);
        }
        List<Story> bucket = bucket(story);
        if (inSprint) {
            List<Story> open = rankingService.moved(PlanningSupport.openStories(bucket, null), story, rank);
            checkDependencyOrder(story, open);
            List<Story> done = PlanningSupport.doneStories(bucket, null);
            planning.assignRanks(open, done);
            List<Story> all = new ArrayList<>(open);
            all.addAll(done);
            return assembler.toDtos(all);
        }
        List<Story> ordered = rankingService.moved(bucket, story, rank);
        checkDependencyOrder(story, ordered);
        rankingService.assign(ordered, Story::setRank);
        return assembler.toDtos(ordered);
    }

    private StoryDto publish(Story story, ItemChange change) {
        StoryDto dto = assembler.toDto(story);
        events.item(CommentTargetType.STORY, change, story.getProject().getId(), story.getId(), dto);
        return dto;
    }

    private void checkDependencyOrder(Story story, List<Story> ordered) {
        planning.checkDependencyOrder(story, ordered);
    }

    private void keepAfterDependency(Story story) {
        List<Story> ordered = bucket(story);
        int dependencyPosition = indexOfId(ordered, story.getDependsOn().getId());
        if (dependencyPosition >= 0 && dependencyPosition > ordered.indexOf(story)) {
            List<Story> moved = rankingService.moved(ordered, story, dependencyPosition + 1);
            checkDependencyOrder(story, moved);
            rankingService.assign(moved, Story::setRank);
        }
    }

    private static int indexOfId(List<Story> stories, Long id) {
        return PlanningSupport.indexOfId(stories, id);
    }

    private List<Story> bucket(Story story) {
        return switch (story.getState()) {
            case SUGGESTED -> storyRepository.findBucket(story.getProject().getId(), Bucket.SANDBOX.states);
            case ACCEPTED, ESTIMATED -> storyRepository.findBucket(story.getProject().getId(), Bucket.BACKLOG.states);
            case PLANNED, IN_PROGRESS -> {
                if (story.getSprint() == null) {
                    throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_STORY_STATE);
                }
                yield storyRepository.findSprintBucket(story.getSprint().getId());
            }
            default -> throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_STORY_STATE);
        };
    }

    private void requireState(Story story, StoryState... allowed) {
        if (!Arrays.asList(allowed).contains(story.getState())) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_STORY_STATE);
        }
    }

    private void apply(Story story, StoryRequest request) {
        story.setName(request.name());
        story.setDescription(request.description());
        story.setNotes(request.notes());
        story.setType(request.type());
        story.setBusinessValue(request.businessValue() == null ? 0 : request.businessValue());
        story.setOrigin(request.origin());
        story.setAffectVersion(request.affectVersion());
        story.setColor(Colors.next(story.getColor(), request.color()));
        tagCatalog.replace(story.getProject().getId(), story.getTags(), request.tags());
        if (request.actorIds() != null) {
            story.getActors().clear();
            story.getActors().addAll(actors.resolve(story.getProject().getId(), request.actorIds()));
        }
    }

    // The template only fills what the request left empty.
    private static void fillFromTemplate(Story story, StoryTemplate template, StoryRequest request) {
        story.setTemplate(template);
        if (story.getType() == null) {
            story.setType(template.getStoryType());
        }
        if (story.getDescription() == null || story.getDescription().isBlank()) {
            story.setDescription(template.getDescription());
        }
        if (request.color() == null) {
            story.setColor(template.getColor());
        }
    }

    private static void requireType(Story story) {
        if (story.getType() == null) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR, "The story type is required");
        }
    }

    private void link(Story story, StoryRequest request) {
        Long projectId = story.getProject().getId();
        Long currentFeature = story.getFeature() == null ? null : story.getFeature().getId();
        if (request.featureId() == null) {
            story.setFeature(null);
        } else if (!request.featureId().equals(currentFeature)) {
            Feature feature = featureRepository.findByIdAndProjectId(request.featureId(), projectId)
                    .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.FEATURE_NOT_FOUND));
            if (feature.getDoneAt() != null) {
                throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.FEATURE_DONE);
            }
            story.setFeature(feature);
        }
        if (request.dependsOnId() == null) {
            story.setDependsOn(null);
            return;
        }
        // The details panel sends the dependency back with every save: an unchanged one is not checked again,
        // or a story whose dependency went back to the backlog (sprint deleted) could no longer be edited.
        if (story.getDependsOn() != null && request.dependsOnId().equals(story.getDependsOn().getId())) {
            return;
        }
        Story dependency = storyRepository.findByIdAndProjectId(request.dependsOnId(), projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_DEPENDENCY));
        for (Story ancestor = dependency; ancestor != null; ancestor = ancestor.getDependsOn()) {
            if (ancestor == story) {
                throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_DEPENDENCY);
            }
        }
        if (story.getState() != SUGGESTED && dependency.getState() == SUGGESTED) {
            throw DependencyRefusal.of(Code.DEPENDENCY_NOT_ACCEPTED, dependency);
        }
        // A story already in a sprint keeps the planning rule: its dependency must be done or planned no later.
        if (story.getSprint() != null && !planning.plannedInTime(dependency, story.getSprint())) {
            throw DependencyRefusal.of(Code.DEPENDENCY_NOT_PLANNED, dependency);
        }
        story.setDependsOn(dependency);
    }

    private boolean isCreator(Story story) {
        return story.getCreator() != null && Objects.equals(story.getCreator().getId(), CurrentUser.id());
    }

    private Story find(Long projectId, Long id) {
        return storyRepository.findByIdAndProjectId(id, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.STORY_NOT_FOUND));
    }

    private Project lockProject(Long projectId) {
        return projectRepository.findByIdForUpdate(projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND));
    }
}
