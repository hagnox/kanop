// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Locale;
import org.tbounsiar.kanop.api.exception.ScimException;
import tools.jackson.databind.JsonNode;

/** Reading SCIM JSON, whose attribute names are case-insensitive (RFC 7643 section 2.1). */
final class ScimJson {

    private ScimJson() {
    }

    static JsonNode property(JsonNode node, String name) {
        if (node == null || !node.isObject()) {
            return null;
        }
        for (String key : node.propertyNames()) {
            if (key.equalsIgnoreCase(name)) {
                return node.get(key);
            }
        }
        return null;
    }

    static JsonNode requireObject(JsonNode body) {
        if (body == null || !body.isObject()) {
            throw ScimException.badRequest(ScimException.INVALID_SYNTAX, "The request body must be a JSON object");
        }
        return body;
    }

    /** null for an absent or null value; numbers are taken as their text (some directories send numeric ids). */
    static String text(JsonNode value, String attribute) {
        if (value == null || value.isNull()) {
            return null;
        }
        if (value.isString() || value.isNumber()) {
            return value.asString();
        }
        throw ScimException.badRequest(ScimException.INVALID_VALUE, attribute + " must be a string");
    }

    // Entra ID sends booleans of PATCH operations as the strings "True" and "False".
    static boolean bool(JsonNode value, String attribute) {
        if (value != null && value.isBoolean()) {
            return value.booleanValue();
        }
        String text = value != null && value.isString() ? value.stringValue().toLowerCase(Locale.ROOT) : "";
        return switch (text) {
            case "true" -> true;
            case "false" -> false;
            default -> throw ScimException.badRequest(ScimException.INVALID_VALUE, attribute + " must be a boolean");
        };
    }
}
