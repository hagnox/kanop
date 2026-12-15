// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;

/** prefix null means the project key, which effectivePrefix then shows. */
public record ScmSettingsDto(String prefix, String effectivePrefix, String storyPattern, String taskPattern,
                             List<String> closingKeywords, String branchTemplate, boolean commentOnReviews,
                             String releaseTagPattern) {
}
