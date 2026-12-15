// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Instant;

/** The meta attribute of a SCIM resource (RFC 7643 section 3.1). */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ScimMeta(String resourceType, Instant created, Instant lastModified, String location) {

    /** A link to another resource: a member of a group, or a group of a user. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Reference(String value, @JsonProperty("$ref") String ref, String display) {
    }
}
