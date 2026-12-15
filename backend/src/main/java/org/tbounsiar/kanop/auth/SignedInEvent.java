// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth;

/** A user signed in with their password (SSO sign-ins publish SsoLoginEvent). */
public record SignedInEvent(Long userId) {
}
