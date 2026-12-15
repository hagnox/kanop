// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Locale;
import java.util.Optional;
import org.tbounsiar.kanop.api.dto.ScimSchemas;

/** Attribute paths and resource ids of SCIM requests. */
final class ScimPaths {

    private ScimPaths() {
    }

    // A path may be written with its schema in front (urn:...:User:userName, RFC 7644 section 3.10).
    static String withoutSchema(String path, String schema) {
        String prefix = schema + ":";
        return path.regionMatches(true, 0, prefix, 0, prefix.length()) ? path.substring(prefix.length()) : path;
    }

    // Extension attributes (for instance the enterprise User of Entra ID) are accepted and not stored.
    static boolean isExtension(String path) {
        return path.toLowerCase(Locale.ROOT).startsWith("urn:");
    }

    static Optional<Long> id(String id) {
        try {
            return Optional.of(Long.parseLong(id));
        } catch (NumberFormatException exception) {
            return Optional.empty();
        }
    }

    static String location(String baseUrl, String endpoint, Long id) {
        return baseUrl + ScimSchemas.PATH + endpoint + "/" + id;
    }
}
