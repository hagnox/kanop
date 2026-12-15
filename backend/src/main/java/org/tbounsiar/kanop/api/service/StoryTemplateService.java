// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.ApplyTemplateRequest;
import org.tbounsiar.kanop.api.dto.ApplyTemplateResult;
import org.tbounsiar.kanop.api.dto.Colors;
import org.tbounsiar.kanop.api.dto.StoryTemplateDto;
import org.tbounsiar.kanop.api.dto.StoryTemplateRequest;
import org.tbounsiar.kanop.api.dto.StoryTemplateTaskRequest;
import org.tbounsiar.kanop.api.dto.TaskDto;
import org.tbounsiar.kanop.api.dto.TaskRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ScmRepository;
import org.tbounsiar.kanop.api.model.StoryTemplate;
import org.tbounsiar.kanop.api.model.StoryTemplateTask;
import org.tbounsiar.kanop.api.model.TaskType;
import org.tbounsiar.kanop.api.repository.ScmRepositoryRepository;
import org.tbounsiar.kanop.api.repository.StoryTemplateRepository;

/**
 * Per-project story templates: story defaults plus an ordered task list that is turned into the
 * tasks of a story in one call. Managed by the Product Owner and the Scrum Master, applied by
 * whoever may create a task on the story.
 */
@Service
@RequiredArgsConstructor
public class StoryTemplateService {

    private final StoryTemplateRepository templateRepository;
    private final PlanningSupport planning;
    private final TaskService taskService;
    private final ScmRepositoryRepository repositoryRepository;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<StoryTemplateDto> list(Long projectId) {
        return templateRepository.findByProjectIdOrderByPositionAscIdAsc(projectId).stream()
                .map(StoryTemplateDto::of).toList();
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public StoryTemplateDto get(Long projectId, Long id) {
        return StoryTemplateDto.of(find(projectId, id));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public StoryTemplateDto create(Long projectId, StoryTemplateRequest request) {
        Project project = planning.lockProject(projectId);
        List<StoryTemplate> templates = templateRepository.findByProjectIdOrderByPositionAscIdAsc(projectId);
        requireUniqueName(templates, request.name(), null);
        StoryTemplate template = new StoryTemplate();
        template.setProject(project);
        template.setPosition(templates.size() + 1);
        fill(template, request, repositories(projectId, request));
        templateRepository.save(template);
        return StoryTemplateDto.of(template);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public StoryTemplateDto update(Long projectId, Long id, StoryTemplateRequest request) {
        planning.lockProject(projectId);
        StoryTemplate template = find(projectId, id);
        requireUniqueName(templateRepository.findByProjectIdOrderByPositionAscIdAsc(projectId), request.name(), id);
        fill(template, request, repositories(projectId, request));
        return StoryTemplateDto.of(template);
    }

    /** Stories created from the deleted template keep working: their template link is cleared by the database. */
    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public void delete(Long projectId, Long id) {
        planning.lockProject(projectId);
        templateRepository.delete(find(projectId, id));
        List<StoryTemplate> remaining = templateRepository.findByProjectIdOrderByPositionAscIdAsc(projectId).stream()
                .filter(template -> !template.getId().equals(id)).toList();
        for (int index = 0; index < remaining.size(); index++) {
            remaining.get(index).setPosition(index + 1);
        }
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public ApplyTemplateResult apply(Long projectId, Long storyId, ApplyTemplateRequest request) {
        return applyTasks(projectId, storyId, find(projectId, request.templateId()));
    }

    StoryTemplate find(Long projectId, Long id) {
        return templateRepository.findByIdAndProjectId(id, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.STORY_TEMPLATE_NOT_FOUND));
    }

    /**
     * Creates the missing tasks through the regular story-task creation, so ranks, sprint, activity
     * and events are the same as a manual creation. A template task is skipped when the story
     * already has a task with the same trimmed name, ignoring case.
     */
    @Transactional
    ApplyTemplateResult applyTasks(Long projectId, Long storyId, StoryTemplate template) {
        Set<String> names = new HashSet<>();
        taskService.listByStory(projectId, storyId).forEach(task -> names.add(key(task.name())));
        List<TaskDto> created = new ArrayList<>();
        List<String> skipped = new ArrayList<>();
        for (StoryTemplateTask source : template.getTasks()) {
            if (!names.add(key(source.getName()))) {
                skipped.add(source.getName());
                continue;
            }
            created.add(taskService.createForStory(projectId, storyId, new TaskRequest(source.getName(),
                    source.getDescription(), null, source.getEstimation(), source.getColor(), TaskType.STORY,
                    List.of()), source.getRepository()));
        }
        return new ApplyTemplateResult(created, skipped);
    }

    /** The repositories named by the template tasks, each linked to this project, else 400. */
    private Map<Long, ScmRepository> repositories(Long projectId, StoryTemplateRequest request) {
        Map<Long, ScmRepository> repositories = new HashMap<>();
        if (request.tasks() == null) {
            return repositories;
        }
        for (StoryTemplateTaskRequest task : request.tasks()) {
            Long id = task.repositoryId();
            if (id != null && !repositories.containsKey(id)) {
                repositories.put(id, repositoryRepository.findByIdAndProjectId(id, projectId).orElseThrow(() ->
                        new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                                "repositoryId " + id + " is not a repository of this project")));
            }
        }
        return repositories;
    }

    // The whole task list is replaced on update: the editor always sends the complete ordered list.
    private static void fill(StoryTemplate template, StoryTemplateRequest request,
                             Map<Long, ScmRepository> repositories) {
        template.setName(request.name().strip());
        template.setDescription(request.description());
        template.setStoryType(request.storyType());
        template.setColor(Colors.next(template.getColor(), request.color()));
        template.getTasks().clear();
        List<StoryTemplateTaskRequest> tasks = request.tasks() == null ? List.of() : request.tasks();
        for (int index = 0; index < tasks.size(); index++) {
            StoryTemplateTaskRequest source = tasks.get(index);
            StoryTemplateTask task = new StoryTemplateTask();
            task.setTemplate(template);
            task.setPosition(index + 1);
            task.setName(source.name().strip());
            task.setDescription(source.description());
            task.setEstimation(source.estimation());
            task.setColor(source.color());
            task.setRepository(source.repositoryId() == null ? null : repositories.get(source.repositoryId()));
            template.getTasks().add(task);
        }
    }

    private static String key(String name) {
        return name.strip().toLowerCase();
    }

    private static void requireUniqueName(List<StoryTemplate> templates, String name, Long ownId) {
        boolean taken = templates.stream().anyMatch(template -> !template.getId().equals(ownId)
                && template.getName().equalsIgnoreCase(name.strip()));
        if (taken) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.STORY_TEMPLATE_NAME_TAKEN);
        }
    }
}
