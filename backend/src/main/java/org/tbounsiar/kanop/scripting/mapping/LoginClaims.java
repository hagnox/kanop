// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.mapping;

import java.util.Collection;
import java.util.Map;
import java.util.Set;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

// OIDC claims or SAML attributes as plain JSON for a mapping script: strings, lists and nested
// objects only (dates, URLs and numbers become strings). Protocol values tied to the login itself are
// left out.
final class LoginClaims {

    private static final Set<String> EXCLUDED = Set.of("nonce", "at_hash", "c_hash", "sid", "auth_time", "azp",
            "aud", "exp", "iat", "nbf", "jti");
    private static final int MAX_DEPTH = 4;
    private static final int MAX_ITEMS = 500;

    private LoginClaims() {
    }

    static ObjectNode of(Map<String, ?> attributes, JsonMapper mapper) {
        ObjectNode claims = mapper.createObjectNode();
        if (attributes != null) {
            attributes.forEach((name, value) -> {
                if (!EXCLUDED.contains(name) && claims.size() < MAX_ITEMS) {
                    JsonNode converted = convert(value, mapper, 1);
                    if (converted != null) {
                        claims.set(name, converted);
                    }
                }
            });
        }
        return claims;
    }

    private static JsonNode convert(Object value, JsonMapper mapper, int depth) {
        if (value == null || depth > MAX_DEPTH) {
            return null;
        }
        if (value instanceof Map<?, ?> map) {
            ObjectNode object = mapper.createObjectNode();
            map.forEach((key, item) -> {
                JsonNode converted = convert(item, mapper, depth + 1);
                if (converted != null && object.size() < MAX_ITEMS) {
                    object.set(String.valueOf(key), converted);
                }
            });
            return object;
        }
        if (value instanceof Collection<?> collection) {
            ArrayNode array = mapper.createArrayNode();
            collection.stream().limit(MAX_ITEMS).map(item -> convert(item, mapper, depth + 1))
                    .filter(item -> item != null).forEach(array::add);
            return array;
        }
        return mapper.getNodeFactory().stringNode(String.valueOf(value));
    }
}
