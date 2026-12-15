// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.tbounsiar.kanop.api.model.SavedFilter;
import org.tbounsiar.kanop.api.model.StoryType;
import org.tbounsiar.kanop.api.model.Tags;

/** The complete filter: an update replaces every criterion. shared: null means private. */
public record SavedFilterRequest(
        @NotBlank @Size(max = SavedFilter.MAX_NAME_LENGTH) String name,
        Boolean shared,
        @Size(max = SavedFilter.MAX_SEARCH_LENGTH) String search,
        @Positive Long featureId,
        StoryType storyType,
        @Size(max = Tags.MAX_LENGTH) String tag,
        @Size(max = SavedFilter.MAX_CREATORS) List<@NotNull @Positive Long> creatorIds,
        @Positive Long actorId) {
}
