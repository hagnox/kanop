// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common;

import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.io.InputStream;
import org.springframework.http.HttpStatus;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;

public final class RequestBodies {

    private RequestBodies() {
    }

    /** Reads at most max bytes of the raw body: 413 PAYLOAD_TOO_LARGE beyond, 400 when unreadable. */
    public static byte[] read(HttpServletRequest request, int max) {
        if (request.getContentLengthLong() > max) {
            throw tooLarge();
        }
        try (InputStream input = request.getInputStream()) {
            byte[] body = input.readNBytes(max + 1);
            if (body.length > max) {
                throw tooLarge();
            }
            return body;
        } catch (IOException exception) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_REQUEST, "Unreadable request body");
        }
    }

    private static ApiRuntimeException tooLarge() {
        return new ApiRuntimeException(HttpStatus.PAYLOAD_TOO_LARGE, Code.PAYLOAD_TOO_LARGE, "Request body too large");
    }
}
