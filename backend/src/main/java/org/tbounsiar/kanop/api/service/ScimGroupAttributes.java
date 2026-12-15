// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.tbounsiar.kanop.api.dto.ScimSchemas;
import org.tbounsiar.kanop.api.exception.ScimException;
import tools.jackson.databind.JsonNode;

/**
 * The attributes of a SCIM Group that Kanop stores: the team name, the directory's id and the users who are
 * members through the directory. Member values are the ids of Kanop users, as the directory read them from the
 * Users resources. Other attributes are accepted and dropped, as for users.
 */
final class ScimGroupAttributes {

    // members[value eq "42"]: how Entra ID and Okta remove one member.
    private static final Pattern MEMBER_PATH = Pattern.compile(
            "^members\\[\\s*value\\s+(?i:eq)\\s+\"([^\"]*)\"\\s*]$", Pattern.CASE_INSENSITIVE);

    String displayName;
    String externalId;
    Set<String> members = new LinkedHashSet<>();

    static ScimGroupAttributes fromResource(JsonNode body, ScimGroupAttributes current) {
        ScimGroupAttributes attributes = current == null ? new ScimGroupAttributes() : current;
        JsonNode resource = ScimJson.requireObject(body);
        // PUT replaces the whole member list, an absent one included.
        attributes.members = new LinkedHashSet<>();
        attributes.setAll(resource, true);
        return attributes;
    }

    void apply(ScimPatchOperation operation) {
        if (operation.path() == null) {
            setAll(operation.value(), operation.op() == ScimPatchOperation.Op.REPLACE);
            return;
        }
        String path = ScimPaths.withoutSchema(operation.path(), ScimSchemas.GROUP);
        Matcher member = MEMBER_PATH.matcher(path);
        if (member.matches()) {
            if (operation.op() != ScimPatchOperation.Op.REMOVE) {
                throw ScimException.badRequest(ScimException.INVALID_PATH, "Only remove takes a filtered members path");
            }
            members.remove(member.group(1));
            return;
        }
        switch (path.toLowerCase(Locale.ROOT)) {
            case "members" -> applyMembers(operation);
            case "displayname" -> {
                if (operation.op() == ScimPatchOperation.Op.REMOVE) {
                    throw ScimException.badRequest(ScimException.MUTABILITY, "displayName is required");
                }
                displayName = ScimJson.text(operation.value(), "displayName");
            }
            case "externalid" -> externalId = operation.op() == ScimPatchOperation.Op.REMOVE
                    ? null : ScimJson.text(operation.value(), "externalId");
            default -> {
                if (!ScimPaths.isExtension(path) && path.contains("[")) {
                    throw ScimException.badRequest(ScimException.INVALID_PATH, "Unsupported path " + path);
                }
            }
        }
    }

    // Entra ID removes members with a value list on the members path, Okta with a filtered path.
    private void applyMembers(ScimPatchOperation operation) {
        switch (operation.op()) {
            case ADD -> members.addAll(values(operation.value()));
            case REPLACE -> members = new LinkedHashSet<>(values(operation.value()));
            case REMOVE -> {
                if (operation.value() == null || operation.value().isNull()) {
                    members.clear();
                } else {
                    members.removeAll(values(operation.value()));
                }
            }
        }
    }

    private void setAll(JsonNode attributes, boolean replaceMembers) {
        for (String name : attributes.propertyNames()) {
            JsonNode value = attributes.get(name);
            switch (name.toLowerCase(Locale.ROOT)) {
                case "displayname" -> displayName = ScimJson.text(value, "displayName");
                case "externalid" -> externalId = ScimJson.text(value, "externalId");
                case "members" -> {
                    if (replaceMembers) {
                        members = new LinkedHashSet<>(values(value));
                    } else {
                        members.addAll(values(value));
                    }
                }
                default -> {
                    // id, schemas, meta and attributes Kanop does not keep.
                }
            }
        }
    }

    private static Set<String> values(JsonNode list) {
        Set<String> values = new LinkedHashSet<>();
        if (list == null || list.isNull()) {
            return values;
        }
        if (!list.isArray()) {
            throw ScimException.badRequest(ScimException.INVALID_VALUE, "members must be an array");
        }
        for (JsonNode member : list.values()) {
            String value = ScimJson.text(ScimJson.property(member, "value"), "members.value");
            if (value == null) {
                throw ScimException.badRequest(ScimException.INVALID_VALUE, "Each member needs a value");
            }
            values.add(value);
        }
        return values;
    }
}
