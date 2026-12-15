// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import jakarta.validation.constraints.NotNull;
import java.time.Duration;
import org.hibernate.validator.constraints.time.DurationMin;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.util.unit.DataSize;
import org.springframework.validation.annotation.Validated;

/**
 * Project import: the largest file accepted (KANOP_IMPORT_MAX_SIZE), how long an uploaded file waits for the
 * importer's answers before it is deleted, and how often expired files are looked for. folder: where uploaded files
 * are kept (KANOP_IMPORT_FOLDER); blank = kanop-imports in the JVM temporary folder.
 */
@Validated
@ConfigurationProperties("kanop.import")
public record ProjectImportProperties(
        @DefaultValue("512MB") @NotNull DataSize maxSize,
        @DefaultValue("1h") @NotNull @DurationMin(seconds = 1) Duration expiry,
        @DefaultValue("5m") @NotNull @DurationMin(seconds = 1) Duration cleanupInterval,
        String folder) {
}
