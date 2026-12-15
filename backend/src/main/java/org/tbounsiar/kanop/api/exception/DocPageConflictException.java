// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

/** A save based on a version older than the current one. */
@Getter
public class DocPageConflictException extends ApiRuntimeException {

    private final int currentVersion;

    public DocPageConflictException(int baseVersion, int currentVersion) {
        super(HttpStatus.CONFLICT, Code.DOC_PAGE_CONFLICT, "The page was saved again since version " + baseVersion
                + ": the current version is " + currentVersion);
        this.currentVersion = currentVersion;
    }
}
