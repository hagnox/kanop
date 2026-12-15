// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

/** A webhook that failed authentication. The reason is for the server log only, never for the caller. */
public class WebhookDeniedException extends RuntimeException {

    public WebhookDeniedException(String reason) {
        super(reason, null, false, false);
    }
}
