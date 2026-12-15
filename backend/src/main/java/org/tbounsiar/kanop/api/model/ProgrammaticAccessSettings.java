// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "programmatic_access_settings")
@Getter
@Setter
public class ProgrammaticAccessSettings extends BaseEntity {

    @Column(name = "personal_tokens_enabled", nullable = false)
    private boolean personalTokensEnabled;

    @Column(name = "mcp_enabled", nullable = false)
    private boolean mcpEnabled;

    @Column(name = "personal_tokens_forced_off", nullable = false)
    private boolean personalTokensForcedOff;

    @Column(name = "mcp_forced_off", nullable = false)
    private boolean mcpForcedOff;

    public boolean enabled(ProgrammaticAccessSwitch access) {
        return access == ProgrammaticAccessSwitch.PERSONAL_TOKENS ? personalTokensEnabled : mcpEnabled;
    }

    public void setEnabled(ProgrammaticAccessSwitch access, boolean enabled) {
        if (access == ProgrammaticAccessSwitch.PERSONAL_TOKENS) {
            personalTokensEnabled = enabled;
        } else {
            mcpEnabled = enabled;
        }
    }

    public boolean forcedOff(ProgrammaticAccessSwitch access) {
        return access == ProgrammaticAccessSwitch.PERSONAL_TOKENS ? personalTokensForcedOff : mcpForcedOff;
    }

    public void setForcedOff(ProgrammaticAccessSwitch access, boolean forcedOff) {
        if (access == ProgrammaticAccessSwitch.PERSONAL_TOKENS) {
            personalTokensForcedOff = forcedOff;
        } else {
            mcpForcedOff = forcedOff;
        }
    }
}
