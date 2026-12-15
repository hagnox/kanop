// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.mapping;

import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.tbounsiar.kanop.api.dto.DesiredMembership;
import org.tbounsiar.kanop.api.dto.DesiredMembership.UserRef;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.scripting.engine.ScriptFailure;
import org.tbounsiar.kanop.scripting.engine.ScriptFailure.Reason;
import tools.jackson.databind.JsonNode;

// Parses {memberships: [{user: {username | email | issuer + subject}, projectKey, roles: [...]}]}.
// Strict: one malformed entry rejects the whole output, so a broken script never removes rows. An email
// entry parses but is ignored by the reconciliation (e-mail addresses are not verified).
final class MappingOutput {

    private static final Set<String> ENTRY_KEYS = Set.of("user", "projectKey", "roles");
    private static final Set<String> USER_KEYS = Set.of("username", "email", "issuer", "subject");

    private MappingOutput() {
    }

    static List<DesiredMembership> parse(JsonNode output) {
        if (output == null || !output.isObject() || !output.path("memberships").isArray()) {
            throw invalid("the script must return {memberships: [...]}");
        }
        List<DesiredMembership> entries = new ArrayList<>();
        int index = 0;
        for (JsonNode entry : output.get("memberships")) {
            entries.add(entry(entry, "memberships[" + index++ + "]"));
        }
        return entries;
    }

    private static DesiredMembership entry(JsonNode entry, String where) {
        if (!entry.isObject() || !ENTRY_KEYS.containsAll(entry.propertyNames())) {
            throw invalid(where + " must be an object with user, projectKey and roles");
        }
        String projectKey = text(entry, "projectKey", where);
        if (projectKey == null) {
            throw invalid(where + ".projectKey is required");
        }
        JsonNode roles = entry.path("roles");
        if (!roles.isArray() || roles.isEmpty()) {
            throw invalid(where + ".roles must be a non-empty array");
        }
        Set<ProjectRole> parsed = EnumSet.noneOf(ProjectRole.class);
        for (JsonNode role : roles) {
            try {
                parsed.add(ProjectRole.valueOf(role.asString().toUpperCase(Locale.ROOT)));
            } catch (IllegalArgumentException exception) {
                throw invalid(where + ".roles has an unknown role");
            }
        }
        return new DesiredMembership(user(entry.path("user"), where + ".user"), projectKey, parsed);
    }

    private static UserRef user(JsonNode user, String where) {
        if (!user.isObject() || !USER_KEYS.containsAll(user.propertyNames())) {
            throw invalid(where + " must be an object with username, email or issuer and subject");
        }
        String username = text(user, "username", where);
        String email = text(user, "email", where);
        String issuer = text(user, "issuer", where);
        String subject = text(user, "subject", where);
        int ways = (username == null ? 0 : 1) + (email == null ? 0 : 1) + (issuer == null && subject == null ? 0 : 1);
        if (ways != 1 || (issuer == null) != (subject == null)) {
            throw invalid(where + " needs exactly one of username, email or issuer + subject");
        }
        return new UserRef(username, email, issuer, subject);
    }

    private static String text(JsonNode node, String key, String where) {
        JsonNode value = node.get(key);
        if (value == null || value.isNull()) {
            return null;
        }
        if (!value.isString() || value.stringValue().isBlank() || value.stringValue().length() > 320) {
            throw invalid(where + "." + key + " must be a non-empty string");
        }
        return value.stringValue();
    }

    private static ScriptFailure invalid(String message) {
        return new ScriptFailure(Reason.INVALID_OUTPUT, message);
    }
}
