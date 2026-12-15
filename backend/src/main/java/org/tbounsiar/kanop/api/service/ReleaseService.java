// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.ReleaseDto;
import org.tbounsiar.kanop.api.dto.ReleaseRequest;
import org.tbounsiar.kanop.api.event.StateChangeCause;
import org.tbounsiar.kanop.api.event.TimeboxChangedEvent;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Feature;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.Release;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.TimeboxState;
import org.tbounsiar.kanop.api.repository.FeatureRepository;
import org.tbounsiar.kanop.api.repository.ReleaseRepository;
import org.tbounsiar.kanop.api.repository.SprintRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;

@Service
@RequiredArgsConstructor
public class ReleaseService {

    private final ProjectTypeGuard projectType;
    private final DomainEvents events;
    private final ReleaseAssembler assembler;
    private final ReleaseRepository releaseRepository;
    private final SprintRepository sprintRepository;
    private final StoryRepository storyRepository;
    private final FeatureRepository featureRepository;
    private final TaskRepository taskRepository;
    private final RankingService rankingService;
    private final PlanningSupport planning;
    private final ReleaseTagService releaseTags;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<ReleaseDto> list(Long projectId) {
        projectType.requireScrum(projectId);
        return assembler.toDtos(releaseRepository.findByProjectIdOrderByOrderNumber(projectId));
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public ReleaseDto get(Long projectId, Long id) {
        projectType.requireScrum(projectId);
        return assembler.toDtos(List.of(find(projectId, id))).getFirst();
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public ReleaseDto create(Long projectId, ReleaseRequest request) {
        projectType.requireScrum(projectId);
        Project project = planning.lockProject(projectId);
        List<Release> releases = releaseRepository.findByProjectIdOrderByOrderNumber(projectId);
        checkDates(project, request);
        if (releaseRepository.existsByProjectIdAndName(projectId, request.name())) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.RELEASE_NAME_TAKEN);
        }
        if (!releases.isEmpty() && !request.startDate().isAfter(releases.getLast().getEndDate())) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.RELEASE_OVERLAP);
        }
        Release release = new Release();
        release.setProject(project);
        release.setName(request.name());
        release.setVision(request.vision());
        release.setStartDate(request.startDate());
        release.setEndDate(request.endDate());
        release.setOrderNumber(releases.size() + 1);
        if (releases.isEmpty()) {
            release.setState(TimeboxState.IN_PROGRESS);
            release.setInProgressAt(Instant.now());
        }
        releaseRepository.save(release);
        releaseTags.relink(projectId);
        return assembler.toDtos(List.of(release)).getFirst();
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public ReleaseDto update(Long projectId, Long id, ReleaseRequest request) {
        projectType.requireScrum(projectId);
        Project project = planning.lockProject(projectId);
        Release release = find(projectId, id);
        if (releaseRepository.existsByProjectIdAndNameAndIdNot(projectId, request.name(), id)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.RELEASE_NAME_TAKEN);
        }
        if (release.getState() != TimeboxState.DONE) {
            checkDates(project, request);
            List<Release> releases = releaseRepository.findByProjectIdOrderByOrderNumber(projectId);
            int index = releases.indexOf(release);
            if (index > 0 && !request.startDate().isAfter(releases.get(index - 1).getEndDate())) {
                throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.RELEASE_OVERLAP);
            }
            if (index < releases.size() - 1 && !request.endDate().isBefore(releases.get(index + 1).getStartDate())) {
                throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.RELEASE_OVERLAP);
            }
            for (Sprint sprint : sprintRepository.findByReleaseIdOrderByOrderNumber(id)) {
                if (sprint.getStartDate().isBefore(request.startDate()) || sprint.getEndDate().isAfter(request.endDate())) {
                    throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.SPRINTS_OUTSIDE_RELEASE);
                }
            }
            release.setStartDate(request.startDate());
            release.setEndDate(request.endDate());
        }
        boolean renamed = !release.getName().equals(request.name());
        release.setName(request.name());
        release.setVision(request.vision());
        if (renamed) {
            releaseTags.relink(projectId);
        }
        return assembler.toDtos(List.of(release)).getFirst();
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public void delete(Long projectId, Long id) {
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        Release release = find(projectId, id);
        requireState(release, TimeboxState.WAIT);
        List<Sprint> sprints = sprintRepository.findByReleaseIdOrderByOrderNumber(id);
        List<Story> stories = storyRepository.findByReleaseId(id);
        planning.sendToBacklog(projectId, stories,
                new StateChangeCause(StateChangeCause.Kind.RELEASE_DELETED, release.getName()));
        if (!sprints.isEmpty()) {
            taskRepository.deleteAll(taskRepository.findBySprintIdInAndStoryIsNull(
                    sprints.stream().map(Sprint::getId).toList()));
        }
        for (Feature feature : featureRepository.findByReleaseIdInOrderByRank(List.of(id))) {
            feature.setRelease(null);
        }
        List<Release> remaining = rankingService.without(
                releaseRepository.findByProjectIdOrderByOrderNumber(projectId), release);
        sprintRepository.deleteAll(sprints);
        releaseRepository.delete(release);
        // A flush runs updates before deletes: the freed rank must be gone before the ranks after it move down
        // (unique per project).
        releaseRepository.flush();
        rankingService.assign(remaining, Release::setOrderNumber);
        // Its tags are now unmatched: keep them within the bound.
        releaseTags.relink(projectId);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public ReleaseDto activate(Long projectId, Long id) {
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        Release release = find(projectId, id);
        requireState(release, TimeboxState.WAIT);
        if (releaseRepository.existsByProjectIdAndStateAndIdNot(projectId, TimeboxState.IN_PROGRESS, id)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ANOTHER_RELEASE_IN_PROGRESS);
        }
        List<Release> releases = releaseRepository.findByProjectIdOrderByOrderNumber(projectId);
        int index = releases.indexOf(release);
        if (index > 0 && releases.get(index - 1).getState() != TimeboxState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_RELEASE_STATE);
        }
        release.setState(TimeboxState.IN_PROGRESS);
        release.setInProgressAt(Instant.now());
        ReleaseDto dto = assembler.toDtos(List.of(release)).getFirst();
        events.timebox(TimeboxChangedEvent.Kind.RELEASE, TimeboxChangedEvent.Change.ACTIVATED, projectId, id, dto);
        return dto;
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public ReleaseDto close(Long projectId, Long id) {
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        Release release = find(projectId, id);
        requireState(release, TimeboxState.IN_PROGRESS);
        boolean openSprint = sprintRepository.findByReleaseIdOrderByOrderNumber(id).stream()
                .anyMatch(sprint -> sprint.getState() != TimeboxState.DONE);
        if (openSprint) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.RELEASE_HAS_OPEN_SPRINTS);
        }
        release.setState(TimeboxState.DONE);
        release.setDoneAt(Instant.now());
        ReleaseDto dto = assembler.toDtos(List.of(release)).getFirst();
        events.timebox(TimeboxChangedEvent.Kind.RELEASE, TimeboxChangedEvent.Change.CLOSED, projectId, id, dto);
        return dto;
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public ReleaseDto reopen(Long projectId, Long id) {
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        Release release = find(projectId, id);
        requireState(release, TimeboxState.DONE);
        if (releaseRepository.existsByProjectIdAndStateAndIdNot(projectId, TimeboxState.IN_PROGRESS, id)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ANOTHER_RELEASE_IN_PROGRESS);
        }
        List<Release> releases = releaseRepository.findByProjectIdOrderByOrderNumber(projectId);
        int index = releases.indexOf(release);
        if (index < releases.size() - 1 && releases.get(index + 1).getState() != TimeboxState.WAIT) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_RELEASE_STATE);
        }
        release.setState(TimeboxState.IN_PROGRESS);
        release.setDoneAt(null);
        return assembler.toDtos(List.of(release)).getFirst();
    }

    private void checkDates(Project project, ReleaseRequest request) {
        if (!request.startDate().isBefore(request.endDate())) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_DATES,
                    "The start date must be before the end date");
        }
        if (request.startDate().isBefore(project.getStartDate())) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_DATES,
                    "The release cannot start before the project");
        }
    }

    private void requireState(Release release, TimeboxState expected) {
        if (release.getState() != expected) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_RELEASE_STATE);
        }
    }

    private Release find(Long projectId, Long id) {
        return planning.findRelease(projectId, id);
    }
}
