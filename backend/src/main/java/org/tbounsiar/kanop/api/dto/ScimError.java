// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/** RFC 7644 section 3.12: status is the HTTP status as a string; scimType only for the 400 and 409 cases it names. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ScimError(List<String> schemas, String status, String scimType, String detail) {

    public static ScimError of(int status, String scimType, String detail) {
        return new ScimError(List.of(ScimSchemas.ERROR), String.valueOf(status), scimType, detail);
    }
}
