// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import io.modelcontextprotocol.spec.McpSchema.CallToolResult;
import java.util.Arrays;
import java.util.Locale;
import java.util.function.Supplier;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.ErrorResponse;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.exception.ValidationException;
import org.tbounsiar.kanop.api.model.DocContainer;
import org.tbounsiar.kanop.api.service.ProjectService.Scope;
import org.tbounsiar.kanop.api.service.RequestValidator;

@Slf4j
@Component
@RequiredArgsConstructor
public class ToolSupport {

    public record Done(boolean done) {
    }

    private final RequestValidator validator;

    public <T> T validated(T request) {
        return validator.validated(request);
    }

    public Scope projectScope(String value) {
        String scope = value == null ? "mine" : value.toLowerCase(Locale.ROOT);
        return switch (scope) {
            case "mine" -> Scope.MINE;
            case "public" -> Scope.PUBLIC;
            default -> throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "The scope must be mine or public");
        };
    }

    /** An enum value inside a plain map argument (the schema cannot check it): null stays null, unknown is 400. */
    public static <E extends Enum<E>> E enumValue(Class<E> type, Object value, String field) {
        if (value == null) {
            return null;
        }
        try {
            return Enum.valueOf(type, String.valueOf(value));
        } catch (IllegalArgumentException exception) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    field + " must be one of " + Arrays.toString(type.getEnumConstants()));
        }
    }

    // Partial update helpers: the update tools read the current item and keep every omitted field.
    public static <T> T keep(T provided, T current) {
        return provided == null ? current : provided;
    }

    // Omitted keeps the current text, an empty string clears it.
    public static String text(String provided, String current) {
        if (provided == null) {
            return current;
        }
        return provided.isEmpty() ? null : provided;
    }

    // Omitted keeps the current value, 0 removes it: links to another item, WIP limits.
    public static <N extends Number> N zeroClears(N provided, N current) {
        if (provided == null) {
            return current;
        }
        return provided.longValue() == 0 ? null : provided;
    }

    public boolean requireExactlyOne(Long storyId, Long sprintId) {
        if ((storyId == null) == (sprintId == null)) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "Provide exactly one of storyId and sprintId");
        }
        return storyId != null;
    }

    /** The pages of a project or of a documentation space: exactly one of the two ids. */
    public DocContainer container(Long projectId, Long spaceId) {
        if ((projectId == null) == (spaceId == null)) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "Provide exactly one of projectId and spaceId");
        }
        return projectId != null ? DocContainer.project(projectId) : DocContainer.space(spaceId);
    }

    // The MCP annotation callback renders a thrown exception as "message, line separator, root cause message",
    // which repeats the text for an exception without a cause; an error result is returned instead.
    public Object call(Supplier<?> action) {
        try {
            return action.get();
        } catch (ValidationException exception) {
            return validationError(exception);
        } catch (ApiRuntimeException exception) {
            return toolError(exception.getCode().name(), exception.getMessage());
        } catch (AccessDeniedException exception) {
            return toolError(Code.FORBIDDEN.name(), "Access denied");
        } catch (RuntimeException exception) {
            log.error("MCP tool call failed with {}", exception.getClass().getName());
            return toolError("INTERNAL_ERROR", null);
        }
    }

    public Object run(Runnable action) {
        return call(() -> {
            action.run();
            return new Done(true);
        });
    }

    // The text names every field for any client; the structured copy has the REST error body's shape.
    private static CallToolResult validationError(ValidationException exception) {
        String code = exception.getCode().name();
        return CallToolResult.builder().isError(true).addTextContent(code + ": " + exception.getMessage())
                .structuredContent(new ErrorResponse(code, exception.getMessage(), exception.getFields()))
                .build();
    }

    private static CallToolResult toolError(String code, String message) {
        String text = message == null || message.equals(code) ? code : code + ": " + message;
        return CallToolResult.builder().isError(true).addTextContent(text).build();
    }
}
