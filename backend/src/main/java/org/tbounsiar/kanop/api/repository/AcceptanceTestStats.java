// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

public record AcceptanceTestStats(Long storyId, Long count, Long failedCount, Long toCheckCount) {
}
