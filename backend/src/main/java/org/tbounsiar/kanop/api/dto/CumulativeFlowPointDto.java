// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;

/**
 * One point of the cumulative flow: the project's stories per state when the release started (START), when a
 * sprint closed (CLOSE) or now, for the sprint in progress (LIVE).
 */
public record CumulativeFlowPointDto(Kind kind, Long sprintId, int sprintNumber, Long releaseId, String releaseName,
                                     Instant takenAt, long suggested, long accepted, long estimated, long planned,
                                     long inProgress, long done) {

    public enum Kind { START, CLOSE, LIVE }
}
