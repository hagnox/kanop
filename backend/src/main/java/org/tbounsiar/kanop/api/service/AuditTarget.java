// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import org.tbounsiar.kanop.api.model.AuditTargetType;
import org.tbounsiar.kanop.api.model.Portfolio;
import org.tbounsiar.kanop.api.model.ProgrammaticAccessSwitch;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.Team;
import org.tbounsiar.kanop.api.model.User;

public record AuditTarget(AuditTargetType type, Long id, String label) {

    public static final AuditTarget NONE = new AuditTarget(null, null, null);
    public static final AuditTarget SCRIPTS = new AuditTarget(AuditTargetType.SCRIPTS, null, null);
    public static final AuditTarget ASSISTANT = new AuditTarget(AuditTargetType.ASSISTANT, null, null);

    public static AuditTarget user(User user) {
        return new AuditTarget(AuditTargetType.USER, user.getId(), user.getUsername());
    }

    public static AuditTarget team(Team team) {
        return new AuditTarget(AuditTargetType.TEAM, team.getId(), team.getName());
    }

    public static AuditTarget project(Project project) {
        return new AuditTarget(AuditTargetType.PROJECT, project.getId(), project.getPkey());
    }

    public static AuditTarget portfolio(Portfolio portfolio) {
        return new AuditTarget(AuditTargetType.PORTFOLIO, portfolio.getId(), portfolio.getFkey());
    }

    public static AuditTarget token(Long id, String name) {
        return new AuditTarget(AuditTargetType.TOKEN, id, name);
    }

    public static AuditTarget access(ProgrammaticAccessSwitch access) {
        return new AuditTarget(AuditTargetType.ACCESS, null, access.label());
    }
}
