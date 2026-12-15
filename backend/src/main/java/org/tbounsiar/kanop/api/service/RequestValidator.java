// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.exception.ValidationException;
import org.tbounsiar.kanop.api.exception.ValidationMessages;

// Bean Validation for requests built outside a controller (MCP tools, scripts).
@Component
@RequiredArgsConstructor
public class RequestValidator {

    private final Validator validator;

    public <T> T validated(T request) {
        if (request == null) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR, "The request is required");
        }
        Set<ConstraintViolation<T>> violations = validator.validate(request);
        if (!violations.isEmpty()) {
            throw new ValidationException(ValidationMessages.fields(violations));
        }
        return request;
    }
}
