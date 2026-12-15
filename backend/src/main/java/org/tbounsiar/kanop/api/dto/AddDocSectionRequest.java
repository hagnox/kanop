// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.tbounsiar.kanop.api.dto.validation.MaxUtf8Bytes;
import org.tbounsiar.kanop.api.model.DocPage;

/**
 * Inserts a section into a page body. {@code after} is the exact text of the section it follows, as read at
 * {@code baseVersion}; empty or absent appends the section at the end of the body.
 */
public record AddDocSectionRequest(
        @NotNull @Min(1) Integer baseVersion,
        @MaxUtf8Bytes(DocPage.MAX_BODY_BYTES) String after,
        @NotBlank @Size(max = DocPage.MAX_TITLE_LENGTH) @Pattern(regexp = "[^\\r\\n]*", message = "must be one line")
        String heading,
        @NotNull @Min(1) @Max(6) Integer level,
        @MaxUtf8Bytes(DocPage.MAX_BODY_BYTES) String text) {
}
