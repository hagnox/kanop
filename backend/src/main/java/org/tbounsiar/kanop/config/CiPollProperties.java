// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import jakarta.validation.constraints.Min;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

/**
 * Polling of commit statuses on the forges that send no webhook for them (Gitea, Forgejo): every interval, at
 * most maxPerRun commits linked within window are read, at most maxPerConnection of one connection, each again
 * after initialBackoff, doubled at every read up to maxBackoff (kept once all its statuses are final, a later
 * context can still come). A repository has at most maxPerRepository commits polled at once.
 */
@Validated
@ConfigurationProperties("kanop.scm.ci-poll")
public record CiPollProperties(
        @DefaultValue("true") boolean enabled,
        @DefaultValue("1m") Duration interval,
        @DefaultValue("24h") Duration window,
        @DefaultValue("20") @Min(1) int maxPerRun,
        @DefaultValue("5") @Min(1) int maxPerConnection,
        @DefaultValue("200") @Min(1) int maxPerRepository,
        @DefaultValue("1m") Duration initialBackoff,
        @DefaultValue("1h") Duration maxBackoff) {
}
