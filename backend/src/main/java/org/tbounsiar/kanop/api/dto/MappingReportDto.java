// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;
import java.util.Map;
import java.util.Set;
import org.tbounsiar.kanop.api.dto.ReconciliationReport.Action;
import org.tbounsiar.kanop.api.dto.ReconciliationReport.Counts;
import org.tbounsiar.kanop.api.dto.ReconciliationReport.Guard;
import org.tbounsiar.kanop.api.model.ProjectRole;

// A ReconciliationReport for the admin page, with the users resolved. user is null for an entry the
// mapping returned for an unknown user.
public record MappingReportDto(String mapping, boolean applied, Counts counts, Guard guard, List<Entry> entries) {

    public record Entry(Action action, String projectKey, UserSummaryDto user, Set<ProjectRole> roles,
                        Set<ProjectRole> previousRoles, String reason) {
    }

    public static MappingReportDto of(ReconciliationReport report, Map<Long, UserSummaryDto> users) {
        List<Entry> entries = report.changes().stream()
                .map(change -> new Entry(change.action(), change.projectKey(),
                        change.userId() == null ? null : users.get(change.userId()), change.to(), change.from(),
                        change.reason()))
                .toList();
        return new MappingReportDto(report.mapping(), report.applied(), report.counts(), report.guard(), entries);
    }
}
