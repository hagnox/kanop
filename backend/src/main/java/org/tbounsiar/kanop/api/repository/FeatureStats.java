// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.math.BigDecimal;

public record FeatureStats(Long featureId, Long storyCount, Long doneCount, Long startedCount, BigDecimal totalEffort) {
}
