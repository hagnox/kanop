// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/** creationEnabled false keeps project creation (new, imported and sample projects) to administrators. */
@ConfigurationProperties("kanop.projects")
public record ProjectsProperties(@DefaultValue("true") boolean creationEnabled) {
}
