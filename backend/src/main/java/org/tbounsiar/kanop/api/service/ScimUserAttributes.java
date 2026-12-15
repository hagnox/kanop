// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.tbounsiar.kanop.api.dto.ScimSchemas;
import org.tbounsiar.kanop.api.exception.ScimException;
import org.tbounsiar.kanop.api.model.User;
import tools.jackson.databind.JsonNode;

/**
 * The attributes of a SCIM User that Kanop stores. A create, a replace and every patch operation are applied to
 * this state, which is then saved through the administration of accounts. Attributes Kanop does not store (title,
 * phone numbers, the enterprise extension, displayName...) are accepted and dropped: directories send them
 * whatever the application declares, and refusing them would stop the provisioning of every account.
 */
final class ScimUserAttributes {

    // Removing an attribute Kanop does not store (name.formatted, emails[type eq "work"].display) is a no-op.
    private static final Set<String> REQUIRED = Set.of("username", "active", "name", "name.givenname",
            "name.familyname", "emails", "emails.value");

    String userName;
    String externalId;
    String givenName;
    String familyName;
    String email;
    // null: not given, the account keeps its state.
    Boolean active;

    static ScimUserAttributes of(User user) {
        ScimUserAttributes attributes = new ScimUserAttributes();
        attributes.userName = user.getUsername();
        attributes.externalId = user.getExternalId();
        attributes.givenName = user.getFirstName();
        attributes.familyName = user.getLastName();
        attributes.email = user.getEmail();
        attributes.active = user.isEnabled();
        return attributes;
    }

    // POST and PUT: a replace keeps what the body leaves out (externalId among others), since Okta sends the
    // whole profile but never the externalId it does not manage.
    static ScimUserAttributes fromResource(JsonNode body, ScimUserAttributes current) {
        ScimUserAttributes attributes = current == null ? new ScimUserAttributes() : current;
        attributes.setAll(ScimJson.requireObject(body));
        return attributes;
    }

    void apply(ScimPatchOperation operation) {
        switch (operation.op()) {
            case REMOVE -> remove(operation.path());
            case ADD, REPLACE -> {
                if (operation.path() == null) {
                    setAll(operation.value());
                } else {
                    set(operation.path(), operation.value());
                }
            }
        }
    }

    private void setAll(JsonNode attributes) {
        for (String name : attributes.propertyNames()) {
            set(name, attributes.get(name));
        }
    }

    private void set(String rawPath, JsonNode value) {
        String path = ScimPaths.withoutSchema(rawPath, ScimSchemas.USER);
        if (ScimPaths.isExtension(path)) {
            return;
        }
        String key = path.toLowerCase(Locale.ROOT);
        switch (key) {
            case "username" -> userName = ScimJson.text(value, "userName");
            case "externalid" -> externalId = ScimJson.text(value, "externalId");
            case "active" -> active = ScimJson.bool(value, "active");
            case "name" -> setName(value);
            case "name.givenname" -> givenName = ScimJson.text(value, "name.givenName");
            case "name.familyname" -> familyName = ScimJson.text(value, "name.familyName");
            case "emails" -> email = primaryEmail(value);
            default -> {
                if (key.startsWith("emails[") || key.equals("emails.value")) {
                    email = value != null && value.isObject()
                            ? ScimJson.text(ScimJson.property(value, "value"), "emails.value")
                            : ScimJson.text(value, "emails.value");
                }
            }
        }
    }

    private void remove(String rawPath) {
        String path = ScimPaths.withoutSchema(rawPath, ScimSchemas.USER).toLowerCase(Locale.ROOT);
        if (path.equals("externalid")) {
            externalId = null;
        } else if (REQUIRED.contains(path) || (path.startsWith("emails[") && (path.endsWith("]")
                || path.endsWith("].value")))) {
            throw ScimException.badRequest(ScimException.MUTABILITY, rawPath + " is required and cannot be removed");
        }
    }

    private void setName(JsonNode name) {
        if (name == null || name.isNull()) {
            return;
        }
        if (!name.isObject()) {
            throw ScimException.badRequest(ScimException.INVALID_VALUE, "name must be an object");
        }
        JsonNode given = ScimJson.property(name, "givenName");
        JsonNode family = ScimJson.property(name, "familyName");
        if (given != null) {
            givenName = ScimJson.text(given, "name.givenName");
        }
        if (family != null) {
            familyName = ScimJson.text(family, "name.familyName");
        }
    }

    // Kanop keeps one address: the primary one, else the work one, else the first.
    private static String primaryEmail(JsonNode emails) {
        if (emails == null || emails.isNull()) {
            return null;
        }
        if (!emails.isArray()) {
            throw ScimException.badRequest(ScimException.INVALID_VALUE, "emails must be an array");
        }
        List<JsonNode> all = new ArrayList<>();
        emails.values().forEach(all::add);
        JsonNode chosen = all.stream().filter(ScimUserAttributes::isPrimary).findFirst()
                .or(() -> all.stream().filter(ScimUserAttributes::isWork).findFirst())
                .orElse(all.isEmpty() ? null : all.getFirst());
        return chosen == null ? null : ScimJson.text(ScimJson.property(chosen, "value"), "emails.value");
    }

    private static boolean isPrimary(JsonNode email) {
        JsonNode primary = ScimJson.property(email, "primary");
        return primary != null && ScimJson.bool(primary, "emails.primary");
    }

    private static boolean isWork(JsonNode email) {
        JsonNode type = ScimJson.property(email, "type");
        return type != null && "work".equalsIgnoreCase(type.asString());
    }
}
