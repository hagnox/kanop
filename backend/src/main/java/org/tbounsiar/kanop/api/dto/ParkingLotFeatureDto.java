// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.math.BigDecimal;

public record ParkingLotFeatureDto(Long featureId, int uid, String name, String color, long stories,
                                   long doneStories, BigDecimal percent) {
}
