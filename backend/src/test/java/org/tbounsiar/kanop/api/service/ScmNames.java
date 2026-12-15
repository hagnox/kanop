// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Test access to the package-private naming helpers of {@link ScmSettingsService}, for the live GitLab steps. */
@Component
@RequiredArgsConstructor
public class ScmNames {

    private final ScmSettingsService settings;

    public String branchName(Long projectId, int uid, String storyName) {
        return settings.branchName(projectId, uid, storyName);
    }

    public String storyReference(Long projectId, int uid) {
        return settings.storyReference(projectId, uid);
    }
}
