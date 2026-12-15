// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/** A team created by a directory, as a SCIM Group resource (RFC 7643 section 4.2); members are users. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ScimGroup(List<String> schemas, String id, String externalId, String displayName,
                        List<ScimMeta.Reference> members, ScimMeta meta) {

    public ScimGroup withoutMembers() {
        return new ScimGroup(schemas, id, externalId, displayName, null, meta);
    }
}
