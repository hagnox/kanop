// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Clock;
import java.time.Instant;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.SprintFlow;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.repository.SprintFlowRepository;
import org.tbounsiar.kanop.api.repository.StateCount;
import org.tbounsiar.kanop.api.repository.StoryRepository;

/** Keeps the story counts per state taken when a sprint starts and closes, for the cumulative flow. */
@Component
@RequiredArgsConstructor
public class SprintFlowService {

    private final SprintFlowRepository flowRepository;
    private final StoryRepository storyRepository;
    private final Clock clock;

    // Package-private: only called by SprintService, inside its authorized transactions, after the stories moved.
    void record(Sprint sprint, SprintFlow.Kind kind) {
        SprintFlow flow = flowRepository.findBySprintIdAndKind(sprint.getId(), kind).orElseGet(() -> {
            SprintFlow created = new SprintFlow();
            created.setSprint(sprint);
            created.setKind(kind);
            return created;
        });
        Map<StoryState, Long> counts = counts(sprint.getRelease().getProject().getId());
        flow.setTakenAt(Instant.now(clock));
        flow.setSuggested(counts.get(StoryState.SUGGESTED).intValue());
        flow.setAccepted(counts.get(StoryState.ACCEPTED).intValue());
        flow.setEstimated(counts.get(StoryState.ESTIMATED).intValue());
        flow.setPlanned(counts.get(StoryState.PLANNED).intValue());
        flow.setInProgress(counts.get(StoryState.IN_PROGRESS).intValue());
        flow.setDone(counts.get(StoryState.DONE).intValue());
        flowRepository.save(flow);
    }

    void removeClose(Sprint sprint) {
        flowRepository.findBySprintIdAndKind(sprint.getId(), SprintFlow.Kind.CLOSE).ifPresent(flowRepository::delete);
    }

    /** The project's flow rows, by sprint id and kind. */
    Map<Long, Map<SprintFlow.Kind, SprintFlow>> bySprint(Long projectId) {
        Map<Long, Map<SprintFlow.Kind, SprintFlow>> flows = new HashMap<>();
        for (SprintFlow flow : flowRepository.findByProject(projectId)) {
            flows.computeIfAbsent(flow.getSprint().getId(), id -> new EnumMap<>(SprintFlow.Kind.class))
                    .put(flow.getKind(), flow);
        }
        return flows;
    }

    /** The project's stories per state now, every state present. */
    Map<StoryState, Long> counts(Long projectId) {
        Map<StoryState, Long> counts = new EnumMap<>(StoryState.class);
        for (StoryState state : StoryState.values()) {
            counts.put(state, 0L);
        }
        for (StateCount count : storyRepository.countByState(projectId)) {
            counts.put(count.state(), count.count());
        }
        return counts;
    }
}
