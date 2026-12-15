// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.tbounsiar.kanop.api.exception.ScimException;
import tools.jackson.databind.JsonNode;

/**
 * One operation of a PATCH request (RFC 7644 section 3.5.2). Entra ID writes the op capitalized ("Replace") and
 * Okta in lower case; path is null when the value is an object of attributes (Okta's {"active": false}).
 */
record ScimPatchOperation(Op op, String path, JsonNode value) {

    enum Op {
        ADD, REPLACE, REMOVE
    }

    static List<ScimPatchOperation> parse(JsonNode body) {
        JsonNode operations = ScimJson.property(body, "Operations");
        if (operations == null || !operations.isArray() || operations.isEmpty()) {
            throw ScimException.badRequest(ScimException.INVALID_SYNTAX, "Operations must be a non-empty array");
        }
        List<ScimPatchOperation> parsed = new ArrayList<>();
        for (JsonNode operation : operations.values()) {
            parsed.add(of(operation));
        }
        return parsed;
    }

    private static ScimPatchOperation of(JsonNode operation) {
        JsonNode op = ScimJson.property(operation, "op");
        Op kind;
        try {
            kind = Op.valueOf(op == null ? "" : ScimJson.text(op, "op").toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException exception) {
            throw ScimException.badRequest(ScimException.INVALID_SYNTAX, "op must be add, replace or remove");
        }
        JsonNode path = ScimJson.property(operation, "path");
        String text = path == null ? null : ScimJson.text(path, "path");
        String target = text == null || text.isBlank() ? null : text.strip();
        JsonNode value = ScimJson.property(operation, "value");
        if (kind == Op.REMOVE && target == null) {
            throw ScimException.badRequest(ScimException.NO_TARGET, "A remove operation needs a path");
        }
        if (kind != Op.REMOVE && target == null && (value == null || !value.isObject())) {
            throw ScimException.badRequest(ScimException.INVALID_SYNTAX,
                    "An operation without a path needs an object of attributes as value");
        }
        return new ScimPatchOperation(kind, target, value);
    }
}
