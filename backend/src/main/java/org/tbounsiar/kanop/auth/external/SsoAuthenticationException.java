// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.external;

import lombok.Getter;
import org.springframework.security.core.AuthenticationException;

@Getter
public class SsoAuthenticationException extends AuthenticationException {

    public enum Reason {
        NOT_LINKED("sso_not_linked"),
        ACCOUNT_DISABLED("account_disabled"),
        ALREADY_LINKED("identity_already_linked"),
        INVALID("sso");

        private final String errorCode;

        Reason(String errorCode) {
            this.errorCode = errorCode;
        }

        public String errorCode() {
            return errorCode;
        }
    }

    private final Reason reason;
    private final boolean linking;

    public SsoAuthenticationException(Reason reason, boolean linking) {
        super(reason.name());
        this.reason = reason;
        this.linking = linking;
    }
}
