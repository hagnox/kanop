// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.exception;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Path;
import java.lang.annotation.Annotation;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.TreeMap;

// Field names and limits in plain words ("name" -> "at most 100 characters"), shared by REST and MCP.
// Never the rejected value: it may be long, private or a secret.
public final class ValidationMessages {

    private static final String BUILT_IN_TEMPLATES = "{jakarta.validation.constraints.";

    private ValidationMessages() {
    }

    // First message per field, fields sorted.
    public static Map<String, String> fields(Collection<? extends ConstraintViolation<?>> violations) {
        Map<String, String> fields = new TreeMap<>();
        violations.stream()
                .sorted((left, right) -> text(left).compareTo(text(right)))
                .forEach(violation -> fields.putIfAbsent(field(violation.getPropertyPath()), text(violation)));
        return fields;
    }

    public static String summary(Map<String, String> fields) {
        StringBuilder summary = new StringBuilder();
        fields.forEach((field, text) -> summary.append(summary.isEmpty() ? "" : "; ").append(field).append(": ")
                .append(text));
        return summary.toString();
    }

    // "tags[1].<list element>" -> "tags[1]", "items[0].name" stays: the index of a node is the position of the
    // container element it belongs to, so it is written before the node's own name.
    public static String field(Path path) {
        StringBuilder field = new StringBuilder();
        for (Path.Node node : path) {
            if (node.getIndex() != null) {
                field.append('[').append(node.getIndex()).append(']');
            } else if (node.getKey() != null) {
                field.append('[').append(node.getKey()).append(']');
            }
            String name = node.getName();
            if (name != null && !name.startsWith("<")) {
                field.append(field.isEmpty() ? "" : ".").append(name);
            }
        }
        return field.toString();
    }

    public static String text(ConstraintViolation<?> violation) {
        return rule(violation).text();
    }

    /**
     * The broken rule as a code with its values, for a client that translates it ({@code OTHER}: a constraint
     * with its own message, kept in {@code text}), and its English text.
     */
    public record Rule(String code, Map<String, Object> params, String text) {
    }

    public static Rule rule(ConstraintViolation<?> violation) {
        if (!violation.getMessageTemplate().startsWith(BUILT_IN_TEMPLATES)) {
            return other(violation);
        }
        Annotation constraint = violation.getConstraintDescriptor().getAnnotation();
        Map<String, Object> attributes = violation.getConstraintDescriptor().getAttributes();
        String kind = constraint.annotationType().getSimpleName();
        return switch (kind) {
            case "NotNull" -> new Rule("REQUIRED", Map.of(), "required");
            case "NotBlank" -> new Rule("NOT_BLANK", Map.of(), "must not be blank");
            case "NotEmpty" -> new Rule("NOT_EMPTY", Map.of(), "must not be empty");
            case "Size" -> size((int) attributes.get("min"), (int) attributes.get("max"),
                    violation.getInvalidValue() instanceof CharSequence);
            case "Min", "Max" -> bound(kind, attributes.get("value"), true);
            case "DecimalMin", "DecimalMax" -> bound(kind.substring(7), attributes.get("value"),
                    (boolean) attributes.get("inclusive"));
            case "Positive" -> bound("Min", 0, false);
            case "PositiveOrZero" -> bound("Min", 0, true);
            case "Digits" -> new Rule("DIGITS", ordered("integer", attributes.get("integer"), "fraction",
                    attributes.get("fraction")), "at most " + attributes.get("integer")
                    + " digits before the decimal point and " + attributes.get("fraction") + " after");
            case "Pattern" -> new Rule("FORMAT", Map.of(), "invalid format");
            case "Email" -> new Rule("EMAIL", Map.of(), "must be an e-mail address");
            default -> other(violation);
        };
    }

    private static Rule other(ConstraintViolation<?> violation) {
        return new Rule("OTHER", Map.of(), violation.getMessage());
    }

    private static Rule size(int min, int max, boolean characters) {
        String unit = characters ? "characters" : "items";
        String suffix = characters ? "_CHARACTERS" : "_ITEMS";
        if (min <= 0) {
            return new Rule("AT_MOST" + suffix, ordered("max", max), "at most " + max + " " + unit);
        }
        if (max == Integer.MAX_VALUE) {
            return new Rule("AT_LEAST" + suffix, ordered("min", min), "at least " + min + " " + unit);
        }
        return min == max
                ? new Rule("EXACTLY" + suffix, ordered("min", min), "exactly " + min + " " + unit)
                : new Rule("BETWEEN" + suffix, ordered("min", min, "max", max),
                "between " + min + " and " + max + " " + unit);
    }

    private static Rule bound(String kind, Object value, boolean inclusive) {
        boolean lower = kind.equals("Min");
        String code = inclusive ? (lower ? "AT_LEAST" : "AT_MOST") : (lower ? "MORE_THAN" : "LESS_THAN");
        String words = inclusive ? (lower ? "at least " : "at most ") : (lower ? "more than " : "less than ");
        return new Rule(code, ordered("value", value), words + value);
    }

    private static Map<String, Object> ordered(Object... namesAndValues) {
        Map<String, Object> values = new LinkedHashMap<>();
        for (int index = 0; index + 1 < namesAndValues.length; index += 2) {
            values.put((String) namesAndValues[index], namesAndValues[index + 1]);
        }
        return values;
    }
}
