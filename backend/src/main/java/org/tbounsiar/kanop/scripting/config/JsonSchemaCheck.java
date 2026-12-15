// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.config;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import tools.jackson.databind.JsonNode;

// The JSON Schema subset endpoint bodies need: type, required, properties, additionalProperties
// (boolean), items, enum, minLength, maxLength, minimum, maximum, minItems, maxItems. Any other
// keyword is a config error, so a schema never silently checks less than its author thinks.
// No pattern keyword: user-controlled input against configured regexes is a ReDoS risk.
public final class JsonSchemaCheck {

    private static final Set<String> KEYWORDS = Set.of("$schema", "title", "description", "type", "required",
            "properties", "additionalProperties", "items", "enum", "minLength", "maxLength", "minimum", "maximum",
            "minItems", "maxItems");
    private static final Set<String> TYPES = Set.of("object", "array", "string", "number", "integer", "boolean",
            "null");
    private static final int MAX_ERRORS = 10;

    private final JsonNode schema;

    private JsonSchemaCheck(JsonNode schema) {
        this.schema = schema;
    }

    static JsonSchemaCheck of(JsonNode schema) throws ConfigException {
        verify(schema, "$");
        return new JsonSchemaCheck(schema);
    }

    // Field path → message, empty when the value conforms.
    public Map<String, String> validate(JsonNode value) {
        Map<String, String> errors = new LinkedHashMap<>();
        check(schema, value, "body", errors);
        return errors;
    }

    private static void verify(JsonNode schema, String where) throws ConfigException {
        if (!schema.isObject()) {
            throw new ConfigException("schema " + where + " must be an object");
        }
        for (String key : schema.propertyNames()) {
            if (!KEYWORDS.contains(key)) {
                throw new ConfigException("unsupported schema keyword " + key + " at " + where);
            }
        }
        for (String type : types(schema)) {
            if (!TYPES.contains(type)) {
                throw new ConfigException("unknown schema type " + type + " at " + where);
            }
        }
        JsonNode properties = schema.get("properties");
        if (properties != null) {
            for (String name : properties.propertyNames()) {
                verify(properties.get(name), where + "." + name);
            }
        }
        JsonNode items = schema.get("items");
        if (items != null) {
            verify(items, where + "[]");
        }
        JsonNode additional = schema.get("additionalProperties");
        if (additional != null && !additional.isBoolean()) {
            throw new ConfigException("additionalProperties must be a boolean at " + where);
        }
    }

    private static List<String> types(JsonNode schema) {
        JsonNode type = schema.get("type");
        List<String> types = new ArrayList<>();
        if (type == null) {
            return types;
        }
        if (type.isString()) {
            types.add(type.stringValue());
        } else {
            type.forEach(item -> types.add(item.asString()));
        }
        return types;
    }

    private static void check(JsonNode schema, JsonNode value, String path, Map<String, String> errors) {
        if (errors.size() >= MAX_ERRORS) {
            return;
        }
        List<String> types = types(schema);
        if (!types.isEmpty() && types.stream().noneMatch(type -> hasType(value, type))) {
            errors.put(path, "must be " + String.join(" or ", types));
            return;
        }
        JsonNode allowed = schema.get("enum");
        if (allowed != null && !contains(allowed, value)) {
            errors.put(path, "must be one of the allowed values");
        }
        if (value.isString()) {
            int length = value.stringValue().codePointCount(0, value.stringValue().length());
            bound(schema, "minLength", length, true, path, "characters", errors);
            bound(schema, "maxLength", length, false, path, "characters", errors);
        }
        if (value.isNumber()) {
            if (schema.has("minimum") && value.asDouble() < schema.get("minimum").asDouble()) {
                errors.put(path, "must be at least " + schema.get("minimum").asString());
            }
            if (schema.has("maximum") && value.asDouble() > schema.get("maximum").asDouble()) {
                errors.put(path, "must be at most " + schema.get("maximum").asString());
            }
        }
        if (value.isArray()) {
            bound(schema, "minItems", value.size(), true, path, "items", errors);
            bound(schema, "maxItems", value.size(), false, path, "items", errors);
            JsonNode items = schema.get("items");
            if (items != null) {
                for (int i = 0; i < value.size(); i++) {
                    check(items, value.get(i), path + "[" + i + "]", errors);
                }
            }
        }
        if (value.isObject()) {
            JsonNode required = schema.get("required");
            if (required != null) {
                for (JsonNode name : required) {
                    if (!value.has(name.asString())) {
                        errors.put(path + "." + name.asString(), "is required");
                    }
                }
            }
            JsonNode properties = schema.get("properties");
            JsonNode additional = schema.get("additionalProperties");
            for (String name : value.propertyNames()) {
                JsonNode property = properties == null ? null : properties.get(name);
                if (property != null) {
                    check(property, value.get(name), path + "." + name, errors);
                } else if (additional != null && !additional.asBoolean()) {
                    errors.put(path + "." + name, "is not allowed");
                }
            }
        }
    }

    private static void bound(JsonNode schema, String keyword, int actual, boolean minimum, String path, String unit,
                              Map<String, String> errors) {
        JsonNode limit = schema.get(keyword);
        if (limit != null && (minimum ? actual < limit.asInt() : actual > limit.asInt())) {
            errors.put(path, "must have " + (minimum ? "at least " : "at most ") + limit.asInt() + " " + unit);
        }
    }

    private static boolean hasType(JsonNode value, String type) {
        return switch (type) {
            case "object" -> value.isObject();
            case "array" -> value.isArray();
            case "string" -> value.isString();
            case "number" -> value.isNumber();
            case "integer" -> value.isIntegralNumber();
            case "boolean" -> value.isBoolean();
            default -> value.isNull();
        };
    }

    private static boolean contains(JsonNode allowed, JsonNode value) {
        for (JsonNode item : allowed) {
            if (item.equals(value)) {
                return true;
            }
        }
        return false;
    }
}
