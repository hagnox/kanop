// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.tbounsiar.kanop.api.dto.validation.MaxUtf8Bytes;
import org.tbounsiar.kanop.api.model.DocPage;

/** parentId null: a root page. rank null: after the last sibling. body null: an empty page. */
public record CreateDocPageRequest(
        @NotBlank @Size(max = DocPage.MAX_TITLE_LENGTH) @MaxUtf8Bytes(4 * DocPage.MAX_TITLE_LENGTH) String title,
        Long parentId,
        @Min(1) Integer rank,
        @MaxUtf8Bytes(DocPage.MAX_BODY_BYTES) String body) {
}
