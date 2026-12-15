// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Clock;
import java.time.Instant;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.ProgrammaticAccessDto;
import org.tbounsiar.kanop.api.dto.ProgrammaticAccessUpdateRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ProgrammaticAccessSettings;
import org.tbounsiar.kanop.api.model.ProgrammaticAccessSource;
import org.tbounsiar.kanop.api.model.ProgrammaticAccessSwitch;
import org.tbounsiar.kanop.api.repository.PersonalAccessTokenRepository;
import org.tbounsiar.kanop.auth.token.PublicEndpoints;

@Service
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminProgrammaticAccessService {

    private final ProgrammaticAccess access;
    private final PersonalAccessTokenRepository tokens;
    private final Clock clock;

    @Transactional(readOnly = true)
    public ProgrammaticAccessDto get() {
        Instant now = Instant.now(clock);
        return new ProgrammaticAccessDto(
                access.isOn(ProgrammaticAccessSwitch.PERSONAL_TOKENS), lockedBy(ProgrammaticAccessSwitch.PERSONAL_TOKENS),
                access.isOn(ProgrammaticAccessSwitch.MCP), lockedBy(ProgrammaticAccessSwitch.MCP),
                tokens.countActiveWithAnyScope(Set.of(PublicEndpoints.API_SCOPE, PublicEndpoints.MCP_SCOPE), now),
                tokens.countActiveWithAnyScope(Set.of(PublicEndpoints.MCP_SCOPE), now));
    }

    // Turning a switch on is done in the web application (or by removing the configuration lock), never with a
    // bearer token: a leaked token must not reopen what the administrator closed.
    @Transactional
    public ProgrammaticAccessDto update(ProgrammaticAccessUpdateRequest request) {
        BrowserSession.require("The programmatic access switches are changed in the web application");
        ProgrammaticAccessSettings settings = access.settings();
        change(settings, ProgrammaticAccessSwitch.PERSONAL_TOKENS, request.personalTokensEnabled(),
                ProgrammaticAccessSource.UI);
        change(settings, ProgrammaticAccessSwitch.MCP, request.mcpEnabled(), ProgrammaticAccessSource.UI);
        return get();
    }

    @Transactional
    public ProgrammaticAccessDto turnOff(ProgrammaticAccessSwitch which) {
        change(access.settings(), which, false, ProgrammaticAccessSource.MCP);
        return get();
    }

    private void change(ProgrammaticAccessSettings settings, ProgrammaticAccessSwitch which, boolean enabled,
                        ProgrammaticAccessSource source) {
        // Off is stored even under a lock, so lifting the lock later does not reopen what was closed meanwhile.
        if (enabled && access.forcedOff(which)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.PROGRAMMATIC_ACCESS_LOCKED,
                    "The switch '" + which.label() + "' is forced off by the configuration property "
                            + which.property());
        }
        access.set(settings, which, enabled, source);
    }

    private String lockedBy(ProgrammaticAccessSwitch which) {
        return access.forcedOff(which) ? which.property() : null;
    }
}
