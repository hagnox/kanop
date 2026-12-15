// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.tbounsiar.kanop.api.model.Tag;
import org.tbounsiar.kanop.api.model.Tags;

/** A tag of the catalogue; the colour is one of {@link Tag#PALETTE}, archived defaults to false. */
public record TagRequest(
        @NotBlank @Size(max = Tags.MAX_LENGTH) String name,
        @NotBlank String color,
        @Size(max = Tag.MAX_DESCRIPTION_LENGTH) String description,
        Boolean archived) {
}
