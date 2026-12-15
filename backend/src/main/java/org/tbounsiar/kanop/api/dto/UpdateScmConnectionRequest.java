// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.tbounsiar.kanop.api.model.ScmConnection;

/**
 * The type is fixed at creation. baseUrl null = the forge's public instance. apiCredential: null
 * keeps it, an empty string removes it. webhookSecret: null keeps it (it cannot be removed). A
 * different baseUrl discards both stored secrets unless they are given in the same request.
 */
public record UpdateScmConnectionRequest(
        @NotBlank @Size(max = ScmConnection.MAX_NAME_LENGTH) String name,
        @Size(max = ScmConnection.MAX_BASE_URL_LENGTH) String baseUrl,
        @Size(max = ScmSecrets.MAX_CREDENTIAL_LENGTH) String apiCredential,
        @Size(min = ScmSecrets.MIN_WEBHOOK_SECRET_LENGTH, max = ScmSecrets.MAX_WEBHOOK_SECRET_LENGTH)
        String webhookSecret) {

    @Override
    public String toString() {
        return "UpdateScmConnectionRequest[name=" + name + ", baseUrl=" + baseUrl + ", apiCredential="
                + ScmSecrets.mask(apiCredential) + ", webhookSecret=" + ScmSecrets.mask(webhookSecret) + "]";
    }
}
