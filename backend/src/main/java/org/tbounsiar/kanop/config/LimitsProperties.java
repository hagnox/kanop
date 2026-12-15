// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.Duration;
import org.hibernate.validator.constraints.time.DurationMin;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.util.unit.DataSize;
import org.springframework.validation.annotation.Validated;

/**
 * Storage and time limits that keep one member from filling the database or holding the server:
 * docPages: pages a project or a documentation space may hold (KANOP_LIMIT_DOC_PAGES), past it a new page is refused;
 * docVersions: versions kept per page (KANOP_LIMIT_DOC_VERSIONS), the oldest are deleted when a save goes past it;
 * attachmentsPerUser: bytes of files a user may have added, every project and space together
 * (KANOP_LIMIT_ATTACHMENTS_PER_USER), on top of the quota of each project;
 * searchTimeout: longest time the global search may run (KANOP_LIMIT_SEARCH_TIMEOUT), rounded up to the second.
 */
@Validated
@ConfigurationProperties("kanop.limits")
public record LimitsProperties(
        @DefaultValue("2000") @Min(1) int docPages,
        @DefaultValue("100") @Min(1) int docVersions,
        @DefaultValue("1GB") @NotNull DataSize attachmentsPerUser,
        @DefaultValue("5s") @NotNull @DurationMin(seconds = 1) Duration searchTimeout) {

    public int searchTimeoutSeconds() {
        long millis = searchTimeout.toMillis();
        return (int) Math.min(Integer.MAX_VALUE, (millis + 999) / 1000);
    }
}
