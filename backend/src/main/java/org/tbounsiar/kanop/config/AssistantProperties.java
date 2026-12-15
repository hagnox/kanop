// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Server side of the built-in assistant. encryptionKey (base64 of 32 bytes) encrypts the provider API key at rest;
 * httpTimeout bounds a whole call to the provider (lookup, connect, TLS, answer); chatTimeout does the same for one
 * conversation step, where the model may take long to answer.
 */
@ConfigurationProperties("kanop.assistant")
public record AssistantProperties(
        String encryptionKey,
        @DefaultValue("20s") Duration httpTimeout,
        @DefaultValue("120s") Duration chatTimeout) {

    @Override
    public String toString() {
        boolean set = encryptionKey != null && !encryptionKey.isBlank();
        return "AssistantProperties[encryptionKey=" + (set ? "[set]" : "unset") + ", httpTimeout=" + httpTimeout
                + ", chatTimeout=" + chatTimeout + "]";
    }
}
