// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import java.util.Base64;
import java.util.function.Supplier;
import org.springframework.http.HttpStatus;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;

/** Files sent to a tool as base64. */
final class Base64Files {

    private Base64Files() {
    }

    // Line breaks and spaces are tolerated (wrapped base64); the length is checked before anything is copied or
    // decoded, with room for the line breaks. The too-large error is the one the REST upload of the same file
    // gives, so both routes answer with the same code.
    static byte[] decode(String content, int maxBytes, Supplier<ApiRuntimeException> tooLarge) {
        int maxLength = (maxBytes + 2) / 3 * 4;
        if (content != null && content.length() > 2 * maxLength) {
            throw tooLarge.get();
        }
        String compact = content == null ? "" : content.replaceAll("\\s+", "");
        if (compact.length() > maxLength) {
            throw tooLarge.get();
        }
        try {
            return Base64.getDecoder().decode(compact);
        } catch (IllegalArgumentException exception) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "The content must be base64");
        }
    }
}
