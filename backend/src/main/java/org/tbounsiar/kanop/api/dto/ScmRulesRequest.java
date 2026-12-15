// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/** Partial update of the automatic transition rules: a null rule keeps its current value. */
public record ScmRulesRequest(Boolean startStoryOnBranch, Boolean closeTasksOnMerge, Boolean closeTaskOnClosingCommit,
                              Boolean closeStoryOnMerge) {

    public boolean turnsAnyOn() {
        return Boolean.TRUE.equals(startStoryOnBranch) || Boolean.TRUE.equals(closeTasksOnMerge)
                || Boolean.TRUE.equals(closeTaskOnClosingCommit) || Boolean.TRUE.equals(closeStoryOnMerge);
    }
}
