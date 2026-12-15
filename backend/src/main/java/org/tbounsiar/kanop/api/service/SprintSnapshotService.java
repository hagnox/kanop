// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.SprintSnapshot;
import org.tbounsiar.kanop.api.model.TimeboxState;
import org.tbounsiar.kanop.api.repository.SprintSnapshotRepository;
import org.tbounsiar.kanop.api.repository.SprintStoryTotals;
import org.tbounsiar.kanop.api.repository.SprintTaskTotals;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;

@Component
@RequiredArgsConstructor
public class SprintSnapshotService {

    private final SprintSnapshotRepository snapshotRepository;
    private final TaskRepository taskRepository;
    private final StoryRepository storyRepository;
    private final ProjectPreferencesService preferences;

    // Package-private: only called by the planning services, inside their authorized transactions.
    void record(Sprint sprint) {
        if (sprint == null || sprint.getState() != TimeboxState.IN_PROGRESS) {
            return;
        }
        SprintTaskTotals tasks = taskRepository.findSprintTotals(sprint.getId());
        SprintStoryTotals stories = storyRepository.findSprintTotals(sprint.getId());
        BigDecimal remaining = orZero(tasks.remaining());
        BigDecimal baseline = sprint.getInitialRemainingTime();
        if ((baseline == null || baseline.signum() == 0) && remaining.signum() > 0) {
            sprint.setInitialRemainingTime(remaining);
        }
        LocalDate today = preferences.today(sprint.getRelease().getProject().getId());
        SprintSnapshot snapshot = snapshotRepository.findBySprintIdAndSnapshotDate(sprint.getId(), today)
                .orElseGet(() -> {
                    SprintSnapshot created = new SprintSnapshot();
                    created.setSprint(sprint);
                    created.setSnapshotDate(today);
                    return created;
                });
        snapshot.setRemainingHours(remaining);
        snapshot.setSpentHours(orZero(tasks.spent()));
        snapshot.setTaskCount(tasks.count().intValue());
        snapshot.setDoneTaskCount(tasks.doneCount().intValue());
        snapshot.setStoryCount(stories.count().intValue());
        snapshot.setDoneStoryCount(stories.doneCount().intValue());
        snapshot.setTotalPoints(orZero(stories.points()));
        snapshot.setDonePoints(orZero(stories.donePoints()));
        snapshot.setReleaseScopePoints(releaseScope(sprint.getRelease().getId()));
        snapshotRepository.save(snapshot);
    }

    BigDecimal releaseScope(Long releaseId) {
        return storyRepository.sumEffortByRelease(releaseId).orElse(BigDecimal.ZERO)
                .add(storyRepository.sumBacklogEffortByFeatureRelease(releaseId).orElse(BigDecimal.ZERO));
    }

    static BigDecimal orZero(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }
}
