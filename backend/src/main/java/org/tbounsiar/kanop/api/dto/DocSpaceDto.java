// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.DocSpace;
import org.tbounsiar.kanop.api.model.DocSpaceRole;

/** role: the caller's role, null for an administrator who is not a member. */
public record DocSpaceDto(Long id, String key, String name, DocSpaceRole role, Instant createdAt) {

    public static DocSpaceDto of(DocSpace space, DocSpaceRole role) {
        return new DocSpaceDto(space.getId(), space.getPkey(), space.getName(), role, space.getCreatedAt());
    }
}
