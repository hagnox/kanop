// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.nio.charset.StandardCharsets;
import org.springframework.http.MediaType;

public enum AuditExportFormat {
    CSV("csv", new MediaType("text", "csv", StandardCharsets.UTF_8)),
    JSON("json", MediaType.APPLICATION_JSON);

    private final String extension;
    private final MediaType mediaType;

    AuditExportFormat(String extension, MediaType mediaType) {
        this.extension = extension;
        this.mediaType = mediaType;
    }

    public String extension() {
        return extension;
    }

    public MediaType mediaType() {
        return mediaType;
    }
}
