// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.tbounsiar.kanop.api.model.ScmConnection;
import org.tbounsiar.kanop.api.model.ScmType;

/**
 * baseUrl null = the forge's public instance (required for Gitea and Forgejo, which have none). The
 * webhook secret is the one entered in the forge (GitHub secret, GitLab signing token "whsec_..." or secret
 * token); the API credential is optional for public repositories.
 */
public record CreateScmConnectionRequest(
        @NotNull ScmType type,
        @NotBlank @Size(max = ScmConnection.MAX_NAME_LENGTH) String name,
        @Size(max = ScmConnection.MAX_BASE_URL_LENGTH) String baseUrl,
        @Size(max = ScmSecrets.MAX_CREDENTIAL_LENGTH) String apiCredential,
        @NotBlank @Size(min = ScmSecrets.MIN_WEBHOOK_SECRET_LENGTH, max = ScmSecrets.MAX_WEBHOOK_SECRET_LENGTH)
        String webhookSecret) {

    @Override
    public String toString() {
        return "CreateScmConnectionRequest[type=" + type + ", name=" + name + ", baseUrl=" + baseUrl
                + ", apiCredential=" + ScmSecrets.mask(apiCredential) + ", webhookSecret="
                + ScmSecrets.mask(webhookSecret) + "]";
    }
}
