// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/** valid: the key has the format of a key; available: valid and no other portfolio uses it. */
public record PortfolioKeyAvailabilityDto(String key, boolean valid, boolean available) {
}
