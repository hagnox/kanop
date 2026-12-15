// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.tbounsiar.kanop.api.model.Actor;
import org.tbounsiar.kanop.api.model.StoryType;
import org.tbounsiar.kanop.api.model.Tags;

/**
 * color: null keeps the current colour (on creation, the template's), an empty string clears it.
 * actorIds: null keeps the current actors, a list replaces them.
 */
public record StoryRequest(
        @NotBlank @Size(max = 100) String name,
        @Size(max = 3000) String description,
        @Size(max = 5000) String notes,
        StoryType type,
        Long featureId,
        Long dependsOnId,
        @Min(0) Integer businessValue,
        @Size(max = 255) String origin,
        @Size(max = 100) String affectVersion,
        @Size(max = Tags.MAX_COUNT) List<@Size(max = Tags.MAX_LENGTH) String> tags,
        Long templateId,
        @Pattern(regexp = Colors.OPTIONAL) String color,
        @Size(max = Actor.MAX_PER_STORY) List<@NotNull @Positive Long> actorIds) {
}
