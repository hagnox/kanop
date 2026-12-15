// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.engine;

import jakarta.validation.ConstraintViolationException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;

// Turns an exception raised by a Kanop call made from a script into the API error code, never a
// stack trace or internal detail.
public final class HostErrors {

    private HostErrors() {
    }

    public static String describe(Throwable error) {
        return switch (error) {
            case ApiRuntimeException api -> api.getMessage() == null || api.getMessage().equals(api.getCode().name())
                    ? api.getCode().name() : api.getCode().name() + ": " + api.getMessage();
            case AccessDeniedException denied -> "FORBIDDEN";
            case AuthenticationException unauthenticated -> "UNAUTHENTICATED";
            case ConstraintViolationException invalid -> "VALIDATION_ERROR";
            case IllegalArgumentException invalid -> "INVALID_ARGUMENT";
            default -> "INTERNAL_ERROR";
        };
    }
}
