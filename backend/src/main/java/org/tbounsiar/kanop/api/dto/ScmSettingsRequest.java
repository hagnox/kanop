// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * Patterns are literal text with the placeholders {prefix} (at most once) and {uid} (exactly once),
 * e.g. "{prefix}-{uid}" or "{prefix}-T{uid}". prefix null or blank = the project key.
 * branchTemplate uses {ref}, {uid} and {slug} (e.g. "feature/{ref}-{slug}"); releaseTagPattern has
 * {version} once (e.g. "v{version}"); branchTemplate, commentOnReviews and releaseTagPattern null keep the
 * current value.
 */
public record ScmSettingsRequest(
        @Size(max = 20) @Pattern(regexp = "^\\s*$|^[A-Za-z0-9][A-Za-z0-9_.-]*$",
                message = "must be letters, digits, '_', '.' or '-'") String prefix,
        @NotBlank @Size(max = 50) @Pattern(regexp = PATTERN, message = PATTERN_MESSAGE) String storyPattern,
        @NotBlank @Size(max = 50) @Pattern(regexp = PATTERN, message = PATTERN_MESSAGE) String taskPattern,
        @NotNull @Size(max = 30) List<@NotBlank @Size(max = 30)
        @Pattern(regexp = "^[\\p{L}\\p{M}' -]+$", message = "must be letters") String> closingKeywords,
        @Size(min = 1, max = 100) @Pattern(regexp = BRANCH_TEMPLATE, message = BRANCH_TEMPLATE_MESSAGE)
        String branchTemplate,
        Boolean commentOnReviews,
        @Size(min = 1, max = 100) @Pattern(regexp = RELEASE_TAG_PATTERN, message = RELEASE_TAG_PATTERN_MESSAGE)
        String releaseTagPattern) {

    static final String PATTERN = "^(?:[A-Za-z0-9_#/.:-]|\\{prefix}|\\{uid})+$";
    static final String PATTERN_MESSAGE = "must be text with the placeholders {prefix} and {uid}";
    static final String BRANCH_TEMPLATE = "^(?:[A-Za-z0-9._/-]|\\{ref}|\\{uid}|\\{slug})+$";
    static final String RELEASE_TAG_PATTERN = "^[A-Za-z0-9._/-]*\\{version}[A-Za-z0-9._/-]*$";
    static final String RELEASE_TAG_PATTERN_MESSAGE = "must be letters, digits, '.', '_', '/', '-' and {version} once";
    static final String BRANCH_TEMPLATE_MESSAGE = "must be letters, digits, '.', '_', '/', '-' and the placeholders {ref}, {uid}, {slug}";
}
