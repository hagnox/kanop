// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.Set;
import org.tbounsiar.kanop.api.model.ProjectRole;

// One membership a mapping wants. The user is identified by exactly one of username, email or
// issuer + subject (an SSO identity link). An email is never matched (not verified): the entry is ignored.
public record DesiredMembership(UserRef user, String projectKey, Set<ProjectRole> roles) {

    public record UserRef(String username, String email, String issuer, String subject) {
    }
}
