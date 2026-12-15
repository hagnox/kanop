// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/**
 * Automatic transitions a project opted in to: a created branch starts its story, a merged review closes
 * its tasks or completes its story, a closing keyword in a commit of the default branch closes the task.
 */
public record ScmRulesDto(boolean startStoryOnBranch, boolean closeTasksOnMerge, boolean closeTaskOnClosingCommit,
                          boolean closeStoryOnMerge) {
}
