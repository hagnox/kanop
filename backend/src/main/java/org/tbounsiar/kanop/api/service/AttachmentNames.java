// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import org.springframework.http.HttpStatus;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.DocAttachment;
import org.tbounsiar.kanop.api.model.DocAttachmentKind;

// The name shown for an attachment, from the uploaded file name: only its last path segment, without control or
// invisible format characters (bidirectional overrides could disguise it). It is only shown, never used to pick a
// type or a file.
final class AttachmentNames {

    private AttachmentNames() {
    }

    static String clean(String name, DocAttachmentKind kind) {
        return clean(name, kind == DocAttachmentKind.DRAWIO ? "diagram.drawio.svg" : "image");
    }

    static String clean(String name, String fallback) {
        String base = name == null ? "" : name.substring(Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\')) + 1);
        StringBuilder kept = new StringBuilder(base.length());
        base.codePoints().filter(AttachmentNames::shown).forEach(kept::appendCodePoint);
        String cleaned = kept.toString().strip();
        if (cleaned.isEmpty()) {
            return fallback;
        }
        if (cleaned.codePointCount(0, cleaned.length()) > DocAttachment.MAX_NAME_LENGTH) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "The name must not exceed " + DocAttachment.MAX_NAME_LENGTH + " characters");
        }
        return cleaned;
    }

    private static boolean shown(int codePoint) {
        return switch (Character.getType(codePoint)) {
            case Character.CONTROL, Character.FORMAT, Character.SURROGATE, Character.PRIVATE_USE, Character.UNASSIGNED,
                 Character.LINE_SEPARATOR, Character.PARAGRAPH_SEPARATOR -> false;
            default -> true;
        };
    }
}
