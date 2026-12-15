// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.tbounsiar.kanop.api.dto.validation.MaxUtf8Bytes;
import org.tbounsiar.kanop.api.model.DocPage;

/** baseVersion: the version the client edited; a newer current version is a conflict. */
public record UpdateDocPageRequest(
        @NotBlank @Size(max = DocPage.MAX_TITLE_LENGTH) @MaxUtf8Bytes(4 * DocPage.MAX_TITLE_LENGTH) String title,
        @NotNull @MaxUtf8Bytes(DocPage.MAX_BODY_BYTES) String body,
        @NotNull @Min(1) Integer baseVersion) {
}
