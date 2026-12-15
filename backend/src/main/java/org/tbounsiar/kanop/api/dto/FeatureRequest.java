// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.tbounsiar.kanop.api.model.FeatureType;
import org.tbounsiar.kanop.api.model.Tags;

public record FeatureRequest(
        @NotBlank @Size(max = 100) String name,
        @Size(max = 3000) String description,
        @Size(max = 5000) String notes,
        @Pattern(regexp = Colors.REQUIRED) String color,
        @Min(0) Integer businessValue,
        FeatureType type,
        Long releaseId,
        @Size(max = Tags.MAX_COUNT) List<@Size(max = Tags.MAX_LENGTH) String> tags) {
}
