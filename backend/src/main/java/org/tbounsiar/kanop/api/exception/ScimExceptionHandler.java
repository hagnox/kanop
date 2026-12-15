// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.exception;

import lombok.extern.slf4j.Slf4j;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.tbounsiar.kanop.api.controller.ScimDiscoveryController;
import org.tbounsiar.kanop.api.controller.ScimGroupController;
import org.tbounsiar.kanop.api.controller.ScimUserController;
import org.tbounsiar.kanop.api.dto.ScimError;
import org.tbounsiar.kanop.api.dto.ScimSchemas;

// The SCIM controllers answer in the SCIM error format (RFC 7644 section 3.12) instead of {code, message}:
// directories read status, scimType and detail. Ahead of ApiExceptionHandler for these controllers only.
@RestControllerAdvice(assignableTypes = {ScimUserController.class, ScimGroupController.class,
        ScimDiscoveryController.class})
@Order(Ordered.HIGHEST_PRECEDENCE)
@Slf4j
public class ScimExceptionHandler {

    private static final MediaType SCIM_JSON = MediaType.parseMediaType(ScimSchemas.MEDIA_TYPE);

    @ExceptionHandler(ScimException.class)
    ResponseEntity<ScimError> handleScim(ScimException exception) {
        return error(exception.getStatus(), exception.getScimType(), exception.getMessage());
    }

    @ExceptionHandler(ApiRuntimeException.class)
    ResponseEntity<ScimError> handleApi(ApiRuntimeException exception) {
        return switch (exception.getCode()) {
            case USERNAME_TAKEN -> error(HttpStatus.CONFLICT, ScimException.UNIQUENESS,
                    "The userName is already used by another account");
            case EMAIL_TAKEN -> error(HttpStatus.CONFLICT, ScimException.UNIQUENESS,
                    "The e-mail address is already used by another account");
            case TEAM_NAME_TAKEN -> error(HttpStatus.CONFLICT, ScimException.UNIQUENESS,
                    "The displayName is already the name of another team");
            case VALIDATION_ERROR, INVALID_REQUEST -> error(HttpStatus.BAD_REQUEST, ScimException.INVALID_VALUE,
                    exception.getMessage());
            default -> error(exception.getStatus(), null, exception.getMessage());
        };
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ScimError> handleUnreadable(HttpMessageNotReadableException exception) {
        return error(HttpStatus.BAD_REQUEST, ScimException.INVALID_SYNTAX, "The request body is not valid JSON");
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ScimError> handleTypeMismatch(MethodArgumentTypeMismatchException exception) {
        return error(HttpStatus.BAD_REQUEST, ScimException.INVALID_VALUE, "Malformed parameter " + exception.getName());
    }

    // Two requests creating the same account at once: the unique constraints decide.
    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ScimError> handleIntegrity(DataIntegrityViolationException exception) {
        return error(HttpStatus.CONFLICT, ScimException.UNIQUENESS, "The resource conflicts with an existing one");
    }

    // Needed because of the catch-all below, which would otherwise answer 500 to a method-level refusal.
    @ExceptionHandler(AccessDeniedException.class)
    ResponseEntity<ScimError> handleDenied(AccessDeniedException exception) {
        return error(HttpStatus.FORBIDDEN, null, "The token does not grant this request");
    }

    // A directory logs the body it gets: anything unexpected still answers a SCIM error, without the cause.
    @ExceptionHandler(Exception.class)
    ResponseEntity<ScimError> handleUnexpected(Exception exception) {
        log.error("SCIM request failed", exception);
        return error(HttpStatus.INTERNAL_SERVER_ERROR, null, "The request failed on the server");
    }

    private static ResponseEntity<ScimError> error(HttpStatus status, String scimType, String detail) {
        return ResponseEntity.status(status).contentType(SCIM_JSON)
                .body(ScimError.of(status.value(), scimType, detail));
    }
}
