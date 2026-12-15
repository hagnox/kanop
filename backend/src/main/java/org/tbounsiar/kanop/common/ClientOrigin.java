// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common;

import java.util.regex.Pattern;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/** The browser tab that sent the current request ({@value #HEADER}), so its own change events can be skipped. */
public final class ClientOrigin {

    public static final String HEADER = "X-Kanop-Client";

    private static final Pattern VALID = Pattern.compile("[A-Za-z0-9_-]{1,64}");

    private ClientOrigin() {
    }

    // The header is echoed to the other streams of the user: anything but a short token is dropped.
    public static String current() {
        if (!(RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes)) {
            return null;
        }
        String value = attributes.getRequest().getHeader(HEADER);
        return value != null && VALID.matcher(value).matches() ? value : null;
    }
}
