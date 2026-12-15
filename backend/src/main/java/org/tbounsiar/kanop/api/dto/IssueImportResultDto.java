// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/**
 * IMPORTED: a sandbox story was created; SKIPPED: the issue was already imported (story is that one);
 * FAILED: nothing created, code says why (SCM_FORGE_ISSUE_NOT_FOUND, SCM_FORGE_ACCESS_DENIED,
 * SCM_FORGE_UNAVAILABLE, STORY_NAME_TAKEN).
 */
public record IssueImportResultDto(long number, Status status, ImportedStoryDto story, String code) {

    public enum Status {
        IMPORTED, SKIPPED, FAILED
    }
}
