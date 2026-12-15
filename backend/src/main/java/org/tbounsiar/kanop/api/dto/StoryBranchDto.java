// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/** Outcome of the story branch in one repository; code is the Kanop error code of a FAILED creation. */
public record StoryBranchDto(Long repositoryId, String repositoryPath, String branch, String url, Status status,
                             String code) {

    public enum Status {
        CREATED, EXISTS, FAILED
    }
}
