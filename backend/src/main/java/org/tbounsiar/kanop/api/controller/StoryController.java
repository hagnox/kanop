// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.util.List;
import java.util.Locale;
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
import org.tbounsiar.kanop.api.dto.EstimateRequest;
import org.tbounsiar.kanop.api.dto.FeatureDto;
import org.tbounsiar.kanop.api.dto.SplitRequest;
import org.tbounsiar.kanop.api.dto.TaskDto;
import org.tbounsiar.kanop.api.dto.PlanRequest;
import org.tbounsiar.kanop.api.dto.RankRequest;
import org.tbounsiar.kanop.api.dto.StoryDto;
import org.tbounsiar.kanop.api.dto.StoryRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.service.StoryConversionService;
import org.tbounsiar.kanop.api.service.StoryPlanningService;
import org.tbounsiar.kanop.api.service.StoryService;
import org.tbounsiar.kanop.api.service.StoryService.Bucket;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/stories")
@RequiredArgsConstructor
public class StoryController {

    private final StoryService storyService;
    private final StoryPlanningService planningService;
    private final StoryConversionService conversionService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<StoryDto> list(@PathVariable Long projectId, @RequestParam(required = false) String bucket,
                               @RequestParam(required = false) Long sprintId,
                               @RequestParam(required = false) Long featureId,
                               @RequestParam(required = false) StoryState state,
                               @RequestParam(required = false) String tag,
                               @RequestParam(required = false) Long actorId) {
        return storyService.list(projectId, parseBucket(bucket), sprintId, featureId, state, tag, actorId);
    }

    private static Bucket parseBucket(String value) {
        if (value == null) {
            return null;
        }
        try {
            return Bucket.valueOf(value.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException exception) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "The bucket must be SANDBOX or BACKLOG");
        }
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public StoryDto create(@PathVariable Long projectId, @Valid @RequestBody StoryRequest request) {
        return storyService.create(projectId, request);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}")
    public StoryDto get(@PathVariable Long projectId, @PathVariable Long id) {
        return storyService.get(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}")
    public StoryDto update(@PathVariable Long projectId, @PathVariable Long id,
                           @Valid @RequestBody StoryRequest request) {
        return storyService.update(projectId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long projectId, @PathVariable Long id) {
        storyService.delete(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/accept")
    public StoryDto accept(@PathVariable Long projectId, @PathVariable Long id) {
        return storyService.accept(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/return-to-sandbox")
    public StoryDto returnToSandbox(@PathVariable Long projectId, @PathVariable Long id) {
        return storyService.returnToSandbox(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}/estimate")
    public StoryDto estimate(@PathVariable Long projectId, @PathVariable Long id,
                             @Valid @RequestBody EstimateRequest request) {
        return storyService.estimate(projectId, id, request.effort());
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}/rank")
    public List<StoryDto> rank(@PathVariable Long projectId, @PathVariable Long id,
                               @Valid @RequestBody RankRequest request) {
        return storyService.rank(projectId, id, request.rank());
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/plan")
    public StoryDto plan(@PathVariable Long projectId, @PathVariable Long id,
                         @Valid @RequestBody PlanRequest request) {
        return planningService.plan(projectId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/shift-to-next")
    public StoryDto shiftToNext(@PathVariable Long projectId, @PathVariable Long id) {
        return planningService.shiftToNext(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/unplan")
    public StoryDto unplan(@PathVariable Long projectId, @PathVariable Long id) {
        return planningService.unplan(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/done")
    public StoryDto done(@PathVariable Long projectId, @PathVariable Long id) {
        return planningService.done(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/undone")
    public StoryDto undone(@PathVariable Long projectId, @PathVariable Long id) {
        return planningService.undone(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/copy")
    @ResponseStatus(HttpStatus.CREATED)
    public StoryDto copy(@PathVariable Long projectId, @PathVariable Long id) {
        return conversionService.copy(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/split")
    public List<StoryDto> split(@PathVariable Long projectId, @PathVariable Long id,
                                @Valid @RequestBody SplitRequest request) {
        return conversionService.split(projectId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/turn-into-feature")
    @ResponseStatus(HttpStatus.CREATED)
    public FeatureDto turnIntoFeature(@PathVariable Long projectId, @PathVariable Long id) {
        return conversionService.turnIntoFeature(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/turn-into-task")
    @ResponseStatus(HttpStatus.CREATED)
    public TaskDto turnIntoTask(@PathVariable Long projectId, @PathVariable Long id) {
        return conversionService.turnIntoTask(projectId, id);
    }
}
