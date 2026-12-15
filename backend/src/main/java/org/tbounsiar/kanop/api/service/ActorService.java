// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.ActorDto;
import org.tbounsiar.kanop.api.dto.ActorRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Actor;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.repository.ActorRepository;
import org.tbounsiar.kanop.api.repository.ActorStoryCount;
import org.tbounsiar.kanop.api.repository.ProjectRepository;

/** The actors (personas) of a project: read by everyone who sees it, written by its Product Owner or Scrum Master. */
@Service
@RequiredArgsConstructor
public class ActorService {

    private final ActorRepository actorRepository;
    private final ProjectRepository projectRepository;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<ActorDto> list(Long projectId) {
        return toDtos(actorRepository.findByProjectSorted(projectId));
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public ActorDto get(Long projectId, Long id) {
        return toDtos(List.of(find(projectId, id))).getFirst();
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public ActorDto create(Long projectId, ActorRequest request) {
        Project project = lockProject(projectId);
        String name = request.name().strip();
        if (actorRepository.existsByProjectIdAndNameIgnoreCase(projectId, name)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ACTOR_NAME_TAKEN);
        }
        Actor actor = new Actor();
        actor.setProject(project);
        actor.setUid(actorRepository.findMaxUid(projectId).orElse(0) + 1);
        actor.setName(name);
        actorRepository.save(actor);
        return new ActorDto(actor.getId(), actor.getUid(), actor.getName(), 0);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public ActorDto update(Long projectId, Long id, ActorRequest request) {
        lockProject(projectId);
        Actor actor = find(projectId, id);
        String name = request.name().strip();
        if (actorRepository.existsByProjectIdAndNameIgnoreCaseAndIdNot(projectId, name, id)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ACTOR_NAME_TAKEN);
        }
        actor.setName(name);
        return toDtos(List.of(actor)).getFirst();
    }

    /** The stories stay: the database drops their links to the actor. */
    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public void delete(Long projectId, Long id) {
        lockProject(projectId);
        actorRepository.delete(find(projectId, id));
    }

    /** The actors of the project with these ids; an id of another project or of no actor is refused. */
    List<Actor> resolve(Long projectId, Collection<Long> ids) {
        List<Actor> actors = ids.isEmpty() ? List.of() : actorRepository.findByProjectIdAndIdIn(projectId, ids);
        if (actors.size() != ids.stream().distinct().count()) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.ACTOR_NOT_FOUND);
        }
        return actors;
    }

    private List<ActorDto> toDtos(List<Actor> actors) {
        Map<Long, Long> counts = actors.isEmpty() ? Map.of()
                : actorRepository.countStories(actors.stream().map(Actor::getId).toList()).stream()
                        .collect(Collectors.toMap(ActorStoryCount::actorId, ActorStoryCount::count));
        return actors.stream()
                .map(actor -> new ActorDto(actor.getId(), actor.getUid(), actor.getName(),
                        counts.getOrDefault(actor.getId(), 0L)))
                .toList();
    }

    private Actor find(Long projectId, Long id) {
        return actorRepository.findByIdAndProjectId(id, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.ACTOR_NOT_FOUND));
    }

    private Project lockProject(Long projectId) {
        return projectRepository.findByIdForUpdate(projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND));
    }
}
