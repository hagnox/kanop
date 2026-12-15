// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.DailyTasksDto;
import org.tbounsiar.kanop.api.dto.RankRequest;
import org.tbounsiar.kanop.api.dto.StoryDto;
import org.tbounsiar.kanop.api.dto.TaskBlockedRequest;
import org.tbounsiar.kanop.api.dto.TaskDto;
import org.tbounsiar.kanop.api.dto.TaskEstimationRequest;
import org.tbounsiar.kanop.api.dto.TaskRequest;
import org.tbounsiar.kanop.api.dto.TaskStateRequest;
import org.tbounsiar.kanop.api.dto.TaskStoryRequest;
import org.tbounsiar.kanop.api.service.MyTaskService;
import org.tbounsiar.kanop.api.service.TaskConversionService;
import org.tbounsiar.kanop.api.service.TaskService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}")
@RequiredArgsConstructor
public class TaskController {

    private final TaskService taskService;
    private final TaskConversionService conversionService;
    private final MyTaskService myTaskService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/sprints/{sprintId}/tasks")
    public List<TaskDto> listBySprint(@PathVariable Long projectId, @PathVariable Long sprintId) {
        return taskService.listBySprint(projectId, sprintId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/sprints/{sprintId}/tasks")
    @ResponseStatus(HttpStatus.CREATED)
    public TaskDto createForSprint(@PathVariable Long projectId, @PathVariable Long sprintId,
                                   @Valid @RequestBody TaskRequest request) {
        return taskService.createForSprint(projectId, sprintId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/sprints/{sprintId}/tasks/copy-recurrent")
    @ResponseStatus(HttpStatus.CREATED)
    public List<TaskDto> copyRecurrent(@PathVariable Long projectId, @PathVariable Long sprintId) {
        return taskService.copyRecurrent(projectId, sprintId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/stories/{storyId}/tasks")
    public List<TaskDto> listByStory(@PathVariable Long projectId, @PathVariable Long storyId) {
        return taskService.listByStory(projectId, storyId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/stories/{storyId}/tasks")
    @ResponseStatus(HttpStatus.CREATED)
    public TaskDto createForStory(@PathVariable Long projectId, @PathVariable Long storyId,
                                  @Valid @RequestBody TaskRequest request) {
        return taskService.createForStory(projectId, storyId, request);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/tasks/{id}")
    public TaskDto get(@PathVariable Long projectId, @PathVariable Long id) {
        return taskService.get(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/tasks/{id}/copy")
    @ResponseStatus(HttpStatus.CREATED)
    public TaskDto copy(@PathVariable Long projectId, @PathVariable Long id) {
        return taskService.copy(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/tasks/{id}/turn-into-story")
    @ResponseStatus(HttpStatus.CREATED)
    public StoryDto turnIntoStory(@PathVariable Long projectId, @PathVariable Long id) {
        return conversionService.turnIntoStory(projectId, id);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/daily-tasks")
    public DailyTasksDto daily(@PathVariable Long projectId, @RequestParam(defaultValue = "1") int days) {
        return myTaskService.daily(projectId, days);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/tasks/{id}")
    public TaskDto update(@PathVariable Long projectId, @PathVariable Long id,
                          @Valid @RequestBody TaskRequest request) {
        return taskService.update(projectId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/tasks/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long projectId, @PathVariable Long id) {
        taskService.delete(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/tasks/{id}/state")
    public TaskDto setState(@PathVariable Long projectId, @PathVariable Long id,
                            @Valid @RequestBody TaskStateRequest request) {
        return taskService.setState(projectId, id, request.state(), request.rank(), request.columnId(),
                request.storyId(), request.type());
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/tasks/{id}/story")
    public TaskDto moveToStory(@PathVariable Long projectId, @PathVariable Long id,
                               @Valid @RequestBody TaskStoryRequest request) {
        return taskService.moveToStory(projectId, id, request.storyId());
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/tasks/{id}/estimation")
    public TaskDto setEstimation(@PathVariable Long projectId, @PathVariable Long id,
                                 @Valid @RequestBody TaskEstimationRequest request) {
        return taskService.setEstimation(projectId, id, request.estimation());
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/tasks/{id}/rank")
    public List<TaskDto> rank(@PathVariable Long projectId, @PathVariable Long id,
                              @Valid @RequestBody RankRequest request) {
        return taskService.rank(projectId, id, request.rank());
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/tasks/{id}/take")
    public TaskDto take(@PathVariable Long projectId, @PathVariable Long id) {
        return taskService.take(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/tasks/{id}/release")
    public TaskDto release(@PathVariable Long projectId, @PathVariable Long id) {
        return taskService.release(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/tasks/{id}/blocked")
    public TaskDto setBlocked(@PathVariable Long projectId, @PathVariable Long id,
                              @Valid @RequestBody TaskBlockedRequest request) {
        return taskService.setBlocked(projectId, id, request.blocked());
    }
}
