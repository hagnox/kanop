// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;

public record DocPageVersionDto(int number, String title, String body, UserSummaryDto author, Instant createdAt) {
}
