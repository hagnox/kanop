// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.external;

import java.util.Map;

// Published after an SSO login (OIDC or SAML) resolved to a Kanop user. attributes = the OIDC claims
// or the SAML attributes as received; issuer and subject = the identity that signed in. Listeners must
// not fail the login.
public record SsoLoginEvent(Long userId, String registrationId, Map<String, ?> attributes, String issuer,
                            String subject) {
}
