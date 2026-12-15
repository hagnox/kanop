// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.tbounsiar.kanop.api.model.ProgrammaticAccessSwitch;

/** Lets the operator force a programmatic access switch off; the administrator can then no longer turn it on. */
@ConfigurationProperties("kanop.programmatic-access")
public record ProgrammaticAccessProperties(boolean forcePersonalTokensOff, boolean forceMcpOff) {

    public boolean forcesOff(ProgrammaticAccessSwitch access) {
        return access == ProgrammaticAccessSwitch.PERSONAL_TOKENS ? forcePersonalTokensOff : forceMcpOff;
    }
}
