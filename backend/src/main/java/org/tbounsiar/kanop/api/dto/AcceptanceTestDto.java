// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.AcceptanceTest;
import org.tbounsiar.kanop.api.model.AcceptanceTestState;

public record AcceptanceTestDto(
        Long id,
        int uid,
        Long storyId,
        String name,
        String description,
        AcceptanceTestState state,
        int rank,
        UserSummaryDto creator) {

    public static AcceptanceTestDto of(AcceptanceTest test) {
        return new AcceptanceTestDto(test.getId(), test.getUid(), test.getStory().getId(), test.getName(),
                test.getDescription(), test.getState(), test.getRank(), UserSummaryDto.of(test.getCreator()));
    }
}
