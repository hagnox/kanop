// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;

/** Completion of each feature: share of its stories done. {@code releaseId} is null at project level. */
public record ParkingLotDto(Long releaseId, List<ParkingLotFeatureDto> features) {
}
