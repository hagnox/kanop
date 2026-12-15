// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/** creationEnabled false keeps portfolio creation to administrators. */
@ConfigurationProperties("kanop.portfolios")
public record PortfoliosProperties(@DefaultValue("true") boolean creationEnabled) {
}
