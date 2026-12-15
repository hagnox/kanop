// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import org.springframework.http.HttpStatus;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.auth.CurrentUser;

// What decides who can reach the account (tokens, e-mail, linked identities) is changed from a signed-in
// browser session only: a bearer token (personal access token or OAuth) may have leaked from the client holding it.
final class BrowserSession {

    private BrowserSession() {
    }

    static void require(String refusal) {
        if (CurrentUser.viaToken()) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN, refusal);
        }
    }

    static Long userId(String refusal) {
        require(refusal);
        return CurrentUser.id();
    }
}
