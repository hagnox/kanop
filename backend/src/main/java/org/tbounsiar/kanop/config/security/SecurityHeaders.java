// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.HeadersConfigurer;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;

/**
 * Content security, referrer and permissions policies of every security filter chain. A response that sets its own
 * Content-Security-Policy keeps it (the writer only fills a missing header, when the response is committed): the
 * sandboxed branding assets and photos, and Spring Security's SAML POST binding page, whose policy carries the
 * nonce of its auto-submit script.
 */
final class SecurityHeaders {

    // Angular and Taiga UI add style elements and style attributes at run time, hence 'unsafe-inline' for styles
    // only; index.html loads its scripts from files. data: serves the inline SVG masks of Taiga UI, blob: the
    // preview of a chosen photo or logo.
    static final String APPLICATION_POLICY = "default-src 'self'; script-src 'self'; "
            + "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; "
            + "form-action 'self'; frame-ancestors 'none'";

    // Features the application never uses. Clipboard, fullscreen and synchronous requests keep their defaults.
    static final String PERMISSIONS_POLICY = "accelerometer=(), autoplay=(), camera=(), display-capture=(), "
            + "encrypted-media=(), geolocation=(), gyroscope=(), hid=(), idle-detection=(), magnetometer=(), "
            + "microphone=(), midi=(), payment=(), picture-in-picture=(), publickey-credentials-get=(), "
            + "screen-wake-lock=(), serial=(), usb=(), xr-spatial-tracking=()";

    private SecurityHeaders() {
    }

    static void apply(HeadersConfigurer<HttpSecurity> headers, String contentSecurityPolicy) {
        headers.contentSecurityPolicy(csp -> csp.policyDirectives(contentSecurityPolicy))
                .referrerPolicy(referrer -> referrer.policy(ReferrerPolicy.SAME_ORIGIN))
                .permissionsPolicyHeader(permissions -> permissions.policy(PERMISSIONS_POLICY));
    }
}
