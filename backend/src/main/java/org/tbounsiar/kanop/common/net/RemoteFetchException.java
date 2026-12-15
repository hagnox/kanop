// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common.net;

import lombok.Getter;

// Carries a reason only: messages must not repeat the URL, which may hold a token.
@Getter
public class RemoteFetchException extends Exception {

    // STATUS: a 4xx or another unexpected answer; SERVER_ERROR: a 5xx.
    public enum Reason {
        INVALID_URL, UNRESOLVED, NOT_PUBLIC, TIMEOUT, IO, STATUS, SERVER_ERROR, TOO_LARGE, TOO_MANY_REDIRECTS;

        // Worth trying again later: the same URL may work once the host or the network recovers.
        public boolean isTransient() {
            return this == UNRESOLVED || this == TIMEOUT || this == IO || this == SERVER_ERROR;
        }
    }

    private final Reason reason;

    public RemoteFetchException(Reason reason) {
        super(reason.name());
        this.reason = reason;
    }

    public Reason reason() {
        return reason;
    }
}
