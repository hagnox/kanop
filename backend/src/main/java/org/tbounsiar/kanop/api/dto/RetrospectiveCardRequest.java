// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.tbounsiar.kanop.api.model.RetrospectiveCard;

public record RetrospectiveCardRequest(@NotBlank @Size(max = 32) String column,
                                       @NotBlank @Size(max = RetrospectiveCard.MAX_TEXT_LENGTH)
                                       @Pattern(regexp = PLAIN_TEXT, message = PLAIN_TEXT_MESSAGE) String text) {

    // Line breaks and tabs are kept; other control, format (bidi overrides) and line separator characters could
    // hide or reorder what the other members read. Joiners stay for emoji sequences.
    private static final String PLAIN_TEXT = "(?:[^\\p{Cc}\\p{Cf}\\p{Zl}\\p{Zp}]|[\\n\\r\\t\\u200C\\u200D])*";
    private static final String PLAIN_TEXT_MESSAGE = "must not contain control, format or line separator characters";
}
