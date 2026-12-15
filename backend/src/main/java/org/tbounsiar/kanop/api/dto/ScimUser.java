// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/** A Kanop account as a SCIM User resource (RFC 7643 section 4.1); groups lists the teams the directory manages. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ScimUser(List<String> schemas, String id, String externalId, String userName, Name name,
                       String displayName, List<Email> emails, boolean active, List<ScimMeta.Reference> groups,
                       ScimMeta meta) {

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Name(String givenName, String familyName, String formatted) {
    }

    public record Email(String value, String type, boolean primary) {
    }
}
