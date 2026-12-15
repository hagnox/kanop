// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;

public record DocPageVersionSummaryDto(int number, String title, UserSummaryDto author, Instant createdAt) {
}
