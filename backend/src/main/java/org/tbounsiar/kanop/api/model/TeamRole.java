// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

/** Role of a user in a team; the names match the corresponding {@link ProjectRole}. */
public enum TeamRole {
    SCRUM_MASTER, TEAM_MEMBER;

    public ProjectRole projectRole() {
        return ProjectRole.valueOf(name());
    }

    public static TeamRole of(ProjectRole role) {
        return switch (role) {
            case SCRUM_MASTER -> SCRUM_MASTER;
            case TEAM_MEMBER -> TEAM_MEMBER;
            default -> null;
        };
    }
}
