// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.ScmConnection;
import org.tbounsiar.kanop.api.model.ScmType;

/**
 * Secrets are write-only: only their presence is returned. secretsCleared is true only in the answer
 * to an update whose new base URL discarded a stored secret that the request did not give again.
 */
public record ScmConnectionDto(Long id, ScmType type, String name, String baseUrl, String webhookUrl,
                               boolean hasApiCredential, boolean hasWebhookSecret, boolean secretsCleared,
                               Instant createdAt, Instant updatedAt) {

    public static ScmConnectionDto of(ScmConnection connection, String webhookUrl, boolean secretsCleared) {
        return new ScmConnectionDto(connection.getId(), connection.getType(), connection.getName(),
                connection.getBaseUrl(), webhookUrl, connection.getApiCredentialEnc() != null,
                connection.getWebhookSecretEnc() != null, secretsCleared, connection.getCreatedAt(),
                connection.getUpdatedAt());
    }
}
