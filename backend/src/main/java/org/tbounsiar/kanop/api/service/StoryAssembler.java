// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.References;
import org.tbounsiar.kanop.api.dto.StoryDto;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.model.Actor;
import org.tbounsiar.kanop.api.model.AttachmentTargetType;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.Tags;
import org.tbounsiar.kanop.api.model.StoryTestState;
import org.tbounsiar.kanop.api.repository.AcceptanceTestRepository;
import org.tbounsiar.kanop.api.repository.AcceptanceTestStats;
import org.tbounsiar.kanop.api.repository.CommentRepository;
import org.tbounsiar.kanop.api.repository.DocPageLinkRepository;
import org.tbounsiar.kanop.api.repository.StoryCount;
import org.tbounsiar.kanop.api.repository.TaskRepository;
import org.tbounsiar.kanop.api.repository.TaskStats;

@Component
@RequiredArgsConstructor
public class StoryAssembler {

    private final AcceptanceTestRepository acceptanceTestRepository;
    private final TaskRepository taskRepository;
    private final CommentRepository commentRepository;
    private final DocPageLinkRepository docPageLinkRepository;
    private final AttachmentCounts attachmentCounts;

    public StoryDto toDto(Story story) {
        return toDtos(List.of(story)).getFirst();
    }

    public List<StoryDto> toDtos(List<Story> stories) {
        if (stories.isEmpty()) {
            return List.of();
        }
        List<Long> ids = stories.stream().map(Story::getId).toList();
        Map<Long, AcceptanceTestStats> tests = acceptanceTestRepository.findStats(ids).stream()
                .collect(Collectors.toMap(AcceptanceTestStats::storyId, Function.identity()));
        Map<Long, TaskStats> tasks = taskRepository.findStats(ids).stream()
                .collect(Collectors.toMap(TaskStats::storyId, Function.identity()));
        Map<Long, Long> comments = counts(commentRepository.findStoryStats(ids));
        Map<Long, Long> docs = counts(docPageLinkRepository.findStoryCitationCounts(ids));
        Map<Long, Long> attachments = attachmentCounts.of(AttachmentTargetType.STORY, ids);
        return stories.stream()
                .map(story -> toDto(story, tests.get(story.getId()), tasks.get(story.getId()),
                        comments.getOrDefault(story.getId(), 0L), docs.getOrDefault(story.getId(), 0L),
                        attachments.getOrDefault(story.getId(), 0L)))
                .toList();
    }

    private static Map<Long, Long> counts(List<StoryCount> counts) {
        return counts.stream().collect(Collectors.toMap(StoryCount::storyId, StoryCount::count));
    }

    private StoryDto toDto(Story story, AcceptanceTestStats tests, TaskStats tasks, long commentCount,
            long docCount, long attachmentCount) {
        return new StoryDto(story.getId(), story.getUid(),
                References.story(story.getProject().getPkey(), story.getUid()), story.getName(),
                story.getDescription(), story.getNotes(),
                story.getType(), story.getState(), story.getRank(), story.getEffort(), story.getBusinessValue(),
                story.getOrigin(), story.getAffectVersion(),
                story.getCreator() == null ? null : UserSummaryDto.of(story.getCreator()),
                story.getFeature() == null ? null : story.getFeature().getId(),
                story.getSprint() == null ? null : story.getSprint().getId(),
                story.getDependsOn() == null ? null : story.getDependsOn().getId(),
                testState(tests), tests == null ? 0 : tests.count(),
                tests == null ? 0 : tests.failedCount(),
                tests == null ? 0 : tests.toCheckCount(),
                tasks == null ? 0 : tasks.count(),
                tasks == null ? 0 : tasks.doneCount(),
                commentCount,
                docCount,
                attachmentCount,
                tasks == null || tasks.remainingTime() == null ? BigDecimal.ZERO : tasks.remainingTime(),
                story.getSuggestedAt(), story.getAcceptedAt(), story.getEstimatedAt(), story.getPlannedAt(),
                story.getInProgressAt(), story.getDoneAt(), Tags.names(story.getTags()),
                story.getKanbanColumn() == null ? null : story.getKanbanColumn().getId(),
                story.getTemplate() == null ? null : story.getTemplate().getId(), story.getColor(),
                actorIds(story));
    }

    private static List<Long> actorIds(Story story) {
        return story.getActors().stream()
                .sorted(Comparator.comparing(Actor::getName, String.CASE_INSENSITIVE_ORDER))
                .map(Actor::getId)
                .toList();
    }

    private static StoryTestState testState(AcceptanceTestStats tests) {
        if (tests == null || tests.count() == 0) {
            return StoryTestState.NO_TEST;
        }
        if (tests.failedCount() > 0) {
            return StoryTestState.FAILED;
        }
        return tests.toCheckCount() > 0 ? StoryTestState.TO_CHECK : StoryTestState.SUCCESS;
    }
}
