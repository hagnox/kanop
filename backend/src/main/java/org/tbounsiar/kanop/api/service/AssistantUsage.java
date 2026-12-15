// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.temporal.TemporalAdjusters;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.AssistantSettingsDto;
import org.tbounsiar.kanop.api.model.AssistantSettings;
import org.tbounsiar.kanop.api.model.AssistantUsagePeriod;
import org.tbounsiar.kanop.api.repository.AssistantSettingsRepository;

/**
 * The instance usage counter of the assistant. Periods are calendar days, weeks (from Monday) and months in the
 * server zone; the counter starts again from 0 with each period. Package-private: only services of this package
 * count usage (the conversation service, for any user's conversation); the administrator reads it through
 * {@link AssistantSettingsService}.
 */
@Component
@RequiredArgsConstructor
class AssistantUsage {

    private final AssistantSettingsRepository repository;
    private final Clock clock;

    /** Adds amount (in the configured unit) to the current period; for the conversation service only. */
    @Transactional
    void add(long amount) {
        repository.findLocked().ifPresent(settings -> {
            roll(settings);
            settings.setUsageCount(settings.getUsageCount() + amount);
            repository.save(settings);
        });
    }

    /** Starts a new count when the stored one belongs to an earlier period. */
    void roll(AssistantSettings settings) {
        Instant start = periodStart(settings.getUsagePeriod());
        if (settings.getUsagePeriodStart() == null || settings.getUsagePeriodStart().isBefore(start)) {
            settings.setUsagePeriodStart(start);
            settings.setUsageCount(0);
        }
    }

    /** Starts the count again from 0, in the current period. */
    void reset(AssistantSettings settings) {
        settings.setUsagePeriodStart(periodStart(settings.getUsagePeriod()));
        settings.setUsageCount(0);
    }

    AssistantSettingsDto.Usage view(AssistantSettings settings) {
        Instant start = periodStart(settings.getUsagePeriod());
        boolean current = settings.getUsagePeriodStart() != null && !settings.getUsagePeriodStart().isBefore(start);
        return new AssistantSettingsDto.Usage(current ? settings.getUsageCount() : 0, start,
                next(settings.getUsagePeriod(), start));
    }

    private Instant periodStart(AssistantUsagePeriod period) {
        LocalDate today = LocalDate.now(clock);
        LocalDate first = switch (period) {
            case DAY -> today;
            case WEEK -> today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            case MONTH -> today.withDayOfMonth(1);
        };
        return first.atStartOfDay(clock.getZone()).toInstant();
    }

    private Instant next(AssistantUsagePeriod period, Instant start) {
        ZonedDateTime from = start.atZone(clock.getZone());
        ZonedDateTime next = switch (period) {
            case DAY -> from.plusDays(1);
            case WEEK -> from.plusWeeks(1);
            case MONTH -> from.plusMonths(1);
        };
        return next.toInstant();
    }
}
