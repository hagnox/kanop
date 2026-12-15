// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.tbounsiar.kanop.api.model.StoryState.DONE;
import static org.tbounsiar.kanop.api.model.StoryState.IN_PROGRESS;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.KanbanMetricsDto;
import org.tbounsiar.kanop.api.dto.KanbanMetricsStoryDto;
import org.tbounsiar.kanop.api.dto.KanbanMetricsWeekDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.repository.ActivityRepository;
import org.tbounsiar.kanop.api.repository.StoryStateChange;

/**
 * Kanban metrics from the story state history: throughput (stories finished per week) and cycle time
 * (first time in progress to done, in days). A story counts when it is done now and its last change
 * to done falls in the range; weeks start on Monday in the project's time zone.
 */
@Service
@RequiredArgsConstructor
public class KanbanMetricsService {

    private static final int DEFAULT_WEEKS = 12;
    // A year, leap years included, between the first and the last day.
    private static final int MAX_DAYS = 366;

    private static final BigDecimal SECONDS_PER_DAY = BigDecimal.valueOf(Duration.ofDays(1).toSeconds());

    private final ProjectTypeGuard projectType;
    private final ActivityRepository activityRepository;
    private final ProjectPreferencesService preferences;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public KanbanMetricsDto metrics(Long projectId, LocalDate from, LocalDate to) {
        projectType.requireKanban(projectId);
        LocalDate end = to != null ? to : preferences.today(projectId);
        LocalDate start = from != null ? from : weekOf(end).minusWeeks(DEFAULT_WEEKS - 1);
        if (start.isAfter(end)) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_DATES, "from must not be after to");
        }
        if (ChronoUnit.DAYS.between(start, end) > MAX_DAYS) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_DATES,
                    "The range must not span more than a year");
        }
        ZoneId zone = preferences.zone(projectId);
        Instant startAt = start.atStartOfDay(zone).toInstant();
        Instant endAt = end.plusDays(1).atStartOfDay(zone).toInstant();
        List<KanbanMetricsStoryDto> stories = finished(activityRepository.findStateChanges(projectId, DONE,
                List.of(IN_PROGRESS.name(), DONE.name()), DONE.name(), startAt, endAt)).stream()
                // A story done in the range and done again after it belongs to the later week.
                .filter(story -> !story.doneAt().isBefore(startAt) && story.doneAt().isBefore(endAt))
                .sorted(Comparator.comparing(KanbanMetricsStoryDto::doneAt)
                        .thenComparing(KanbanMetricsStoryDto::storyId))
                .toList();
        List<KanbanMetricsWeekDto> weeks = new ArrayList<>();
        for (LocalDate week = weekOf(start); !week.isAfter(end); week = week.plusWeeks(1)) {
            LocalDate weekStart = week;
            List<KanbanMetricsStoryDto> done = stories.stream()
                    .filter(story -> weekOf(LocalDate.ofInstant(story.doneAt(), zone)).equals(weekStart))
                    .toList();
            List<BigDecimal> cycleTimes = cycleTimes(done);
            weeks.add(new KanbanMetricsWeekDto(weekStart, done.size(), percentile(cycleTimes, 50),
                    percentile(cycleTimes, 85)));
        }
        List<BigDecimal> cycleTimes = cycleTimes(stories);
        return new KanbanMetricsDto(start, end, stories.size(), percentile(cycleTimes, 50),
                percentile(cycleTimes, 85), weeks, stories);
    }

    /** One entry per story: its last change to done and the first change to in progress before it. */
    private static List<KanbanMetricsStoryDto> finished(List<StoryStateChange> changes) {
        Map<Long, List<StoryStateChange>> byStory = new LinkedHashMap<>();
        for (StoryStateChange change : changes) {
            byStory.computeIfAbsent(change.storyId(), id -> new ArrayList<>()).add(change);
        }
        List<KanbanMetricsStoryDto> result = new ArrayList<>();
        for (List<StoryStateChange> history : byStory.values()) {
            int lastDone = -1;
            for (int index = 0; index < history.size(); index++) {
                if (DONE.name().equals(history.get(index).state())) {
                    lastDone = index;
                }
            }
            if (lastDone < 0) {
                continue;
            }
            StoryStateChange done = history.get(lastDone);
            Instant started = history.subList(0, lastDone).stream()
                    .filter(change -> IN_PROGRESS.name().equals(change.state()))
                    .map(StoryStateChange::at)
                    .findFirst().orElse(null);
            result.add(new KanbanMetricsStoryDto(done.storyId(), done.uid(), done.name(), started, done.at(),
                    started == null ? null : days(started, done.at())));
        }
        return result;
    }

    private static List<BigDecimal> cycleTimes(List<KanbanMetricsStoryDto> stories) {
        return stories.stream().map(KanbanMetricsStoryDto::cycleTime).filter(Objects::nonNull).sorted().toList();
    }

    /** Nearest-rank percentile: a value that really occurred, with {@code percent} % of the values at or below it. */
    private static BigDecimal percentile(List<BigDecimal> sorted, int percent) {
        if (sorted.isEmpty()) {
            return null;
        }
        int rank = Math.max(1, (percent * sorted.size() + 99) / 100);
        return sorted.get(rank - 1);
    }

    private static BigDecimal days(Instant from, Instant to) {
        return BigDecimal.valueOf(Duration.between(from, to).toSeconds())
                .divide(SECONDS_PER_DAY, 1, RoundingMode.HALF_UP);
    }

    private static LocalDate weekOf(LocalDate date) {
        return date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }
}
