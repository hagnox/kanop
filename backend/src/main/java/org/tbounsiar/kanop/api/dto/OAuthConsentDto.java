// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;

// What the consent page shows: the client, the scopes it asks the user to approve now and those approved before.
// openid is never listed: the server adds it back to an approval.
public record OAuthConsentDto(String clientId, String clientName, List<String> scopes, List<String> approvedScopes) {
}
