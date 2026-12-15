// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.LocalDate;
import java.util.List;

/**
 * NOT_ENOUGH_DATES: fewer than two projects have a release or sprint still to end. ALIGNED: every such project
 * shares the same dates, up to alignedUntil. MISALIGNED: misaligned lists the projects outside the largest group
 * of projects sharing their dates.
 */
public record PortfolioAlignmentDto(Status status, LocalDate alignedUntil, List<PortfolioProjectDto> misaligned) {

    public enum Status {
        NOT_ENOUGH_DATES,
        ALIGNED,
        MISALIGNED
    }
}
