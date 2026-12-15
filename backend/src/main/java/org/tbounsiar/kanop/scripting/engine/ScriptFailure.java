// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.engine;

import java.time.Duration;
import org.tbounsiar.kanop.api.exception.RetryLaterException;

// A script run that did not complete. The message is safe to persist: no secret, no payload.
public class ScriptFailure extends RuntimeException {

    public enum Reason {
        TIMEOUT, STATEMENT_LIMIT, SANDBOX_DENIED, SCRIPT_ERROR, HOST_ERROR, INVALID_OUTPUT, RUN_AS_UNAVAILABLE, BUSY,
        PROJECT_NOT_VISIBLE, HOOK_INVALID
    }

    private static final Duration BUSY_RETRY_AFTER = Duration.ofSeconds(5);

    private final Reason reason;

    public ScriptFailure(Reason reason, String message) {
        super(message);
        this.reason = reason;
    }

    public Reason reason() {
        return reason;
    }

    // The answer to a caller waiting on a BUSY run (endpoint, validation hook): the node is saturated,
    // the request is fine.
    public static RetryLaterException busyAnswer() {
        return new RetryLaterException("Too many scripts are running, try again in a moment", BUSY_RETRY_AFTER);
    }
}
