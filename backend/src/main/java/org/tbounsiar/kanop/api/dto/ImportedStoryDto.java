// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.Story;

/** The story an issue was imported as. */
public record ImportedStoryDto(Long id, int uid, String name) {

    public static ImportedStoryDto of(Story story) {
        return new ImportedStoryDto(story.getId(), story.getUid(), story.getName());
    }
}
