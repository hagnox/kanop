// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import org.tbounsiar.kanop.api.dto.validation.MaxUtf8Bytes;
import org.tbounsiar.kanop.api.model.DocPage;

/**
 * Replaces the part of a page body the client edited. {@code original} is that part as read at {@code baseVersion}
 * (a section or a fenced block); it must occur exactly once in the current body.
 */
public record ReplaceDocFragmentRequest(
        @NotNull @Min(1) Integer baseVersion,
        @NotEmpty @MaxUtf8Bytes(DocPage.MAX_BODY_BYTES) String original,
        @NotNull @MaxUtf8Bytes(DocPage.MAX_BODY_BYTES) String replacement) {
}
