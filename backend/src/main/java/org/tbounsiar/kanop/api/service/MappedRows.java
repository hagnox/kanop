// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Clock;
import java.time.Instant;
import java.util.function.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.TeamMember;
import org.tbounsiar.kanop.api.repository.PersonalAccessTokenRepository;
import org.tbounsiar.kanop.auth.token.PublicEndpoints;

/** Membership rows (project or team) owned by a loaded entitlement mapping, or by a directory over SCIM. */
@Component
@RequiredArgsConstructor
class MappedRows {

    private final ObjectProvider<ActiveMappings> activeMappings;
    private final PersonalAccessTokenRepository tokens;
    private final Clock clock;

    boolean managed(String source) {
        return snapshot().test(source);
    }

    /**
     * Whether a source is managed, for a list of rows: the state is read at most once, so callers that test every
     * row of a team or a project build one snapshot and test with it.
     */
    Predicate<String> snapshot() {
        ActiveMappings mappings = activeMappings.getIfAvailable();
        Boolean[] scimActive = {null};
        return source -> {
            if (source == null) {
                return false;
            }
            // SCIM rows are the directory's while it can still change them: once no active token holds the SCIM
            // scope (the directory was disconnected), the team managers take them over by hand.
            if (source.equals(TeamMember.SCIM_SOURCE)) {
                if (scimActive[0] == null) {
                    scimActive[0] = tokens.countActiveWithScope(PublicEndpoints.SCIM_SCOPE, Instant.now(clock)) > 0;
                }
                return scimActive[0];
            }
            return mappings != null && mappings.isActive(source);
        };
    }

    // A mapping would put a row edited by hand back (or remove it) on its next run: managed rows
    // change only through their mapping.
    void requireManual(String source) {
        if (managed(source)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.MANAGED_BY_MAPPING,
                    "Membership managed by the mapping " + source);
        }
    }
}
