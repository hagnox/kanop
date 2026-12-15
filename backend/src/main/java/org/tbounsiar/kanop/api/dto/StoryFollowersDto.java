// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;

public record StoryFollowersDto(int count, boolean following, List<UserSummaryDto> followers) {
}
