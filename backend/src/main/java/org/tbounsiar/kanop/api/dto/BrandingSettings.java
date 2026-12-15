// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

// The texts of branding.json, validated one property at a time; null = not set (the Kanop default). The product
// name ends up in mail subjects and sender names: no control character. The login message is plain text on
// several lines. Neither may hold format characters (bidi overrides, zero-width spaces) or Unicode line and
// paragraph separators, which could reorder or hide what is shown, and each needs one visible character. The
// zero-width non-joiner and joiner are the exception: they change no direction, and Persian words and emoji
// sequences need them.
public record BrandingSettings(
        @NotBlank @Size(max = 40) @Pattern(regexp = "\\P{Cc}*", message = "must not contain control characters")
        @Pattern(regexp = NO_FORMAT, message = NO_FORMAT_MESSAGE) @Pattern(regexp = VISIBLE, message = VISIBLE_MESSAGE)
        String productName,
        @Pattern(regexp = "#[0-9A-Fa-f]{6}", message = "must be a colour written #rrggbb") String brandColor,
        @Size(max = 500) @Pattern(regexp = "[\\P{Cc}\\t\\r\\n]*", message = "must be plain text")
        @Pattern(regexp = NO_FORMAT, message = NO_FORMAT_MESSAGE) @Pattern(regexp = VISIBLE, message = VISIBLE_MESSAGE)
        String loginMessage) {

    private static final String NO_FORMAT = "(?:[^\\p{Cf}\\p{Zl}\\p{Zp}]|[\\u200C\\u200D])*";
    private static final String NO_FORMAT_MESSAGE =
            "must not contain format, line separator or paragraph separator characters";
    // A character that is neither a separator (spaces included) nor a control, format, private-use or
    // unassigned one.
    private static final String VISIBLE = "(?s).*[^\\p{Z}\\p{C}].*";
    private static final String VISIBLE_MESSAGE = "must contain a visible character";

    public static final String DEFAULT_PRODUCT_NAME = "Kanop";
    public static final BrandingSettings DEFAULTS = new BrandingSettings(null, null, null);

    public String productNameOrDefault() {
        return productName == null ? DEFAULT_PRODUCT_NAME : productName;
    }
}
