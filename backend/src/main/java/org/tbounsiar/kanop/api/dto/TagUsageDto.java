// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/** How many items carry a tag, so a deletion can say what it removes. */
public record TagUsageDto(long stories, long tasks, long features) {
}
