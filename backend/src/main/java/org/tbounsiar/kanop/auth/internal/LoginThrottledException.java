// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.internal;

import java.time.Duration;
import lombok.Getter;
import org.springframework.security.core.AuthenticationException;

// The password was not checked: too many failures from this source. retryAfter is in whole seconds.
@Getter
public class LoginThrottledException extends AuthenticationException {

    private final Duration retryAfter;

    public LoginThrottledException(Duration retryAfter) {
        super("Too many failed password checks, try again later");
        this.retryAfter = retryAfter;
    }
}
