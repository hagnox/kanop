// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.exception;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolation;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import org.tbounsiar.kanop.api.model.AttachmentTargetType;
import org.tbounsiar.kanop.api.service.DocAttachmentSanitizer;
import org.tbounsiar.kanop.api.service.ItemAttachmentLimits;
import org.tbounsiar.kanop.api.service.PhotoSanitizer;
import org.tbounsiar.kanop.api.dto.DocPageConflictResponse;
import org.tbounsiar.kanop.api.dto.ErrorResponse;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;

@RestControllerAdvice
public class ApiExceptionHandler {

    private static final String API_PATHS = "/api/";

    private static final Pattern ATTACHMENT_UPLOAD = Pattern.compile(
            ".*/api/v1/projects/\\d+/docs/(pages/\\d+/attachments|attachments/\\d+/content)");

    private static final Pattern ITEM_ATTACHMENT_UPLOAD = Pattern.compile(
            ".*/api/v1/projects/\\d+/(" + AttachmentTargetType.PATH_SEGMENTS + ")/\\d+/attachments");

    @ExceptionHandler(ApiRuntimeException.class)
    ResponseEntity<ErrorResponse> handleApi(ApiRuntimeException exception) {
        Map<String, String> fields = exception instanceof ValidationException invalid ? invalid.getFields() : null;
        return ResponseEntity.status(exception.getStatus())
                .body(new ErrorResponse(exception.getCode().name(), exception.getMessage(), fields,
                        exception.getParams()));
    }

    @ExceptionHandler(DocPageConflictException.class)
    ResponseEntity<DocPageConflictResponse> handleDocPageConflict(DocPageConflictException exception) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(new DocPageConflictResponse(
                exception.getCode().name(), exception.getMessage(), exception.getCurrentVersion()));
    }

    @ExceptionHandler(RetryLaterException.class)
    ResponseEntity<ErrorResponse> handleRetryLater(RetryLaterException exception) {
        return ResponseEntity.status(exception.getStatus())
                .header(HttpHeaders.RETRY_AFTER, String.valueOf(exception.getRetryAfter().toSeconds()))
                .body(ErrorResponse.of(exception.getCode().name(), exception.getMessage()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ErrorResponse> handleValidation(MethodArgumentNotValidException exception) {
        Map<String, String> fields = new LinkedHashMap<>();
        exception.getBindingResult().getFieldErrors()
                .forEach(error -> fields.putIfAbsent(error.getField(), plainText(error)));
        return ResponseEntity.badRequest()
                .body(new ErrorResponse(Code.VALIDATION_ERROR.name(), "Validation failed", fields));
    }

    private static String plainText(FieldError error) {
        return error.contains(ConstraintViolation.class)
                ? ValidationMessages.text(error.unwrap(ConstraintViolation.class))
                : error.getDefaultMessage();
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ErrorResponse> handleUnreadable(HttpMessageNotReadableException exception) {
        return ResponseEntity.badRequest()
                .body(ErrorResponse.of(Code.INVALID_REQUEST.name(), "Malformed request body"));
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ErrorResponse> handleTypeMismatch(MethodArgumentTypeMismatchException exception) {
        return ResponseEntity.badRequest()
                .body(ErrorResponse.of(Code.INVALID_REQUEST.name(), "Malformed parameter " + exception.getName()));
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    ResponseEntity<ErrorResponse> handleMissingParameter(MissingServletRequestParameterException exception) {
        return ResponseEntity.badRequest()
                .body(ErrorResponse.of(Code.INVALID_REQUEST.name(), "Missing parameter " + exception.getParameterName()));
    }

    @ExceptionHandler(MissingRequestHeaderException.class)
    ResponseEntity<ErrorResponse> handleMissingHeader(MissingRequestHeaderException exception) {
        return ResponseEntity.badRequest()
                .body(ErrorResponse.of(Code.INVALID_REQUEST.name(), "Missing header " + exception.getHeaderName()));
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    ResponseEntity<ErrorResponse> handleMethodNotSupported(HttpRequestMethodNotSupportedException exception,
                                                           HttpServletRequest request) throws Exception {
        rethrowOutsideApi(exception, request);
        return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED)
                .headers(exception.getHeaders())
                .body(ErrorResponse.of(Code.METHOD_NOT_ALLOWED.name(),
                        "Method " + exception.getMethod() + " is not allowed"));
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    ResponseEntity<ErrorResponse> handleMediaTypeNotSupported(HttpMediaTypeNotSupportedException exception,
                                                              HttpServletRequest request) throws Exception {
        rethrowOutsideApi(exception, request);
        String type = exception.getContentType() == null ? "" : " " + exception.getContentType().getType()
                + "/" + exception.getContentType().getSubtype();
        return ResponseEntity.status(HttpStatus.UNSUPPORTED_MEDIA_TYPE)
                .headers(exception.getHeaders())
                .body(ErrorResponse.of(Code.UNSUPPORTED_MEDIA_TYPE.name(), "Content type" + type + " is not supported"));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    ResponseEntity<ErrorResponse> handleNoResource(NoResourceFoundException exception, HttpServletRequest request)
            throws Exception {
        rethrowOutsideApi(exception, request);
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(ErrorResponse.of(Code.NOT_FOUND.name(), "Resource not found"));
    }

    // Outside /api/ (application shell, static files, MCP, SCIM, OAuth) the framework's own answer is kept: an
    // exception handler that rethrows its exception hands it on to the default resolvers.
    private static void rethrowOutsideApi(Exception exception, HttpServletRequest request) throws Exception {
        if (!request.getRequestURI().startsWith(request.getContextPath() + API_PATHS)) {
            throw exception;
        }
    }

    // Multipart is accepted by the photo upload and the page and work item attachments only.
    @ExceptionHandler(MaxUploadSizeExceededException.class)
    ResponseEntity<ErrorResponse> handleUploadSize(MaxUploadSizeExceededException exception,
                                                   HttpServletRequest request) {
        if (ITEM_ATTACHMENT_UPLOAD.matcher(request.getRequestURI()).matches()) {
            return handleApi(ItemAttachmentLimits.tooLarge());
        }
        return handleApi(ATTACHMENT_UPLOAD.matcher(request.getRequestURI()).matches()
                ? DocAttachmentSanitizer.tooLarge("The file must not exceed "
                        + DocAttachmentSanitizer.MAX_BYTES / (1024 * 1024) + " MB")
                : PhotoSanitizer.tooLarge());
    }

    @ExceptionHandler({MultipartException.class, MissingServletRequestPartException.class})
    ResponseEntity<ErrorResponse> handleMultipart(Exception exception) {
        return ResponseEntity.badRequest()
                .body(ErrorResponse.of(Code.INVALID_REQUEST.name(), "Malformed multipart request"));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ErrorResponse> handleIntegrity(DataIntegrityViolationException exception) {
        if (UniqueConstraints.violates(exception, "uk_feature_project_name")) {
            return conflict(Code.FEATURE_NAME_TAKEN, "A feature with this name already exists");
        }
        if (UniqueConstraints.violates(exception, "uk_actor_project_name")) {
            return conflict(Code.ACTOR_NAME_TAKEN, "An actor with this name already exists");
        }
        if (UniqueConstraints.violates(exception, "uk_story_project_name")) {
            return conflict(Code.STORY_NAME_TAKEN, "A story with this name already exists");
        }
        if (UniqueConstraints.violates(exception, "uk_release_project_name")) {
            return conflict(Code.RELEASE_NAME_TAKEN, "A release with this name already exists");
        }
        if (UniqueConstraints.violates(exception, "uk_poker_vote_open_story")) {
            return conflict(Code.POKER_VOTE_ALREADY_OPEN, "This story already has an open vote");
        }
        return conflict(Code.CONFLICT, "The resource conflicts with existing data");
    }

    private static ResponseEntity<ErrorResponse> conflict(Code code, String message) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(ErrorResponse.of(code.name(), message));
    }
}
