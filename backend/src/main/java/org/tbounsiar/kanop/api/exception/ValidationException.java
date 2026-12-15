// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.exception;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import lombok.Getter;
import org.springframework.http.HttpStatus;

// VALIDATION_ERROR with one plain message per field; the exception message lists them as "field: limit; ...".
@Getter
public class ValidationException extends ApiRuntimeException {

    private final Map<String, String> fields;

    public ValidationException(Map<String, String> fields) {
        super(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR, ValidationMessages.summary(fields));
        this.fields = Collections.unmodifiableMap(new LinkedHashMap<>(fields));
    }
}
