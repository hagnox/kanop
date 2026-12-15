// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;

// registrationNeedsApproval: registration is open but no mail server is configured, so a new account waits for an
// administrator instead of an e-mail link.
// pushEnabled: kanop.push.enabled, so the browser stops reconnecting to an event stream that answers 204.
// docsUrl: kanop.docs.url, base of the documentation links (null = no links).
// drawioUrl: origin of the draw.io editor (kanop.docs.drawio.url), null when draw.io is off.
// sourceUrl: kanop.source-code.url, the source code of the running version (AGPL-3.0 section 13), never null.
public record AuthConfigDto(boolean registrationEnabled, boolean registrationNeedsApproval, boolean pushEnabled,
                            List<SsoProviderDto> oidcProviders, List<SsoProviderDto> saml2Providers, String docsUrl,
                            String drawioUrl, String sourceUrl) {
}
