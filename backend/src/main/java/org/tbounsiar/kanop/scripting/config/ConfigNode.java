// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.config;

import java.util.LinkedHashSet;
import java.util.Set;
import tools.jackson.databind.JsonNode;

// Strict reader over one JSON object of a config file: unknown keys are errors, so a typo never
// silently disables a filter or a limit.
record ConfigNode(String where, JsonNode node) {

    static ConfigNode root(JsonNode node, Set<String> allowed) throws ConfigException {
        ConfigNode root = new ConfigNode("", node);
        root.requireObject();
        root.allowOnly(allowed);
        return root;
    }

    void requireObject() throws ConfigException {
        if (!node.isObject()) {
            throw new ConfigException(label() + " must be an object");
        }
    }

    void allowOnly(Set<String> allowed) throws ConfigException {
        for (String key : node.propertyNames()) {
            if (!allowed.contains(key)) {
                throw new ConfigException("unknown property " + path(key));
            }
        }
    }

    boolean has(String key) {
        JsonNode value = node.get(key);
        return value != null && !value.isNull();
    }

    ConfigNode object(String key, Set<String> allowed) throws ConfigException {
        ConfigNode child = new ConfigNode(path(key), node.get(key));
        child.requireObject();
        child.allowOnly(allowed);
        return child;
    }

    String string(String key) throws ConfigException {
        JsonNode value = node.get(key);
        if (value == null || value.isNull()) {
            throw new ConfigException("missing " + path(key));
        }
        if (!value.isString() || value.stringValue().isBlank()) {
            throw new ConfigException(path(key) + " must be a non-empty string");
        }
        return value.stringValue();
    }

    String optionalString(String key) throws ConfigException {
        return has(key) ? string(key) : null;
    }

    long number(String key, long min, long max, long fallback) throws ConfigException {
        if (!has(key)) {
            return fallback;
        }
        JsonNode value = node.get(key);
        if (!value.isIntegralNumber() || value.asLong() < min || value.asLong() > max) {
            throw new ConfigException(path(key) + " must be an integer between " + min + " and " + max);
        }
        return value.asLong();
    }

    boolean isObject(String key) {
        return has(key) && node.get(key).isObject();
    }

    boolean bool(String key, boolean fallback) throws ConfigException {
        if (!has(key)) {
            return fallback;
        }
        JsonNode value = node.get(key);
        if (!value.isBoolean()) {
            throw new ConfigException(path(key) + " must be true or false");
        }
        return value.booleanValue();
    }

    // A single string or an array of strings.
    Set<String> strings(String key) throws ConfigException {
        Set<String> values = new LinkedHashSet<>();
        if (!has(key)) {
            return values;
        }
        JsonNode value = node.get(key);
        if (value.isString()) {
            values.add(value.stringValue());
            return values;
        }
        if (!value.isArray()) {
            throw new ConfigException(path(key) + " must be a string or an array of strings");
        }
        for (JsonNode item : value) {
            if (!item.isString() || item.stringValue().isBlank()) {
                throw new ConfigException(path(key) + " must only contain non-empty strings");
            }
            values.add(item.stringValue());
        }
        return values;
    }

    private String path(String key) {
        return where.isEmpty() ? key : where + "." + key;
    }

    private String label() {
        return where.isEmpty() ? "the file" : where;
    }
}
