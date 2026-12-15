// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;

/**
 * An app of the catalogue as a project sees it. enabled: switched on in the project; active: the app acts, the
 * same as enabled. updatedAt / updatedBy: last switch, null when never switched. A reader outside the project
 * (public project) gets the catalogue entry and active only, the rest null.
 */
public record ProjectAppDto(String id, String name, String description, String docsPath, Boolean enabled,
                            boolean active, Instant updatedAt, UserSummaryDto updatedBy) {

    public ProjectAppDto forOutsider() {
        return new ProjectAppDto(id, name, description, docsPath, null, active, null, null);
    }
}
