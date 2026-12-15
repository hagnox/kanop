// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import org.springframework.http.HttpStatus;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;

/** Size limit of a work item attachment, shared by the REST upload, the MCP tool and the multipart error handler. */
public final class ItemAttachmentLimits {

    public static final int MAX_BYTES = DocAttachmentSanitizer.MAX_BYTES;

    private ItemAttachmentLimits() {
    }

    public static ApiRuntimeException tooLarge() {
        return new ApiRuntimeException(HttpStatus.PAYLOAD_TOO_LARGE, Code.ATTACHMENT_TOO_LARGE,
                "The file must not exceed " + MAX_BYTES / (1024 * 1024) + " MB");
    }
}
