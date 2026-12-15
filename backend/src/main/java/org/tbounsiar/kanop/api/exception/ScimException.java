// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.exception;

import java.util.Optional;
import lombok.Getter;
import org.springframework.http.HttpStatus;

/** A refusal that only the SCIM protocol names (RFC 7644 section 3.12 scimType), such as an unsupported filter. */
@Getter
public class ScimException extends RuntimeException {

    public static final String INVALID_FILTER = "invalidFilter";
    public static final String INVALID_PATH = "invalidPath";
    public static final String INVALID_SYNTAX = "invalidSyntax";
    public static final String INVALID_VALUE = "invalidValue";
    public static final String MUTABILITY = "mutability";
    public static final String NO_TARGET = "noTarget";
    public static final String UNIQUENESS = "uniqueness";

    private final HttpStatus status;
    private final String scimType;

    public ScimException(HttpStatus status, String scimType, String detail) {
        super(detail);
        this.status = status;
        this.scimType = scimType;
    }

    public static ScimException badRequest(String scimType, String detail) {
        return new ScimException(HttpStatus.BAD_REQUEST, scimType, detail);
    }

    public static ScimException notFound(String detail) {
        return new ScimException(HttpStatus.NOT_FOUND, null, detail);
    }

    public static ScimException forbidden(String detail) {
        return new ScimException(HttpStatus.FORBIDDEN, null, detail);
    }

    /** 409 uniqueness when a unique value already belongs to another resource than {@code ownId} (null on a create). */
    public static void requireUnused(Optional<Long> holderId, Long ownId, String detail) {
        if (holderId.filter(holder -> !holder.equals(ownId)).isPresent()) {
            throw new ScimException(HttpStatus.CONFLICT, UNIQUENESS, detail);
        }
    }
}
