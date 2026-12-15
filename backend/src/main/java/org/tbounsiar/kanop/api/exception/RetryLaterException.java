// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.exception;

import java.time.Duration;
import lombok.Getter;
import org.springframework.http.HttpStatus;

// Answered with a Retry-After header. 503 TEMPORARILY_UNAVAILABLE: the server is saturated, the request is fine;
// background work that meets it treats it as transient. 429 RATE_LIMITED: this caller must wait.
@Getter
public class RetryLaterException extends ApiRuntimeException {

    private final Duration retryAfter;

    public RetryLaterException(String message, Duration retryAfter) {
        this(HttpStatus.SERVICE_UNAVAILABLE, Code.TEMPORARILY_UNAVAILABLE, message, retryAfter);
    }

    public static RetryLaterException rateLimited(String message, Duration retryAfter) {
        return new RetryLaterException(HttpStatus.TOO_MANY_REQUESTS, Code.RATE_LIMITED, message, retryAfter);
    }

    private RetryLaterException(HttpStatus status, Code code, String message, Duration retryAfter) {
        super(status, code, message);
        this.retryAfter = retryAfter;
    }
}
