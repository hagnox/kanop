// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import jakarta.validation.constraints.Min;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

/**
 * Forge issue import: the largest issue list and single issue answers read (issue bodies come with the
 * list, so the usual 1 MB forge cap is too small), and how long one import may run before the issues not
 * reached are reported as failed.
 */
@Validated
@ConfigurationProperties("kanop.scm.issue-import")
public record IssueImportProperties(
        @DefaultValue("8388608") @Min(1024) int listMaxBytes,
        @DefaultValue("2097152") @Min(1024) int issueMaxBytes,
        @DefaultValue("60s") Duration deadline) {
}
